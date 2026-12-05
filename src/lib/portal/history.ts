// A person's involvement with MAIA, newest first: what they are doing this term, worked
// out from the roster, then what the records hold from before (`person.history`).
// Terms are written short: FA'26, SP'26, SU'26.
import { ROLES, TERM, type Database, type Person, type RegisterStatus } from './model.ts';
import { WEEKS, sessionOf } from './aisf.ts';
import { running } from './activity.ts';

const SEASON: Record<string, string> = { Spring: 'SP', Summer: 'SU', Fall: 'FA', Winter: 'WI' };
/** "Fall 2026" as "FA'26". Anything else is left as it is. */
export const shortTerm = (term: string) => term.replace(/\b(Spring|Summer|Fall|Winter) (?:\d\d)?(\d\d)\b/g, (_, season, year) => `${SEASON[season]}'${year}`);

/** The term a date falls in: January to May is Spring, June to August Summer, the rest Fall. */
export function termOf(date: string): string {
	const month = Number(date.slice(5, 7));
	return date.length < 7 || !month ? '' : `${month <= 5 ? 'Spring' : month <= 8 ? 'Summer' : 'Fall'} ${date.slice(0, 4)}`;
}

const ORDER = ['Spring', 'Summer', 'Fall'];
export const rank = (term = '') => Number(term.slice(-4)) * 10 + ORDER.indexOf(term.split(' ')[0]);

const monthYear = (date: string) =>
	/^\d{4}-\d{2}/.test(date) ? new Date(`${date.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

/** Member since, organizer since, exec since: each role someone holds up to their current one, highest first, with the
 * month they first took it (from MAIA People; the current role falls back to when the portal recorded it). */
export function roleDates(person: Person): { what: string; when: string }[] {
	const held = (['exec', 'organizer', 'member'] as const).filter(role => ROLES[role].rank <= ROLES[person.role].rank);
	return held.map(role => {
		const date = person.since?.[role] ?? (role === person.role ? person.roleSince ?? person.joined : '');
		const month = date ? monthYear(date) : '';
		return { what: month ? `${ROLES[role].label} since ${month}` : ROLES[role].label, when: '', dated: !!month, current: role === person.role };
	}).filter(line => line.dated || line.current).map(({ what, when }) => ({ what, when }));
}

export function involvement(d: Database, person: Person): { what: string; when: string }[] {
	const lines = [
		...(person.titles ?? []).map(title => ({ what: title, when: shortTerm(TERM.label) })),
		...(d.cohorts.some(c => c.facilitatorIds.includes(person.id)) ? [{ what: 'AISF facilitator', when: shortTerm(TERM.label) }] : []),
		...(person.cohortId ? [{ what: 'AISF fellow', when: shortTerm(TERM.label) }] : []),
		...roleDates(person),
		...[...(person.history ?? [])].sort((a, b) => rank(b.when) - rank(a.when)).map(item => ({ what: item.what, when: shortTerm(item.when ?? '') }))
	];
	// The same thing done in several terms is one line, with its terms listed newest first.
	const merged = new Map<string, string[]>();
	for (const line of lines) merged.set(line.what, [...(merged.get(line.what) ?? []), ...(line.when && !merged.get(line.what)?.includes(line.when) ? [line.when] : [])]);
	return [...merged].map(([what, when]) => ({ what, when: when.join(', ') }));
}

/** Earlier terms of AISF and the intro fellowships someone took or ran, newest first. */
export const pastAisf = (person: Person) =>
	(person.history ?? []).filter(item => /AISF|fellowship/i.test(item.what) && item.when).sort((a, b) => rank(b.when) - rank(a.when));

/** A fellow's term, week by week: the session they went to (another cohort's, for a make-up), who ran it, and how they were marked (when the reader is sent the register). */
export function fellowWeeks(d: Database, person: Person, now = new Date()): { week: number; at: string; cohortId: string; ranBy: string[]; status: RegisterStatus | 'upcoming' | 'unmarked' }[] {
	const cohort = d.cohorts.find(c => c.id === person.cohortId);
	if (!cohort) return [];
	return WEEKS.map(week => {
		// A make-up is named by the fellow's weekly form, or by the make-up they arranged.
		const form = d.forms.find(item => item.personId === person.id && item.week === week);
		const move = d.switches.filter(s => s.personId === person.id && s.kind === 'makeup' && s.status === 'approved' && s.week === week).at(-1);
		const went = d.cohorts.find(c => c.id !== cohort.id && (c.id === form?.cohortId || (!form && c.id === move?.to))) ?? cohort;
		const session = sessionOf(d, went.id, week);
		const at = session?.start ?? '';
		const entry = d.register.find(item => item.personId === person.id && item.week === week);
		return { week, at, cohortId: went.id, ranBy: running(went, week), status: entry?.status ?? (at > now.toISOString() ? 'upcoming' : 'unmarked') };
	});
}

/** The cohorts someone facilitates this term, with how many of each one's sessions they have run so far (covers included). */
export function facilitated(d: Database, person: Person, now = new Date()): { cohortId: string; own: boolean; sessions: number }[] {
	return d.cohorts.flatMap(cohort => {
		const sessions = WEEKS.filter(week => {
			const session = sessionOf(d, cohort.id, week);
			return !!session && (session.end ?? session.start) <= now.toISOString() && running(cohort, week).includes(person.id);
		}).length;
		const own = cohort.facilitatorIds.includes(person.id);
		return own || sessions ? [{ cohortId: cohort.id, own, sessions }] : [];
	});
}
