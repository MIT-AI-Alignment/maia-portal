// Admin > Promptness: everyone's scores and what they are made of, and excusing one thing. For exec only.
import { error, json, type Cookies } from '@sveltejs/kit';
import { can, isExample, type Person } from '$lib/portal/model';
import { configured, load, sql } from '$lib/server/portal/db';
import { excuse, scores } from '$lib/server/portal/promptness';
import { sessionPerson } from '$lib/server/portal/session';

async function exec(cookies: Cookies): Promise<string> {
	if (!configured()) error(404);
	const id = await sessionPerson(cookies);
	if (!id) error(401, 'Sign in again');
	const [person] = await sql()<Pick<Person, 'id' | 'role'>[]>`select id, role from portal.people where id = ${id}`;
	if (!person || isExample(person.id) || !can(person.role, 'approvals')) error(403);
	return person.id;
}
const answer = async () => json({ scores: await scores(await load(sql())) }, { headers: { 'cache-control': 'private, no-store' } });

export async function GET({ cookies }) {
	await exec(cookies);
	return answer();
}

export async function POST({ cookies, request }) {
	const by = await exec(cookies);
	const raw = await request.text();
	if (raw.length > 2000) error(413, 'Too long');
	const body = (() => { try { return JSON.parse(raw) as Record<string, unknown> | null; } catch { return null; } })();
	const [person, ask, askedAt] = [body?.person, body?.ask, body?.askedAt];
	if (typeof person !== 'string' || typeof ask !== 'string' || typeof askedAt !== 'string' || Number.isNaN(Date.parse(askedAt)) || typeof body?.excused !== 'boolean') error(400, 'That could not be found');
	if (!(await excuse(by, person, ask, askedAt, body.excused))) error(404, 'That could not be found');
	return answer();
}
