// What MAIA People holds about someone's past, kept ten minutes: several profiles are often opened in a row. Used for
// what two people did together and for a person's own history.
import type { PastLine } from '$lib/portal/applicantPast';
import type { Person } from '$lib/portal/model';
import type { DayAt } from '$lib/portal/ownPast';
import { applicantHistory, daysAttended } from './maiaPeople';

/** `whole` is false when a part of it could not be read. */
export type Past = { lines: PastLine[]; days: DayAt[]; whole: boolean };
export const NONE: Past = { lines: [], days: [], whole: true };

const KEPT = 10 * 60 * 1000;
const held = new Map<string, { at: number; past: Promise<Past> }>();
export function pastOf(person: Person): Promise<Past> {
	const kept = held.get(person.id);
	if (kept && Date.now() - kept.at < KEPT) return kept.past;
	let whole = true;
	// The rest is still given without a part that fails, and the next time it is opened asks again.
	const failed = <T>(empty: T) => (problem: unknown) => {
		console.error('Reading someone’s history from MAIA People failed', problem);
		held.delete(person.id);
		whole = false;
		return empty;
	};
	const past = Promise.all([applicantHistory(person.email, '').catch(failed(null)), daysAttended(person.email).catch(failed<DayAt[]>([]))])
		.then(([lines, days]) => ({ lines: lines ?? [], days, whole }));
	held.set(person.id, { at: Date.now(), past });
	return past;
}
