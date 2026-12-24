// Sign-in sessions: a random token in an httpOnly cookie, stored hashed. A session
// lasts six months, so people sign in once per browser.
import type { Cookies } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { dayKey } from '$lib/portal/format';
import { termName } from '$lib/portal/involvement';
import { memberTerm } from '$lib/portal/reviewCycle';
import { settingUp } from '$lib/portal/setup';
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

// An exec can look at the portal as one of the example accounts (Admin > View as) without signing out:
// this cookie names the account, and it counts only while the signed-in person is exec. David alone can
// also name a real person, to see exactly what they see; that view is read-only (readOnlyView).
const AS = 'maia_portal_as';
// One example account for each kind of person, made the first time it is opened.
export const EXAMPLE_ACCOUNTS: Record<string, { name: string; role: string }> = {
	'example-fellow': { name: 'Example fellow 1', role: 'fellow' },
	'example-member': { name: 'Example member', role: 'member' },
	'example-newcomer': { name: 'Alex Example', role: 'member' },
	'example-returning-member': { name: 'Riley Example', role: 'member' },
	'example-returning-organizer': { name: 'Morgan Example', role: 'organizer' },
	'example-facilitator': { name: 'Example facilitator 1', role: 'organizer' },
	'example-exec': { name: 'Example exec', role: 'exec' }
};
export const EXAMPLE_IDS = Object.keys(EXAMPLE_ACCOUNTS);

/** What the returning ones already have: a bio, class and major from old records, and the terms they held a role in. */
const RETURNING: Record<string, { bio: string; year: string; course: string; terms: Record<string, string[]> }> = {
	'example-returning-member': {
		bio: 'I’m a freshman interested in interpretability. I did AISF in the fall and want to start a research project.',
		year: 'Bachelor\'s 2030', course: '6-4', terms: { member: ['Fall 2026', 'Spring 2026'] }
	},
	'example-returning-organizer': {
		bio: 'I study math and help run MAIA’s reading groups. I’m curious about AI control and evaluations.',
		year: 'Bachelor\'s 2028', course: '18 + 6-4', terms: { organizer: ['Fall 2026'], member: ['Spring 2026', 'Fall 2025'] }
	}
};

/** Makes an example account the first time it is opened. */
export async function ensureExample(id: string) {
	const account = EXAMPLE_ACCOUNTS[id];
	await sql()`
		insert into portal.people (id, name, email, role, year, course, joined, active)
		values (${id}, ${account.name}, ${`${id}@example.org`}, ${account.role}, '', '', ${new Date().toISOString().slice(0, 10)}, true)
		on conflict (id) do nothing`;
	if (!settingUp(id)) return;
	const { bio = null, year = '', course = '', terms = { member: [termName(memberTerm(dayKey(new Date())).term)] } } = RETURNING[id] ?? {};
	await sql()`delete from portal.forecasts where "personId" = ${id}`;
	// Its stand-in Slack photo too (exampleSlack.ts).
	await sql()`delete from portal.photos where name = 'example-slack.jpg'`;
	await sql()`
		update portal.people set name = ${account.name}, bio = ${bio}, year = ${year}, "gradYear" = null, "gradTerm" = null, course = ${course}, dietary = null, phone = null, photo = null, "contactEmail" = null, "inviteEmail" = null, interests = null, dismissed = null,
			terms = ${sql().json(terms)}
		where id = ${id}`;
}

/** Who is signed in on this browser, ignoring View as. */
export async function signedIn(cookies: Cookies): Promise<string | null> {
	const token = cookies.get(COOKIE);
	if (!token) return null;
	const [row] = await sql()<{ person_id: string }[]>`
		select person_id from portal.sessions where token_hash = ${await hash(token)} and expires_at > now()`;
	return row?.person_id ?? null;
}

/** Whether this person may use View as: exec, and not themselves an example account. */
export async function maySwitch(id: string | null) {
	if (!id || id.startsWith('example-')) return false;
	const [row] = await sql()<{ role: string }[]>`select role from portal.people where id = ${id}`;
	return row?.role === 'exec';
}

// The only people who may look through a real person's account, for testing: David. Being exec is not enough.
const VIEWS_ANYONE = ['djzhang'];
/** Whether this person may view the portal as any real person, not only as the example accounts. */
export const mayViewAnyone = async (id: string | null) => !!id && VIEWS_ANYONE.includes(id) && (await maySwitch(id));

/** Whether View as may be pointed at this account by whoever is signed in. */
export async function mayViewAs(own: string | null, as: string) {
	if (EXAMPLE_IDS.includes(as)) return maySwitch(own);
	if (as === own || as.startsWith('example-') || !(await mayViewAnyone(own))) return false;
	const [row] = await sql()<{ id: string }[]>`select id from portal.people where id = ${as}`;
	return !!row;
}

/** The account whoever is signed in is looking through (an example account, or for David a real person), or null. */
export async function viewingAs(cookies: Cookies, id: string | null): Promise<string | null> {
	const as = cookies.get(AS);
	return as && (await mayViewAs(id, as)) ? as : null;
}

/**
 * Whether this browser is looking through a real person's account, where nothing may be changed
 * (hooks.server.ts refuses every write). It goes by the cookie alone, so a cookie that View as
 * would not honour still stops writes rather than letting one through.
 */
export const readOnlyView = (cookies: Cookies) => {
	const as = cookies.get(AS);
	return !!as && !EXAMPLE_IDS.includes(as);
};

/** Who this browser acts as: the account under View as, otherwise whoever is signed in. */
export async function sessionPerson(cookies: Cookies): Promise<string | null> {
	const id = await signedIn(cookies);
	return (await viewingAs(cookies, id)) ?? id;
}

export function setViewAs(cookies: Cookies, url: URL, id: string | null) {
	if (id) cookies.set(AS, id, { path: '/portal', httpOnly: true, sameSite: 'lax', secure: !local(url), maxAge: 86400 });
	else cookies.delete(AS, { path: '/portal' });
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
	cookies.delete(AS, { path: '/portal' });
}
