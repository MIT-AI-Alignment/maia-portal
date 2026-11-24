import { error, json } from '@sveltejs/kit';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { view } from '$lib/server/portal/view';

export async function GET({ cookies }) {
	if (!configured()) error(404);
	const d = await load(sql());
	const id = await sessionPerson(cookies);
	const me = d.people.find(p => p.id === id);
	if (!me) error(401, 'Sign in again');
	return json({ state: view(d, me) }, { headers: { 'cache-control': 'no-store' } });
}
