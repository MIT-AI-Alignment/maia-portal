// How often organizers and exec do what is asked of them by its due date, out of 100, for exec alone (Admin > Promptness).
// Organizers are not told they have a score, and nothing acts on it. What was asked and when it was done is kept in
// portal.atlas_asks. A day counts until its end, Eastern.
import { dayKey, plusDays } from './format.ts';
import { can, type Database } from './model.ts';
import { unmarked } from './events.ts';
import { hasPulse } from './pulse.ts';

export type Ask = { ask: string; askedAt: string; answeredAt?: string; lapsedAt?: string; excusedBy?: string };
/** Days someone is away and asked Atlas to let exec know, first and last. */
export type Away = { from: string; until: string };

/** Up to this many days late is worth half; after that, nothing. */
export const LATE_DAYS = 7;
/** Fewer than this say too little to score. */
export const ENOUGH = 5;

/** MIT's breaks and finals weeks, weekends beside them included: https://registrar.mit.edu/calendar. Add each new year's. */
export const BREAKS: { name: string; from: string; until: string }[] = [
	{ name: 'Finals week', from: '2026-12-14', until: '2026-12-18' },
	{ name: 'Winter break', from: '2026-12-19', until: '2027-01-03' },
	{ name: 'Spring break', from: '2027-03-20', until: '2027-03-28' },
	{ name: 'Finals week', from: '2027-05-14', until: '2027-05-19' }
];

const project = (d: Database, id: string) => d.projects.find(p => p.id === id);
const weekly = (rest: string) => { const at = rest.lastIndexOf(':'); return { cohortId: rest.slice(0, at), week: Number(rest.slice(at + 1)) }; };
const briefOf = (rest: string) => { const at = rest.lastIndexOf(':'); return { projectId: rest.slice(0, at), due: rest.slice(at + 1) }; };

/** What counts, by the start of the ask's name (`ask` in notices.ts and atlas.ts): how many days someone has, and what it is called.
 * Anything else Atlas asks for, such as logging hours, is left out. */
const KINDS: Record<string, { days: number; what: (d: Database, rest: string) => string }> = {
	brief: { days: 0, what: (d, rest) => `Biweekly Brief for ${project(d, briefOf(rest).projectId)?.name ?? 'a project'}` },
	run: { days: 2, what: (_, rest) => `Say whether they can run cohort ${weekly(rest).cohortId}, week ${weekly(rest).week}` },
	mark: { days: 2, what: (_, rest) => `Take attendance for cohort ${weekly(rest).cohortId}, week ${weekly(rest).week}` },
	eventmark: { days: 2, what: (d, rest) => `Take attendance for ${d.events.find(e => e.id === rest)?.title ?? 'an event'}` },
	feedback: { days: 7, what: (d, rest) => `Give feedback on ${d.membership.find(m => m.id === rest)?.name ?? 'a fellow'}’s membership application` },
	join: { days: 3, what: (d, rest) => `Review requests to join ${project(d, rest)?.name ?? 'a project'}` },
	reply: { days: 3, what: () => 'Reply to a proposed one-on-one' }
};
const parts = (ask: string) => { const at = ask.indexOf(':'); return { kind: ask.slice(0, at), rest: ask.slice(at + 1) }; };
const known = (ask: string) => Object.hasOwn(KINDS, parts(ask).kind);

/** The last day something is on time. */
export function dueDay(ask: Pick<Ask, 'ask' | 'askedAt'>): string {
	const { kind, rest } = parts(ask.ask);
	return kind === 'brief' ? briefOf(rest).due : plusDays(dayKey(ask.askedAt), KINDS[kind].days);
}

/** Where something asked stands, for what the portal's data shows better than whether Atlas would still remind them:
 * attendance can be taken after its reminder is over, and Briefs and feedback are not reminded of one by one.
 * `gone` is no longer theirs to do. Undefined goes by the reminder. */
export function standing(d: Database, personId: string, ask: string): { state: 'open' | 'gone' } | { state: 'done'; at?: string } | undefined {
	const { kind, rest } = parts(ask);
	if (kind === 'brief') {
		const { projectId, due } = briefOf(rest);
		const found = project(d, projectId);
		const written = found?.pulse?.find(item => item.due === due);
		if (written) return { state: 'done', at: written.at };
		return { state: found && hasPulse(found) && found.leadIds.includes(personId) && !found.inactiveIds.includes(personId) ? 'open' : 'gone' };
	}
	if (kind === 'mark') {
		const { cohortId, week } = weekly(rest);
		const fellows = new Set(d.people.filter(p => p.cohortId === cohortId).map(p => p.id));
		if (d.register.some(r => r.week === week && fellows.has(r.personId))) return { state: 'done' };
		return { state: d.cohorts.some(c => c.id === cohortId && c.facilitatorIds.includes(personId)) ? 'open' : 'gone' };
	}
	if (kind === 'eventmark') {
		const event = d.events.find(e => e.id === rest);
		return { state: !event ? 'gone' : unmarked(d, event).length ? 'open' : 'done' };
	}
	if (kind === 'feedback') {
		const found = d.membership.find(m => m.id === rest);
		if (found && (found.reviews.some(r => r.by === personId) || (found.context ?? []).some(c => c.by === personId))) return { state: 'done' };
		return { state: found?.status === 'pending' ? 'open' : 'gone' };
	}
}

