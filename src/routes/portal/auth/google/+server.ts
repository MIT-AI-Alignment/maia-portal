import { error, redirect } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { authUrl, googleConfigured } from '$lib/server/portal/google';
import { randomToken } from '$lib/server/portal/session';

export function GET({ cookies, url }) {
	if (!configured() || !googleConfigured()) error(404);
	const state = randomToken(16);
	const options = { path: '/portal/auth', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 600 } as const;
	cookies.set('maia_portal_oauth', state, options);
	// From the phone app (native.ts): the callback hands the sign-in back to the app instead of this browser.
	if (url.searchParams.get('app') === '1') cookies.set('maia_portal_oauth_app', '1', options);
	else cookies.delete('maia_portal_oauth_app', { path: '/portal/auth' });
	redirect(302, authUrl(url, state));
}
