// What the signed-in person and one other have done together (together.ts). Anyone signed in may ask, about themselves
// and someone else: never about two other people.
import { error, json } from '@sveltejs/kit';
import { sharedCoworking, sharedPast, together } from '$lib/portal/together';
import { isExample, type Person } from '$lib/portal/model';
import type { PastLine } from '$lib/portal/applicantPast';
import { calendarsFor } from '$lib/server/portal/calendars';
import { configured, load, sql } from '$lib/server/portal/db';
import { applicantHistory, coworkingDays } from '$lib/server/portal/maiaPeople';
import { sessionPerson } from '$lib/server/portal/session';
import { world } from '$lib/server/portal/worlds';

// What MAIA People holds about someone, kept ten minutes: several profiles are often opened in a row.
const KEPT = 10 * 60 * 1000;
type Past = { lines: PastLine[]; coworking: string[] };
const NONE: Past = { lines: [], coworking: [] };
const held = new Map<string, { at: number; past: Promise<Past> }>();
function pastOf(person: Person): Promise<Past> {
	const kept = held.get(person.id);
	if (kept && Date.now() - kept.at < KEPT) return kept.past;
	// The rest is still shown without a part that fails, and the next profile opened asks again.
	const failed = <T>(empty: T) => (problem: unknown) => {
		console.error('Reading someone’s history from MAIA People failed', problem);
		held.delete(person.id);
		return empty;
	};
	const past = Promise.all([applicantHistory(person.email, '').catch(failed(null)), coworkingDays(person.email).catch(failed<string[]>([]))])
		.then(([lines, coworking]) => ({ lines: lines ?? [], coworking }));
	held.set(person.id, { at: Date.now(), past });
	return past;
}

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
	const past = [...sharedPast(mine.lines, theirs.lines, other), ...sharedCoworking(mine.coworking, theirs.coworking)];
	return json({ shared: together(d, me.id, other.id, calendar, past) }, { headers: { 'cache-control': 'private, no-store' } });
}
