// What the AISF views work out about one cohort's session in one week.
import { cohortSessions } from './actions.ts';
import { TERM, directsAisf, weekRange } from './model.ts';
import type { Database, Person, SwitchRequest } from './model.ts';

export const WEEKS = Array.from({ length: TERM.weeks }, (_, index) => index + 1);

/** Running or helping run the fellowship: sees every cohort rather than only their own. */
export const runsAisf = (d: Database, person: Person) =>
	directsAisf(person) || d.cohorts.some(c => c.facilitatorIds.includes(person.id));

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

/** Who was at a cohort's session: its fellows marked present, plus anyone whose weekly form names this session. */
export function attended(d: Database, cohortId: string, week: number): Set<string> {
	const here = new Set(d.forms.filter(f => f.week === week && f.cohortId === cohortId).map(f => f.personId));
	const fellows = new Set(d.people.filter(p => p.cohortId === cohortId).map(p => p.id));
	for (const entry of d.register) {
		if (entry.week === week && entry.status === 'present' && fellows.has(entry.personId)) here.add(entry.personId);
	}
	return here;
}

/** The AISF pages this person gets, in order. Fellows get their cohort; facilitators and exec the whole fellowship. */
export function aisfViews(d: Database, person: Person): { id: string; label: string }[] {
	return [
		...(person.cohortId ? [{ id: 'mine', label: 'My cohort' }] : []),
		...(runsAisf(d, person) ? [
			{ id: 'sessions', label: 'Sessions' }, { id: 'cohorts', label: 'Cohorts' }, { id: 'people', label: 'People' }
		] : []),
		// Facilitators read their own fellows' membership applications and say what they know of them.
		...(d.cohorts.some(c => c.facilitatorIds.includes(person.id)) ? [{ id: 'membership', label: 'Membership' }] : []),
		// Ratings and the term's numbers are for whoever directs the fellowship. Reviewing AISF applications is under AISF logistics.
		...(directsAisf(person) ? [{ id: 'feedback', label: 'Feedback' }, { id: 'insights', label: 'Insights' }] : [])
	];
}

/** Membership applications awaiting a decision that this person can see and has not reviewed or given context on yet. */
export const undecidedApplications = (d: Database, person: Person) =>
	d.membership.filter(m => m.status === 'pending' && m.personId !== person.id && !m.reviews.some(r => r.by === person.id) && !(m.context ?? []).some(c => c.by === person.id)).length;

/** Where the AISF link lands: facilitators on their session, fellows on their cohort. */
export const aisfHome = (d: Database, person: Person) =>
	(runsAisf(d, person) ? 'sessions' : aisfViews(d, person)[0]?.id) ?? '';
