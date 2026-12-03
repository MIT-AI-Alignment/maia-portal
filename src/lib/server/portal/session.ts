// Sign-in sessions: a random token in an httpOnly cookie, stored hashed. A session
// lasts six months, so people sign in once per browser.
import type { Cookies } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { sql } from './db';

const COOKIE = 'maia_portal';
const DAYS = 180;
const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
export const randomToken = (bytes = 32) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const hash = async (token: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
export const local = (url: URL) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

/** Whether the example accounts can be opened, with the shared password in PORTAL_EXAMPLE_PASSWORD. */
export const examplesOpen = () => (env.PORTAL_EXAMPLE_PASSWORD ?? '').length >= 8;

/** Sign-in without verification, for trying the portal on your own machine only. */
export const devLogin = (url: URL) => env.PORTAL_DEV_LOGIN === 'true' && local(url);

export async function sessionPerson(cookies: Cookies): Promise<string | null> {
	const token = cookies.get(COOKIE);
	if (!token) return null;
	const [row] = await sql()<{ person_id: string }[]>`
		select person_id from portal.sessions where token_hash = ${await hash(token)} and expires_at > now()`;
	return row?.person_id ?? null;
}

export async function startSession(cookies: Cookies, url: URL, personId: string) {
	const token = randomToken();
	await sql()`
		insert into portal.sessions (token_hash, person_id, expires_at)
		values (${await hash(token)}, ${personId}, now() + make_interval(days => ${DAYS}))`;
	cookies.set(COOKIE, token, { path: '/portal', httpOnly: true, sameSite: 'lax', secure: !local(url), maxAge: DAYS * 86400 });
}

export async function endSession(cookies: Cookies) {
	const token = cookies.get(COOKIE);
	if (token) await sql()`delete from portal.sessions where token_hash = ${await hash(token)}`;
	cookies.delete(COOKIE, { path: '/portal' });
}
