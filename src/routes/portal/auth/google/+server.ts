import { error, redirect } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { authUrl, googleConfigured } from '$lib/server/portal/google';
import { randomToken } from '$lib/server/portal/session';

export function GET({ cookies, url }) {
	if (!configured() || !googleConfigured()) error(404);
	const state = randomToken(16);
	cookies.set('maia_portal_oauth', state, { path: '/portal/auth', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 600 });
	redirect(302, authUrl(url, state));
}
