import type { Handle, HandleServerError } from '@sveltejs/kit';
import { readOnlyView } from '$lib/server/portal/session';

export const handleError: HandleServerError = ({ event, error }) => {
  console.error('Server render failed', event.route.id, error);
};

// SvelteKit's refusal of forms posted from another site, made here because its own is switched off
// (svelte.config.js) to let one address through: Slack's, which is checked by signature instead.
const FORMS = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];
const crossSiteForm = (request: Request, url: URL) =>
  ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
  FORMS.includes((request.headers.get('content-type') ?? '').split(';', 1)[0].trim().toLowerCase()) &&
  request.headers.get('origin') !== url.origin;

// While David looks through a real person's account (Admin > View as) the portal is read-only: every
// request that could change something is refused here, before any route runs. What still goes through
// is leaving the view, signing out, and two POSTs that only read (a calendar fetch, a scanned code).
const READS = ['/portal/auth/as', '/portal/auth/signout', '/portal/api/calendar', '/portal/api/scan'];
const WRITE_REFUSED = 'You can’t change anything while viewing someone else’s account';

export const handle: Handle = async ({ event, resolve }) => {
  const path = event.url.pathname.replace(/\/$/, '');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(event.request.method) && path.startsWith('/portal') && !READS.includes(path) && readOnlyView(event.cookies))
    return Response.json({ message: WRITE_REFUSED }, { status: 403 });
  if (crossSiteForm(event.request, event.url) && event.url.pathname.replace(/\/$/, '') !== '/portal/api/slack')
    return new Response(`Cross-site ${event.request.method} form submissions are forbidden`, { status: 403 });
  const response = await resolve(event);
  // Every page of the portal is the same empty shell for everyone (`ssr = false` in its +layout.ts); what it shows comes
  // after, in __data.json. So Vercel's CDN may keep the shell until the next deployment, and no function has to start for it.
  // Browsers are not told to keep it. A response of any other kind, or one that sets a cookie, is left alone.
  if (event.request.method === 'GET' && event.route.id?.startsWith('/portal') && !event.isDataRequest && response.status === 200
    && response.headers.get('x-sveltekit-page') && !response.headers.has('set-cookie'))
    response.headers.set('vercel-cdn-cache-control', 'max-age=31536000');
  return response;
};
