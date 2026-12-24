// The signed-in person's own events and programs from MAIA People, for the History tab of their Account page.
import { error, json } from '@sveltejs/kit';
import { isExample } from '$lib/portal/model';
import { forThem } from '$lib/portal/ownPast';
import { configured, load, sql } from '$lib/server/portal/db';
import { NONE, pastOf } from '$lib/server/portal/past';
import { sessionPerson } from '$lib/server/portal/session';

export async function GET({ cookies }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const me = (await sql().begin(tx => load(tx))).people.find(p => p.id === personId);
	if (!me) error(401, 'Sign in again');
	return json(isExample(me.id) ? NONE : forThem(await pastOf(me)), { headers: { 'cache-control': 'private, no-store' } });
}
