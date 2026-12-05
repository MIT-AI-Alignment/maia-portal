// How on time someone is to AISF sessions, as one number from 0 to 1 and a word for it, worked out from
// when they were checked in (register entries with `at`, set by the Check in dialog). Absences and marks
// made by hand do not count: attendance is tracked on its own.
//
// Each check-in is measured from the scheduled start, or from the session's first check-in when that came
// later (a facilitator who starts scanning late does not make everyone late). Within GRACE minutes is on
// time; the credit then falls evenly to nothing at LATEST minutes. The score is 70% the person's average
// credit and 30% their percentile against everyone else with a score.
import { movement, sessionOf } from './aisf.ts';
import type { Database } from './model.ts';

export const GRACE = 5;
export const LATEST = 30;
/** Fewer check-ins than this say too little to score. */
export const ENOUGH = 2;
const OWN = 0.7;
export const STANDINGS = [[0.85, 'On time'], [0.65, 'Mostly on time'], [0.4, 'Often late'], [0, 'Usually late']] as const;

export type CheckIn = { personId: string; week: number; cohortId: string; at: string; start: string; anchor: string; late: number };

/** Minutes late to credit, 0 to 1. */
export const credit = (late: number) => (late <= GRACE ? 1 : late >= LATEST ? 0 : (LATEST - late) / (LATEST - GRACE));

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

export type Timeliness = {
	/** 0 to 1, or null with too little to go on. */
	score: number | null;
	standing: string;
	/** Average credit, 0 to 1, and the share of others this person is at least as punctual as. */
	own: number | null; percentile: number | null;
	counted: number; late: number;
	/** Median minutes late. */
	median: number | null;
};

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Everyone's timeliness, by person id. */
export function timeliness(d: Database): Map<string, Timeliness> {
	const byPerson = new Map<string, CheckIn[]>();
	for (const item of checkIns(d)) byPerson.set(item.personId, [...(byPerson.get(item.personId) ?? []), item]);
	const owns = new Map([...byPerson].filter(([, items]) => items.length >= ENOUGH).map(([id, items]) => [id, average(items.map(item => credit(item.late)))]));
	const out = new Map<string, Timeliness>();
	for (const [id, items] of byPerson) {
		const own = owns.get(id) ?? null;
		const others = [...owns].filter(([other]) => other !== id).map(([, value]) => value);
		const percentile = own === null ? null : others.length ? others.filter(value => value <= own).length / others.length : 1;
		const score = own === null ? null : OWN * own + (1 - OWN) * percentile!;
		const minutes = items.map(item => item.late).sort((a, b) => a - b);
		out.set(id, {
			score, standing: score === null ? '' : STANDINGS.find(([floor]) => score >= floor)![1], own, percentile,
			counted: items.length, late: items.filter(item => item.late > GRACE).length,
			median: (minutes[Math.floor((minutes.length - 1) / 2)] + minutes[Math.ceil((minutes.length - 1) / 2)]) / 2
		});
	}
	return out;
}

/** The detail behind the number, for a tooltip. */
export function explained(t: Timeliness): string {
	return [
		`Checked in late (over ${GRACE} minutes) at ${t.late} of ${t.counted} sessions.`,
		t.median !== null && t.median > GRACE ? `Median ${Math.round(t.median)} minutes late.` : '',
		t.percentile !== null ? `More on time than ${Math.round(t.percentile * 100)}% of fellows.` : '',
		`Within ${GRACE} minutes of the start counts in full; ${LATEST} minutes late counts for nothing.`
	].filter(Boolean).join(' ');
}

/** "6 min late" for one check-in, or '' when on time. */
export const lateLabel = (late: number) => (late > GRACE ? `${Math.round(late)} min late` : '');
