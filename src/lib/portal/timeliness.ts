// How late people were to AISF sessions, worked out from when they were checked in (register entries with `at`, set by the Check in dialog). Absences and marks
// made by hand do not count: attendance is tracked on its own.
//
// Each check-in is measured from the scheduled start, or from the session's first check-in when that came
// later (a facilitator who starts scanning late does not make everyone late). Within GRACE minutes is on time.
import { movement, sessionOf } from './aisf.ts';
import type { Database } from './model.ts';

export const GRACE = 5;

export type CheckIn = { personId: string; week: number; cohortId: string; at: string; start: string; anchor: string; late: number };

/** Every timed check-in, with the session it was for and how many minutes late it was. */
export function checkIns(d: Database): CheckIn[] {
	const cohortOf = new Map(d.people.map(p => [p.id, p.cohortId]));
	const found: Omit<CheckIn, 'anchor' | 'late'>[] = [];
	for (const entry of d.register) {
		if (!entry.at || (entry.status !== 'present' && entry.status !== 'makeup')) continue;
		const own = cohortOf.get(entry.personId);
		// A make-up was at the session they moved to that week; one with no move on record is left out.
		const cohortId = entry.status === 'present' ? own : own && movement(d, own, entry.week).elsewhere.find(s => s.personId === entry.personId)?.to;
		const session = cohortId && sessionOf(d, cohortId, entry.week);
		if (!cohortId || !session) continue;
		found.push({ personId: entry.personId, week: entry.week, cohortId, at: entry.at, start: session.start });
	}
	const first = new Map<string, string>();
	for (const item of found) {
		const key = `${item.cohortId}:${item.week}`;
		if (!first.has(key) || item.at < first.get(key)!) first.set(key, item.at);
	}
	return found.map(item => {
		const earliest = first.get(`${item.cohortId}:${item.week}`)!;
		const anchor = Date.parse(earliest) > Date.parse(item.start) ? earliest : item.start;
		return { ...item, anchor, late: Math.max(0, (Date.parse(item.at) - Date.parse(anchor)) / 60000) };
	});
}

/** "6 min late" for one check-in, or '' when on time. */
export const lateLabel = (late: number) => (late > GRACE ? `${Math.round(late)} min late` : '');
