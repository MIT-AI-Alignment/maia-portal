import type { Handle, HandleServerError } from '@sveltejs/kit';

const calendarRoute = (id: string | null) => id === '/events' || id === '/events/semester';

export const handleError: HandleServerError = ({ event, error }) => {
  if (calendarRoute(event.route.id)) event.locals.calendarRenderFailed = true;
  console.error('Server render failed', event.route.id, error);
};

// SvelteKit's refusal of forms posted from another site, made here because its own is switched off
// (svelte.config.js) to let one address through: Slack's, which is checked by signature instead.
const FORMS = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];
const crossSiteForm = (request: Request, url: URL) =>
  ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
  FORMS.includes((request.headers.get('content-type') ?? '').split(';', 1)[0].trim().toLowerCase()) &&
  request.headers.get('origin') !== url.origin;

export const handle: Handle = async ({ event, resolve }) => {
  if (crossSiteForm(event.request, event.url) && event.url.pathname.replace(/\/$/, '') !== '/portal/api/slack')
    return new Response(`Cross-site ${event.request.method} form submissions are forbidden`, { status: 403 });
  const response = await resolve(event);
  // SvelteKit data requests encode load errors inside HTTP 200 responses.
  // ISR must see failure, for both HTML and data, to retain last-good content.
  if (event.locals.calendarRenderFailed) {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: 503, headers });
  }
  return response;
};
