// What the signed-in person and one other have done together (together.ts). Anyone signed in may ask, about themselves
// and someone else: never about two other people.
import { error, json } from '@sveltejs/kit';
import { sharedCoworking, sharedPast, together } from '$lib/portal/together';
import { isExample } from '$lib/portal/model';
import { calendarsFor } from '$lib/server/portal/calendars';
import { configured, load, sql } from '$lib/server/portal/db';
import { NONE, pastOf, type Past } from '$lib/server/portal/past';
import { sessionPerson } from '$lib/server/portal/session';
import { world } from '$lib/server/portal/worlds';

const coworking = (past: Past) => past.days.filter(one => /^Organizer coworking$/i.test(one.what)).map(one => one.day);

export async function GET({ params, cookies, fetch }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	// An example account can open the profile of whoever curated a forecast set, and has done nothing with them.
	if (isExample(personId) && !isExample(params.id)) return json({ shared: [] }, { headers: { 'cache-control': 'private, no-store' } });
	const d = world(await sql().begin(tx => load(tx)), isExample(personId));
	const me = d.people.find(p => p.id === personId);
	if (!me) error(401, 'Sign in again');
	const other = d.people.find(p => p.id === params.id);
	if (!other || other.id === me.id) error(404);
	const [{ calendar }, mine, theirs] = await Promise.all([calendarsFor(fetch, me.role, true), ...(isExample(me.id) ? [NONE, NONE] : [pastOf(me), pastOf(other)])] as const);
	const past = [...sharedPast(mine.lines, theirs.lines, other), ...sharedCoworking(coworking(mine), coworking(theirs))];
	return json({ shared: together(d, me.id, other.id, calendar, past) }, { headers: { 'cache-control': 'private, no-store' } });
}
