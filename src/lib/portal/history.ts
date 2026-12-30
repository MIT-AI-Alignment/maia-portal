// A person's involvement with MAIA, newest first: what they are doing this term, worked
// out from the roster, then what the records hold from before (`person.history`).
// Terms are written short: FA26, SP26, SU26, and IAP26 for January (kept as "Winter 2026").
import { ROLES, TERM, type Database, type LogEntry, type Person, type Project, type ProjectLine, type RegisterStatus } from './model.ts';
import { WEEKS, sessionOf } from './aisf.ts';
import { hours, running } from './activity.ts';
import { isTeam, onProject, placeLine } from './projects.ts';
import { oneRoleATerm } from './involvement.ts';
import { longTerm } from './ownPast.ts';

const SEASON: Record<string, string> = { Spring: 'SP', Summer: 'SU', Fall: 'FA', Winter: 'IAP' };
/** "Fall 2026" as "FA26", "Winter 2026" as "IAP26", and "FA'26", as older records have it, as "FA26". Anything else is left as it is. */
export const shortTerm = (term: string) => term.replace(/\b(Spring|Summer|Fall|Winter) (?:\d\d)?(\d\d)\b/g, (_, season, year) => `${SEASON[season]}${year}`).replace(/\b(FA|SP|SU|IAP)['’](\d\d)\b/g, '$1$2');

/** The term a date falls in: January to May is Spring, June to August Summer, the rest Fall. */
export function termOf(date: string): string {
	const month = Number(date.slice(5, 7));
	return date.length < 7 || !month ? '' : `${month <= 5 ? 'Spring' : month <= 8 ? 'Summer' : 'Fall'} ${date.slice(0, 4)}`;
}

const ORDER = ['Winter', 'Spring', 'Summer', 'Fall'];
export const rank = (term = '') => Number(term.slice(-4)) * 10 + ORDER.indexOf(term.split(' ')[0]);

/** The semesters a project ran in, "FA25, SP26": what its leads typed, else those with work logged or an update written. Empty when
 * nothing says; the day it was added here does not, since old projects were added later. */
export function ranIn(project: Project, entries: LogEntry[] = project.log): string {
	if (project.facts?.ran) return shortTerm(project.facts.ran);
	const terms = [...entries.filter(entry => entry.hours > 0 && !entry.status && !entry.hidden).map(entry => termOf(entry.date)), ...(project.pulse ?? []).map(item => item.term ?? termOf(item.due))];
	return [...new Set(terms.filter(Boolean))].sort((a, b) => rank(a) - rank(b)).map(shortTerm).join(', ');
}

/** The semesters an active project covers, as its leads typed them. Empty for one that runs all year, and once archived (ranIn). */
export const semesters = (project: Project) => (project.status === 'active' ? shortTerm(project.facts?.ran ?? '') : '');

const ROLE_LABELS = new Set(['Fellow', 'Member', 'Organizer', 'Exec', 'Alum']);

/** The terms someone held each role, highest role first: "Organizer, FA26, SP26". Read from the
 * roles in MAIA People's History, and from organizing and exec terms in their history. IAP is not a term anyone holds a role in,
 * so it is left out. A term is listed once, under the highest role held in it. The current role is listed even with no
 * terms on file. */
export function roleTerms(person: Person): { what: string; when: string }[] {
	const roles = ['exec', 'organizer', 'member'] as const;
	const held = oneRoleATerm(Object.fromEntries(roles.map(role => [role, [
		...(person.terms?.[role] ?? []), ...(person.history ?? []).filter(item => item.what === ROLES[role].label && item.when).map(item => item.when!)
	].filter(term => !term.startsWith('Winter'))])));
	return roles.flatMap(role => {
		const terms = (held[role] ?? []).sort((a, b) => rank(b) - rank(a));
		return terms.length || role === person.role ? [{ what: ROLES[role].label, when: terms.map(shortTerm).join(', ') }] : [];
	});
}

export function involvement(d: Database, person: Person): { what: string; when: string }[] {
	const lines = [
		...(person.titles ?? []).map(title => ({ what: title, when: shortTerm(TERM.label) })),
		...(d.cohorts.some(c => c.facilitatorIds.includes(person.id)) ? [{ what: 'AISF facilitator', when: shortTerm(TERM.label) }] : []),
		...(person.cohortId ? [{ what: 'AISF fellow', when: shortTerm(TERM.label) }] : []),
		...roleTerms(person),
		// Roles are listed above from their own terms, and Alum is the person's tag, so neither is repeated from history.
		...[...(person.history ?? [])].filter(item => !ROLE_LABELS.has(item.what)).sort((a, b) => rank(b.when) - rank(a.when)).map(item => ({ what: item.what, when: shortTerm(item.when ?? '') }))
	];
	// The same thing done in several terms is one line, with each term once, newest first.
	const merged = new Map<string, string[]>();
	for (const line of lines) {
		const terms = merged.get(line.what) ?? [];
		for (const term of line.when.split(', ').filter(Boolean)) if (!terms.includes(term)) terms.push(term);
		merged.set(line.what, terms);
	}
	// Someone facilitating AISF in a term is on that term's roster too; they were not a fellow then.
	const ran = merged.get('AISF facilitator') ?? [];
	if (merged.has('AISF fellow')) merged.set('AISF fellow', merged.get('AISF fellow')!.filter(term => !ran.includes(term)));
	return [...merged].filter(([what, when]) => when.length || !/^AISF fellow$/.test(what)).map(([what, when]) => ({ what, when: when.join(', ') }));
}

/** Someone's roles and programs for the one line on their profile. AISF fellows are called fellows there, facilitating is
 * left out, since facilitators are organizers, and titles stand under the name. */
export const roleLine = (d: Database, person: Person): { what: string; when: string }[] =>
	involvement(d, { ...person, titles: undefined })
		.filter(item => !/facilitator/i.test(item.what))
		.map(item => (item.what === 'AISF fellow' ? { ...item, what: 'Fellow' } : item));

const HELD = ['Exec', 'Organizer', 'Member', 'Fellow'];
/** The role someone held in each term, by its short name: { FA26: 'Organizer', SP27: 'Exec' }. The highest where there were two. */
export function rolesByTerm(d: Database, person: Person): Record<string, string> {
	const held: Record<string, string> = {};
	for (const { what, when } of roleLine(d, person)) if (HELD.includes(what)) for (const term of when.split(', ').filter(Boolean)) held[term] ??= what;
	return held;
}
/** Terms with a role that belong in a history even when nothing else is on record for them. A term still to come is there
 * for organizers and exec only: someone just accepted as a member learns it from their decision, not from here. */
export const roleTermsShown = (roles: Record<string, string>): string[] =>
	Object.keys(roles).filter(term => rank(longTerm(term)) <= rank(TERM.label) || ['Exec', 'Organizer'].includes(roles[term]));

/** Hours of project work are recorded in every term, and history gives them from Spring 2027 on (David, 24 Dec 2026). */
export const hoursShown = (term: string) => rank(term) >= rank('Spring 2027');

/** The AISF project. Its sessions are the program of the same name. */
export const AISF_PROJECT = 'aisf';
/** Someone's part in the AISF project, for the projects in a history: "Lead", "Curriculum". Facilitating is left out, since the program says it
 * (David, 30 Dec 2026), and Contributor and Co-lead where there is more to say. Empty for whoever only facilitated. */
export function aisfPart(places: string[], facilitated = false): string {
	const all = [...new Set(places.flatMap(place => place.split(' & ')).map(one => one.charAt(0).toUpperCase() + one.slice(1)))];
	const parts = all.filter(one => one && !/^(Facilitator|Contributor)$/.test(one) && (one !== 'Co-lead' || !all.includes('Lead')));
	return parts.join(' & ') || (all.includes('Contributor') && !all.includes('Facilitator') && !facilitated ? 'Contributor' : '');
}

/** The projects someone is on or logged work for, most hours first, once for each term they worked on it, with that term's logbook entries of
 * theirs newest first. A live project they are on is listed under this term too; one with no work logged that has ended, under the term it was added in. */
export function ownProjects(d: Pick<Database, 'projects'> & Partial<Pick<Database, 'cohorts'>>, person: Person): (ProjectLine & { live: boolean; log: LogEntry[] })[] {
	return d.projects.filter(project => (project.status === 'active' || project.status === 'closed') && isTeam(project)).flatMap(project => {
		const log = project.log.filter(entry => entry.authorId === person.id && !entry.hidden && !entry.id.startsWith('auto:')).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
		const on = onProject(project, person.id);
		const place = on ? placeLine(project, person.id) : log.length ? 'Contributor' : '';
		const part = project.id === AISF_PROJECT ? aisfPart([place], d.cohorts?.some(cohort => cohort.facilitatorIds.includes(person.id))) : place;
		if (!part) return [];
		const live = project.status === 'active' && on;
		const worked = log.filter(entry => !entry.status).map(entry => termOf(entry.date)).filter(Boolean);
		const terms = [...new Set([...(live ? [TERM.label] : []), ...worked])];
		if (!terms.length) terms.push(termOf(project.createdAt) || TERM.label);
		return terms.map((term, n) => ({
			id: project.id, name: project.name, icon: project.icon, live: live && !n, term,
			// Joining and leaving, which have no term of their own to stand in, go with the newest.
			log: log.filter(entry => { const when = termOf(entry.date); return when === term || (!n && !terms.includes(when)); }),
			// What they were on it. Whether they, or it, are still active is for the project's page: this is a history (David, 25 Dec 2026).
			place: part
		}));
	}).sort((a, b) => hours(b.log) - hours(a.log) || a.name.localeCompare(b.name));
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

/** Every term of AISF someone took part in, newest first, with what they came to. The term on the roster has a row for each session; earlier ones
 * have the weeks they came to, where those were kept. `came` is missing where no attendance is on record. */
export function aisfTerms(d: Database, person: Person, now = new Date()): { term: string; what: string; cohort: string; came?: number; held?: number; weeks: number[]; rows?: ReturnType<typeof fellowWeeks> }[] {
	const rows = fellowWeeks(d, person, now);
	const held = rows.filter(row => row.status !== 'upcoming');
	const weeks = held.filter(row => row.status === 'present' || row.status === 'makeup').map(row => row.week);
	return [
		...(rows.length ? [{ term: TERM.label, what: 'AISF fellow', cohort: person.cohortId ?? '', came: weeks.length, held: held.length, weeks, rows }] : []),
		...pastAisf(person).filter(item => !(rows.length && item.when === TERM.label && item.what === 'AISF fellow'))
			.map(item => ({ term: item.when ?? '', what: item.what, cohort: item.cohort ?? '', came: item.sessions ?? (item.weeks?.length || undefined), weeks: item.weeks ?? [] }))
	];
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
