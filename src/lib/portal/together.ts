// What two people have done together at MAIA, for the foot of a profile: the AISF sessions both were at, the events both
// were checked in at, projects both are on, and one-on-ones. Worked out on the server (api/together), since most people are not
// sent who else was at a session. Only what both were at is given, so nobody learns where someone went without them.
import { WEEKS, WEEK_TOPICS, attended, sessionOf } from './aisf.ts';
import { running } from './activity.ts';
import { rank } from './applicantHistory.ts';
import { termCode, type PastLine } from './applicantPast.ts';
import { dayKey } from './format.ts';
import { shortTerm } from './history.ts';
import { isMeeting } from './meetings.ts';
import { TERM, type Database, type Person, type PortalEvent } from './model.ts';
import { onProject } from './projects.ts';

/** One session or event both were at. */
export type SharedItem = { text: string; at?: string };
/** One thing they share in a term. `note` is each one's part in it, `weeks` which sessions of an earlier term the records hold, `met` how many
 * of them both came to. Without items or weeks there is no attendance on record, and the line says nothing about it. */
export type Shared = { when: string; what: string; note?: string; weeks?: string; met?: number; items: SharedItem[] };
type Data = Pick<Database, 'people' | 'cohorts' | 'forms' | 'register' | 'events' | 'checkins' | 'projects' | 'meetings'>;

const first = (person: Pick<Person, 'name'>) => person.name.split(' ')[0];

/** Who led and who took part, in the reader's words: "You facilitated", "Hana facilitated", "You both facilitated". */
const parts = (mine: boolean, theirs: boolean, other: Pick<Person, 'name'>, both: string, verb: string) =>
	mine && theirs ? `You both ${verb}` : mine ? `You ${verb}` : theirs ? `${first(other)} ${verb}` : both;

type Session = { cohortId: string; at: string; text: string; ran: string[]; here: Set<string> };
/** This term's AISF sessions held so far, newest first, with who ran each and who was there. */
function sessionsHeld(d: Data, now: Date): Session[] {
	const full = d as Database;
	return d.cohorts.flatMap(cohort => WEEKS.flatMap((week): Session[] => {
		const session = sessionOf(full, cohort.id, week);
		if (!session || (session.end ?? session.start) > now.toISOString()) return [];
		const ran = running(cohort, week);
		return [{ cohortId: cohort.id, at: session.start, text: `Week ${week}${WEEK_TOPICS[week] ? `: ${WEEK_TOPICS[week]}` : ''}`, ran, here: new Set([...ran, ...attended(full, cohort.id, week)]) }];
	})).reverse();
}

function aisfNow(d: Data, held: Session[], me: Person, other: Person): Shared[] {
	return d.cohorts.flatMap(cohort => {
		const shared = held.filter(one => one.cohortId === cohort.id && one.here.has(me.id) && one.here.has(other.id));
		const runs = (id: string) => cohort.facilitatorIds.includes(id) || shared.some(one => one.ran.includes(id));
		const belongs = (person: Person) => cohort.facilitatorIds.includes(person.id) || person.cohortId === cohort.id;
		if (!shared.length && !(belongs(me) && belongs(other))) return [];
		return [{ when: shortTerm(TERM.label), what: `AISF cohort ${cohort.id}`, note: parts(runs(me.id), runs(other.id), other, 'Both fellows', 'facilitated'), items: shared.map(({ text, at }) => ({ text, at })) }];
	});
}

/** A cohort's name in an earlier term. Summer 2026's fellows have it after whoever ran it: "Hana — Tue 18:00–20:00 (4-146)". */
const cohortName = (cohort = '') => (cohort.includes(' — ') ? cohort.slice(cohort.lastIndexOf(' — ') + 3) : cohort).trim();
const list = (weeks: number[]) => (weeks.length === 1 ? `week ${weeks[0]}` : `weeks ${weeks.slice(0, -1).join(', ')} and ${weeks.at(-1)}`);

