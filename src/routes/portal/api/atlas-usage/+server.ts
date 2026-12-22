// Admin > Atlas: what each message to Atlas cost over the last 90 days, for exec only.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { usageSince } from '$lib/server/portal/atlasUsage';
import { can, isExample, type Person } from '$lib/portal/model';

export async function GET({ cookies }) {
	if (!configured()) error(404);
	const id = await sessionPerson(cookies);
	if (!id) error(401, 'Sign in again');
	const [person] = await sql()<Pick<Person, 'id' | 'role'>[]>`select id, role from portal.people where id = ${id}`;
	if (!person || isExample(person.id) || !can(person.role, 'approvals')) error(403);
	return json({ rows: await usageSince(new Date(Date.now() - 90 * 864e5)) }, { headers: { 'cache-control': 'private, no-store' } });
}
