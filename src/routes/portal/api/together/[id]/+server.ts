// What the signed-in person and one other have done together (together.ts). Anyone signed in may ask, about themselves
// and someone else: never about two other people.
import { error, json } from '@sveltejs/kit';
import { sharedPast, together } from '$lib/portal/together';
import { isExample, type Person } from '$lib/portal/model';
import type { PastLine } from '$lib/portal/applicantPast';
import { calendarsFor } from '$lib/server/portal/calendars';
import { configured, load, sql } from '$lib/server/portal/db';
import { applicantHistory } from '$lib/server/portal/maiaPeople';
import { sessionPerson } from '$lib/server/portal/session';
import { world } from '$lib/server/portal/worlds';

// What MAIA People holds about someone, kept ten minutes: several profiles are often opened in a row.
const KEPT = 10 * 60 * 1000;
const held = new Map<string, { at: number; past: Promise<PastLine[]> }>();
function pastOf(person: Person): Promise<PastLine[]> {
	const kept = held.get(person.id);
	if (kept && Date.now() - kept.at < KEPT) return kept.past;
	const past = applicantHistory(person.email, '').then(lines => lines ?? []).catch(problem => {
		// The rest is still shown without it, and the next profile opened asks again.
		console.error('Reading someone’s history from MAIA People failed', problem);
		held.delete(person.id);
		return [];
	});
	held.set(person.id, { at: Date.now(), past });
	return past;
}

export async function GET({ params, cookies, fetch }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const d = world(await sql().begin(tx => load(tx)), isExample(personId));
	const me = d.people.find(p => p.id === personId);
	if (!me) error(401, 'Sign in again');
	const other = d.people.find(p => p.id === params.id);
	if (!other || other.id === me.id) error(404);
	const [{ calendar }, mine, theirs] = await Promise.all([calendarsFor(fetch, me.role, true), ...(isExample(me.id) ? [[], []] : [pastOf(me), pastOf(other)])] as const);
	return json({ shared: together(d, me.id, other.id, calendar, sharedPast(mine, theirs, other)) }, { headers: { 'cache-control': 'private, no-store' } });
}