/** Earlier terms: the same cohort in the same term. The records hold which weeks a fellow came, and never which a
 * facilitator did, so a facilitator's line gives the fellow's weeks as the fellow's. */
function aisfBefore(me: Person, other: Person): Shared[] {
	const key = (line: { when?: string; cohort?: string }) => `${shortTerm(line.when ?? '')}|${cohortName(line.cohort).toLowerCase()}`;
	const lines = (person: Person) => (person.history ?? []).filter(line => /^AISF|fellowship/i.test(line.what) && line.when && line.when !== TERM.label && cohortName(line.cohort));
	const led = (line: { what: string }) => /facilitator/i.test(line.what);
	const found = new Map<string, Shared>();
	// Whoever ran a cohort is sometimes on its list of fellows too; running it is what counts.
	const runLast = (all: ReturnType<typeof lines>) => [...all].sort((a, b) => Number(led(a)) - Number(led(b)));
	for (const mine of runLast(lines(me))) for (const theirs of runLast(lines(other))) {
		if (key(mine) !== key(theirs)) continue;
		const fellows = [mine, theirs].filter(line => !led(line));
		const weeks = fellows.length ? fellows.map(line => line.weeks ?? []).reduce((a, b) => a.filter(week => b.includes(week))) : [];
		const who = fellows.length === 2 ? 'Both' : fellows[0] === mine ? 'You' : first(other);
		found.set(key(mine), {
			when: shortTerm(mine.when!), what: `AISF cohort ${cohortName(mine.cohort)}`, note: parts(led(mine), led(theirs), other, 'Both fellows', 'facilitated'),
			...(weeks.length ? { weeks: `${who} came to ${list([...weeks].sort((a, b) => a - b))}`, ...(fellows.length === 2 ? { met: weeks.length } : {}) } : {}), items: []
		});
	}
	return [...found.values()];
}

// Programs in MAIA People where the same name in the same term does not mean the same room: being a member or organizer,
// coworking and another group's meetings over several dates, one-on-ones with other people, and workshops in general.
const APART = /^(AISF|Membership|MAIA|Member meetings|(MAIA )?Organizing|Workshops)$|^(Organizer Coworking|AIST member meeting|1-1)\b/i;
const RAN = /^(Facilitator|Organizer)\b/;
const SPOKE = /^Speaker\b/;
const took = (line: PastLine) => /^(Attended|Fellow|Facilitator|Organizer|Speaker)\b/.test(line.note ?? '') && !APART.test(line.what);

/** Events, workshops and other programs both took part in, from what MAIA People holds about each (applicantPast.ts). Being
 * accepted, applying or signing up is not taking part. AISF is told by cohort instead. */
export function sharedPast(mine: PastLine[], theirs: PastLine[], other: Pick<Person, 'name'>): Shared[] {
	const lines: Shared[] = [];
	for (const line of mine.filter(took)) {
		const same = theirs.find(one => took(one) && one.what === line.what && one.when === line.when);
		if (!same) continue;
		const when = shortTerm(line.when);
		// An event is one of the term's events; a program, or one either of them ran, has its own line.
		if (line.note === 'Attended' && same.note === 'Attended') {
			const events = lines.find(one => one.when === when && one.what === 'Events');
			if (events) events.items.push({ text: line.what });
			else lines.push({ when, what: 'Events', items: [{ text: line.what }] });
		} else {
			const fellows = [line, same].every(one => one.note?.startsWith('Fellow'));
			const did = (part: RegExp, verb: string) => parts(part.test(line.note ?? ''), part.test(same.note ?? ''), other, '', verb);
			const said = [did(RAN, 'ran'), did(SPOKE, 'spoke')].filter(Boolean).join(', ');
			lines.push({ when, what: line.what, note: said || (fellows ? 'Both fellows' : 'Both took part'), items: [] });
		}
	}
	return lines;
}

