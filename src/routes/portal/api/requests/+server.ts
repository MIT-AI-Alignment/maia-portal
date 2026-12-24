// Admin > Requests: reads the requests from Airtable, and makes one change to one of them
// (server/portal/requests.ts). For exec and whoever holds the Operations title.
import { error, json, type Cookies } from '@sveltejs/kit';
import { isExample, type Person } from '$lib/portal/model';
import { handlesRequests, kindsFor } from '$lib/portal/requests';
import { Refused } from '$lib/server/portal/act';
import { configured, sql } from '$lib/server/portal/db';
import { decide, lastRequests, readRequests, type Decision } from '$lib/server/portal/requests';
import { sessionPerson } from '$lib/server/portal/session';

async function handler(cookies: Cookies): Promise<Person> {
	if (!configured()) error(404);
	const id = await sessionPerson(cookies);
	if (!id) error(401, 'Sign in again');
	const [person] = await sql()<Person[]>`select id, name, role, titles from portal.people where id = ${id}`;
	// The rows are real, so example accounts get the made-up ones the page holds.
	if (!person || isExample(person.id) || !handlesRequests(person)) error(403, 'Requests are for exec and Operations');
	return person;
}
const fresh = { headers: { 'cache-control': 'private, no-store' } };

/** With `?last`, the server's last reading if it has one, marked old. The page then asks again without it. */
export async function GET({ cookies, url }) {
	const theirs = kindsFor(await handler(cookies));
	const copy = (url.searchParams.has('last') && lastRequests()) || (await readRequests());
	return json({ ...copy, requests: copy.requests.filter(one => theirs.includes(one.kind)), unread: copy.unread.filter(kind => theirs.includes(kind)) }, fresh);
}

export async function POST({ cookies, request }) {
	const person = await handler(cookies);
	const raw = await request.text();
	if (raw.length > 10_000) error(413, 'Too long');
	const body = (() => { try { return JSON.parse(raw) as Partial<Record<keyof Decision, unknown>> | null; } catch { return null; } })();
	const said = (key: keyof Decision) => String(body?.[key] ?? '');
	if (!kindsFor(person).some(kind => kind === said('kind')) || !/^rec\w{14}$/.test(said('id'))) error(400, 'That request could not be found');
	const asked: Decision = { kind: said('kind') as Decision['kind'], id: said('id'), move: said('move'), seen: said('seen'), note: said('note').slice(0, 2000), approved: said('approved') };
	try {
		return json({ request: await decide(person.name, asked) }, fresh);
	} catch (problem) {
		if (problem instanceof Refused) error(problem.status, problem.message);
		console.error('Changing a request failed', asked.kind, problem);
		error(502, 'Airtable could not be updated just now');
	}
}
