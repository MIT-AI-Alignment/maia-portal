import { error, redirect } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { googleConfigured, googleEmail } from '$lib/server/portal/google';
import { hash, randomToken, startSession } from '$lib/server/portal/session';
import { maySignIn } from '$lib/server/portal/gate';
import { APP_SCHEME } from '$lib/portal/native';

export async function GET({ cookies, url }) {
	if (!configured() || !googleConfigured()) error(404);
	const state = cookies.get('maia_portal_oauth');
	// Started in the phone app: this page is open in the system browser, whose cookies the app never sees. The
	// person is sent back to the app with a sign-in link that works once, within two minutes (auth/link).
	const app = cookies.get('maia_portal_oauth_app') === '1';
	cookies.delete('maia_portal_oauth', { path: '/portal/auth' });
	cookies.delete('maia_portal_oauth_app', { path: '/portal/auth' });
	const fail = (problem: string) => redirect(302, app ? `${APP_SCHEME}://signin?problem=${problem}` : `/portal/login/?problem=${problem}`);
	const code = url.searchParams.get('code');
	if (!code || !state || state !== url.searchParams.get('state')) fail('google');

	const email = await googleEmail(url, code!);
	if (!email) fail('unverified');
	const [person] = await sql()<{ id: string; unlisted: boolean | null }[]>`select id, unlisted from portal.people where lower(email) = ${email}`;
	if (!person || !maySignIn(person)) fail('roster');
	if (app) {
		const token = randomToken();
		await sql()`insert into portal.login_links (token_hash, person_id, expires_at) values (${await hash(token)}, ${person.id}, now() + interval '2 minutes')`;
		redirect(302, `${APP_SCHEME}://signin?token=${token}`);
	}
	await startSession(cookies, url, person.id);
	redirect(302, '/portal/');
}