/** `calendar` is the events on MAIA's shared calendars, which are not in the database; check-ins at them are. `past` comes from `sharedPast`. */
export function together(d: Data, meId: string, otherId: string, calendar: PortalEvent[] = [], past: Shared[] = [], now = new Date(), held = sessionsHeld(d, now)): Shared[] {
	const me = d.people.find(p => p.id === meId), other = d.people.find(p => p.id === otherId);
	if (!me || !other || me === other) return [];
	const both = (ids: string[] = []) => ids.includes(me.id) && ids.includes(other.id);
	const lines = [...aisfNow(d, held, me, other), ...aisfBefore(me, other), ...past];

	const add = (when: string, what: string, note: string | undefined, item?: SharedItem) => {
		let line = lines.find(one => one.when === when && one.what === what);
		if (!line) lines.push(line = { when, what, note, items: [] });
		line.note = note ?? line.note;
		if (!item) return;
		// Something MAIA People lists too is there without its date.
		line.items = line.items.filter(one => one.at || one.text.toLowerCase() !== item.text.toLowerCase());
		line.items.push(item);
	};
	// A program's sessions and a project's own go under its name; everything else under what kind of event it was.
	const events = [...new Map([...calendar, ...d.events].map(event => [event.id, event])).values()]
		.filter(event => event.source !== 'aisf' && event.start <= now.toISOString() && both(d.checkins[event.id]))
		.sort((a, b) => b.start.localeCompare(a.start));
	for (const event of events) {
		const project = isMeeting(event) ? undefined : d.projects.find(p => p.id === event.projectId && (p.tool === 'activity' || event.invite));
		add(termCode(dayKey(event.start)), isMeeting(event) ? 'Member meetings' : project?.name ?? 'Events', undefined, { text: event.title, at: event.start });
	}
	for (const meeting of d.meetings) {
		if (meeting.status === 'confirmed' && meeting.at && meeting.at <= now.toISOString() && both([meeting.a, meeting.b])) add(termCode(dayKey(meeting.at)), 'One-on-ones', undefined, { text: meeting.place || 'One-on-one', at: meeting.at });
	}
	for (const project of d.projects) {
		// Facilitating is told by the cohorts above; that everyone who facilitates is on one project says nothing more.
		if (project.status !== 'active' || project.tool === 'aisf' || !onProject(project, me.id) || !onProject(project, other.id)) continue;
		const leads = (id: string) => project.leadIds.includes(id);
		add(shortTerm(TERM.label), project.name, parts(leads(me.id), leads(other.id), other, project.tool === 'activity' ? 'Both took part' : 'Both on the project', project.tool === 'activity' ? 'led' : 'lead').replace(/^(?!You)(\S+) lead$/, '$1 leads'));
	}
	for (const line of lines) line.items.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
	return lines.sort((a, b) => rank(b.when) - rank(a.when));
}

/** How many sessions and events a line stands for. */
export const timesMet = (line: Shared) => line.items.length || line.met || 0;

/** One person in the list on the History tab: how often you were at the same thing, what, and in which terms. */
export type Met = { id: string; times: number; what: string[]; terms: string[] };

/** Everyone someone has done something with, whoever they were with most first. It goes by what the portal holds, not MAIA People. */
export function everyoneMet(d: Data, meId: string, calendar: PortalEvent[] = [], now = new Date()): Met[] {
	const held = sessionsHeld(d, now);
	const went = calendar.filter(event => d.checkins[event.id]?.includes(meId));
	return d.people.filter(p => p.id !== meId && !p.unlisted && !p.name.includes('@')).flatMap(p => {
		const lines = together(d, meId, p.id, went, [], now, held);
		return lines.length ? [{ id: p.id, name: p.name, times: lines.reduce((sum, line) => sum + timesMet(line), 0), what: [...new Set(lines.map(line => line.what))], terms: [...new Set(lines.map(line => line.when))] }] : [];
	}).sort((a, b) => b.times - a.times || rank(b.terms[0]) - rank(a.terms[0]) || a.name.localeCompare(b.name)).map(({ name: _name, ...one }) => one);
}
