// Admin > Logins: how often each person opened the portal on each of the last 90 days, for exec only.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { visitsSince } from '$lib/server/portal/seen';
import { can, isExample, type Person } from '$lib/portal/model';
import { dayKey } from '$lib/portal/format';

export async function GET({ cookies }) {
	if (!configured()) error(404);
	const id = await sessionPerson(cookies);
	if (!id) error(401, 'Sign in again');
	const [person] = await sql()<Pick<Person, 'id' | 'role'>[]>`select id, role from portal.people where id = ${id}`;
	if (!person || isExample(person.id) || !can(person.role, 'approvals')) error(403);
	return json({ rows: await visitsSince(dayKey(new Date(Date.now() - 90 * 864e5))) }, { headers: { 'cache-control': 'private, no-store' } });
}
