// Everyone the signed-in person has done something with (together.ts), for the History tab of their Account page.
import { error, json } from '@sveltejs/kit';
import { everyoneMet } from '$lib/portal/together';
import { isExample } from '$lib/portal/model';
import { calendarsFor } from '$lib/server/portal/calendars';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { world } from '$lib/server/portal/worlds';

export async function GET({ cookies, fetch }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const d = world(await sql().begin(tx => load(tx)), isExample(personId));
	const me = d.people.find(p => p.id === personId);
	if (!me) error(401, 'Sign in again');
	const { calendar } = await calendarsFor(fetch, me.role, true);
	return json({ met: everyoneMet(d, me.id, calendar) }, { headers: { 'cache-control': 'private, no-store' } });
}
