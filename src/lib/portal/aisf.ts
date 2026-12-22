// What the AISF views work out about one cohort's session in one week.
import { cohortSessions } from './actions.ts';
import { TERM, can, directsAisf, runsOperations, weekRange } from './model.ts';
import type { Database, Person, SwitchRequest } from './model.ts';

export const WEEKS = Array.from({ length: TERM.weeks }, (_, index) => index + 1);

/** Running or helping run the fellowship: sees every cohort rather than only their own. */
export const runsAisf = (d: Database, person: Person) =>
	directsAisf(d, person) || d.cohorts.some(c => c.facilitatorIds.includes(person.id));

/** In the fellowship in any way, so it belongs in their sidebar. */
export const inAisf = (d: Database, person: Person) => !!person.cohortId || runsAisf(d, person);

/** What each week of the curriculum covers, as the public curriculum page names it. */
export const WEEK_TOPICS: Record<number, string> = {
	1: 'The trajectory of AI', 2: '(Mis)Alignment Through Reinforcement Learning', 3: 'Alignment via Written Principles', 4: 'Character and Inner Alignment',
	5: 'The Path to an AGI World', 6: 'Interpretability', 7: 'Control & Scalable Oversight', 8: 'Governance and Politics'
};

export function weekLabel(week: number) {
	const { start, end } = weekRange(week);
	const format = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
	return `Week ${week} (${format.format(start)} – ${format.format(end)})`;
}

/** When a cohort meets in a given week. */
export const sessionOf = (d: Database, cohortId: string, week: number) =>
	cohortSessions(d, cohortId, TERM.weeks, w => weekRange(w).start)[week - 1];

/** Approved make-ups that week: fellows joining this cohort's session, and its own fellows going elsewhere. */
export function movement(d: Database, cohortId: string, week: number): { joining: SwitchRequest[]; elsewhere: SwitchRequest[] } {
	const moves = d.switches.filter(s => s.kind === 'makeup' && s.status === 'approved' && s.week === week && s.from !== s.to);
	const latest = new Map(moves.slice().reverse().map(s => [s.personId, s])); // one move per fellow: the newest
	const list = [...latest.values()];
	return { joining: list.filter(s => s.to === cohortId), elsewhere: list.filter(s => s.from === cohortId) };
}

/** Fellows an organizer recorded in Airtable's attendance table as at their own cohort's session that week.
 * They count as having come even in a term that otherwise counts forms only. */
export const recordedPresent = (d: Database, week: number) =>
	d.register.filter(entry => entry.week === week && entry.status === 'present' && entry.by === 'airtable');

/** Who was at a cohort's session: everyone whose weekly form names it, its fellows recorded in Airtable's
 * attendance table, and (unless this term counts forms only) its fellows marked present. */
export function attended(d: Database, cohortId: string, week: number): Set<string> {
	const here = new Set(d.forms.filter(f => f.week === week && f.cohortId === cohortId).map(f => f.personId));
	const fellows = new Set(d.people.filter(p => p.cohortId === cohortId).map(p => p.id));
	for (const entry of TERM.attendance === 'forms' ? recordedPresent(d, week) : d.register) {
		if (entry.week === week && entry.status === 'present' && fellows.has(entry.personId)) here.add(entry.personId);
	}
	return here;
}

/** The AISF pages this person gets, in order. Fellows get their cohort; facilitators and exec the whole fellowship. */
export function aisfViews(d: Database, person: Person): { id: string; label: string }[] {
	return [
		...(person.cohortId ? [{ id: 'mine', label: 'My cohort' }] : []),
		// Attendance holds the fellows' attendance, the facilitators' board, and for leads everyone across cohorts.
		...(runsAisf(d, person) ? [{ id: 'attendance', label: 'Attendance' }] : []),
		// Feedback: facilitators see their own cohorts', directors and exec everyone's.
		// Insights, the term's numbers and charts, is for whoever directs the fellowship. Reviewing AISF applications is under AISF logistics.
		...(runsAisf(d, person) || can(person.role, 'approvals') ? [{ id: 'feedback', label: 'Feedback' }] : []),
		...(directsAisf(d, person) ? [{ id: 'insights', label: 'Insights' }] : []),
		// Operations: what each session's people cannot eat, for whoever orders the food (the Operations title) and exec.
		...(runsOperations(person) ? [{ id: 'operations', label: 'Operations' }] : [])
	];
}

/** Membership applications awaiting a decision that this person can see and has not reviewed or given context on yet. */
export const undecidedApplications = (d: Database, person: Person) =>
	d.membership.filter(m => m.status === 'pending' && m.personId !== person.id && !m.reviews.some(r => r.by === person.id) && !(m.context ?? []).some(c => c.by === person.id)).length;

/** Exec and whoever directs AISF: they see every fellow across cohorts and the term's charts. */
export const leadsAisf = (d: Database, person: Person) => directsAisf(d, person) || can(person.role, 'approvals');

/** Where the AISF link lands: facilitators on their session, fellows on their cohort. */
export const aisfHome = (d: Database, person: Person) =>
	(runsAisf(d, person) ? 'attendance' : aisfViews(d, person)[0]?.id) ?? '';