export type Outcome = 'On time' | 'Late' | 'Missed' | 'Excused';
/** One thing asked. `done` is the day it was done; `why` says why it is excused; `byExec` is set when exec excused it, which they can take back. */
export type Judged = { ask: string; askedAt: string; what: string; due: string; done?: string; outcome: Outcome; why?: string; byExec?: true };

const within = (day: string, span: { from: string; until: string }) => day >= span.from && day <= span.until;

/** How one thing turned out, or nothing while it is still in time, and when it fell away before it was due. */
export function judge(d: Database, ask: Ask, away: Away[] = [], now = new Date()): Judged | undefined {
	if (!known(ask.ask)) return;
	const due = dueDay(ask);
	const done = ask.answeredAt && dayKey(ask.answeredAt);
	const { kind, rest } = parts(ask.ask);
	const judged = { ask: ask.ask, askedAt: ask.askedAt, what: KINDS[kind].what(d, rest), due, ...(done ? { done } : {}) };
	if (done && done <= due) return { ...judged, outcome: 'On time' };
	if (!done && dayKey(ask.lapsedAt ?? now) <= due) return;
	if (ask.excusedBy) return { ...judged, outcome: 'Excused', why: `By ${d.people.find(p => p.id === ask.excusedBy)?.name ?? 'exec'}`, byExec: true };
	if (away.some(span => within(due, span))) return { ...judged, outcome: 'Excused', why: 'Away' };
	const rested = BREAKS.find(span => within(due, span));
	if (rested) return { ...judged, outcome: 'Excused', why: rested.name };
	const late = !ask.lapsedAt && (done ?? dayKey(now)) <= plusDays(due, LATE_DAYS);
	return { ...judged, outcome: late ? 'Late' : 'Missed' };
}

/** The half of the year a day falls in, as terms are written: January to May is SP27, then SU27 and FA27. */
export function termOf(day: string): string {
	const month = Number(day.slice(5, 7));
	return `${month <= 5 ? 'SP' : month <= 8 ? 'SU' : 'FA'}${day.slice(2, 4)}`;
}

export type Promptness = {
	/** 0 to 100, or null with too little to go on. */
	score: number | null;
	onTime: number; late: number; missed: number; excused: number;
	/** This term's, the latest due first. */
	asks: Judged[];
};

/** The counts and the score of what has been judged. */
export function tally(asks: Judged[]): Promptness {
	const count = (outcome: Outcome) => asks.filter(item => item.outcome === outcome).length;
	const [onTime, late, missed] = [count('On time'), count('Late'), count('Missed')];
	const all = onTime + late + missed;
	return { score: all < ENOUGH ? null : Math.round(((onTime + late / 2) / all) * 100), onTime, late, missed, excused: count('Excused'), asks };
}

export function promptness(d: Database, asks: Ask[], away: Away[] = [], now = new Date()): Promptness {
	const term = termOf(dayKey(now));
	const judged = asks.map(ask => judge(d, ask, away, now)).filter((item): item is Judged => !!item && termOf(item.due) === term)
		.sort((a, b) => b.due.localeCompare(a.due) || a.what.localeCompare(b.what));
	return tally(judged);
}

/** Whether someone has a score at all: organizers and exec. */
export const scored = (person: { role: Database['people'][number]['role'] }) => person.role === 'organizer' || can(person.role, 'approvals');

/** Made-up results, for the demo and the example accounts. */
export function examples(d: Database, now = new Date()): Record<string, Promptness> {
	const today = dayKey(now);
	const outcomes: Outcome[][] = [
		['On time', 'On time', 'On time', 'On time', 'Excused', 'On time', 'On time'],
		['On time', 'Late', 'On time', 'On time', 'On time', 'On time'],
		['Late', 'On time', 'Excused', 'Missed', 'On time', 'On time', 'On time'],
		['On time', 'On time']
	];
	const what = ['Biweekly Brief for Speaker events', 'Say whether they can run cohort B, week 5', 'Take attendance for cohort B, week 4', 'Review requests to join Speaker events'];
	return Object.fromEntries(d.people.filter(scored).slice(0, outcomes.length).map((person, i) => {
		const asks = outcomes[i].map((outcome, n): Judged => {
			const due = plusDays(today, -3 - n * 4);
			return { ask: `example:${n}`, askedAt: due, what: what[n % what.length], due, outcome, ...(outcome === 'Excused' ? { why: 'Away' } : outcome === 'Missed' ? {} : { done: plusDays(due, outcome === 'Late' ? 2 : -1) }) };
		});
		return [person.id, tally(asks)];
	}));
}
