import { error, redirect } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { googleConfigured, googleEmail } from '$lib/server/portal/google';
import { startSession } from '$lib/server/portal/session';
import { maySignIn } from '$lib/server/portal/gate';

export async function GET({ cookies, url }) {
	if (!configured() || !googleConfigured()) error(404);
	const state = cookies.get('maia_portal_oauth');
	cookies.delete('maia_portal_oauth', { path: '/portal/auth' });
	const code = url.searchParams.get('code');
	if (!code || !state || state !== url.searchParams.get('state')) redirect(302, '/portal/login/?problem=google');

	const email = await googleEmail(url, code);
	if (!email) redirect(302, '/portal/login/?problem=unverified');
	const [person] = await sql()<{ id: string }[]>`select id from portal.people where lower(email) = ${email}`;
	if (!person || !maySignIn(person.id)) redirect(302, '/portal/login/?problem=roster');
	await startSession(cookies, url, person.id);
	redirect(302, '/portal/');
}
