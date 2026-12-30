// Everything MAIA People holds about one person, for the Full history on their profile (exec only), put as an
// application's history is: by term, each thing once, with what they were in it. Only member meetings are left out; the rest is said
// once: an RSVP gives way to having come, and an application to how it ended.
import { applicantHistory, rank } from './applicantHistory.ts';
import { programName, status, termCode, whichSessions, KINDS, type PastLine } from './applicantPast.ts';
import { hours } from './activity.ts';
import { AISF_PROJECT, aisfPart, facilitated, hoursShown, ownProjects, rolesByTerm, shortTerm } from './history.ts';
import { MEMBER_MEETINGS } from './meetings.ts';
import { TERM, type Database } from './model.ts';
import { PAST_EVENTS } from './pastEvents.ts';

export type HistoryRow = { kind: string; program?: string; term?: string; date?: string; detail?: string; weeks?: string };
/** `more` is said under the name: the teams an organizer was on, the book someone asked for. */
type Line = PastLine & { more?: string; group: number };

/** The parts a term is set out in, in this order. */
export const PARTS = ['Programs', 'Projects', 'Events', 'Applications'];
const PROGRAM = 0, PROJECT = 1, EVENT = 2, APPLICATION = 3;
const ASKED = ['Applied', 'Waitlisted', 'Not accepted', 'Withdrew', 'Other'];
function groupOf(row: HistoryRow) {
	const program = row.program ?? '';
	// The teams an organizer was on.
	if (program === 'Organizing') return PROJECT;
	if (/^Event:|^Organizer (?!Hermes)|\bRetreat\b/.test(program)) return EVENT;
	if (ASKED.includes(row.kind) || (program === 'Membership' && row.kind !== 'Role')) return APPLICATION;
	return /^Workshop:/.test(program) ? EVENT : PROGRAM;
}

/** The day a row is about. An RSVP is dated when it was sent, which can be a term before the event: it goes with the next one held. */
function dayOf(row: HistoryRow): string {
	if (row.kind !== 'RSVP' || !row.date) return row.date ?? '';
	const sent = row.date, name = programName(row.program ?? '');
	const until = new Date(Date.parse(sent) + 120 * 86_400_000).toISOString().slice(0, 10);
	return PAST_EVENTS.filter(event => event.title === name && (event.to ?? event.from) >= sent && event.from <= until).map(event => event.from).sort()[0] ?? sent;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a request came to, and whatever else its row says. */
function request(detail: string): { note?: string; more?: string } {
	const decision = detail.match(/\b(?:decision|access):? (Yes|No|none recorded)\b/i)?.[1].toLowerCase();
	if (decision) return { note: { yes: 'Approved', no: 'Not approved' }[decision] ?? 'No decision recorded' };
	const book = detail.match(/^requested book: (.+)$/i)?.[1];
	if (book) return { note: 'Requested', more: book };
	if (/^requested\b/i.test(detail)) return { note: 'Requested' };
	if (/\blist\b/i.test(detail)) return { note: 'On the access list', more: detail.split('; ').slice(1).map(capital).join('; ') || undefined };
	return { more: detail || undefined };
}

function said(row: HistoryRow): { note?: string; more?: string } {
	const detail = (row.detail ?? '').replace(/\s+/g, ' ').trim();
	if (row.kind === 'Other') return request(detail);
	if (row.kind === 'Role') {
		// "Organizer, Website: Lead, was Member, changed by …": the role, then the teams.
		const [role, ...teams] = detail.replace(/, was \w+, changed by .*$/, '').split(', ');
		if (row.program === 'Organizing') return { note: role, more: teams.join(', ') || undefined };
		const note = status(row.kind, detail);
		return { note: note === 'Took part' && role ? role : note, more: whichSessions(row.weeks, note) };
	}
	if (row.kind === 'Withdrew' && detail) return { note: detail };
	const note = status(row.kind, detail);
	return { note, more: detail && !/\d+ (of \d+|sessions?)\b/.test(detail) && !note.includes(detail) && !note.toLowerCase().endsWith(detail.toLowerCase()) && !['Facilitated', 'Organized'].includes(row.kind) ? detail : undefined };
}

const WEAK = ['RSVP', 'Applied', 'Confirmed'];
const strength = (kind: string) => (KINDS.includes(kind) ? KINDS.indexOf(kind) : KINDS.length);

/** The rows as lines, one for each thing in a term. A dated row goes in the term of its day, and a role in the term it was held. */
export function fullLines(rows: HistoryRow[]): Line[] {
	const things = new Map<string, HistoryRow[]>();
	for (const given of rows) {
		const row = { ...given, date: dayOf(given) };
		const term = (row.kind === 'Role' && row.term) || (row.date ? termCode(row.date) : row.term ?? '');
		const key = `${programName(row.program ?? '', term) || row.kind}|${term}`;
		things.set(key, [...(things.get(key) ?? []), row]);
	}
	const lines = [...things].map(([key, all]) => {
		const firm = all.filter(row => !WEAK.includes(row.kind));
		// What held for the whole term comes before what began on a day in it.
		const kept = (firm.length ? firm : all).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
		const parts = kept.map(said);
		const notes = [...new Set(parts.map(part => part.note).filter((note): note is string => !!note))];
		const more = [...new Set(parts.map(part => part.more).filter(Boolean))].join(', ');
		const [what, when] = [key.slice(0, key.lastIndexOf('|')), key.slice(key.lastIndexOf('|') + 1)];
		return {
			line: { what, when, note: notes.map((note, i) => (i ? note.charAt(0).toLowerCase() + note.slice(1) : note)).join(', '), ...(more ? { more } : {}), group: Math.min(...kept.map(groupOf)) },
			kind: Math.min(...kept.map(row => strength(row.kind))), day: kept.at(-1)?.date ?? ''
		};
	});
	return lines.sort((a, b) => a.line.group - b.line.group || (a.line.group === EVENT ? 0 : a.kind - b.kind) || b.day.localeCompare(a.day)).map(item => item.line);
}

/** The projects they were on, by term. */
function projectLines(d: Pick<Database, 'people' | 'projects'> & Partial<Pick<Database, 'cohorts'>>, personId: string): (Line & { id: string; place: string; worked: string })[] {
	const person = d.people.find(one => one.id === personId);
	return (person ? ownProjects(d, person) : []).map(item => {
		const worked = hoursShown(item.term) ? hours(item.log) : 0;
		return { id: item.id, place: item.place, worked: worked ? `${worked} h` : '', what: item.name, when: shortTerm(item.term), note: `${item.place}${worked ? `, ${worked} h` : ''}`, group: PROJECT };
	});
}

/** Their terms, newest first, with their projects and this term's attendance and check-ins added from the portal. */
export function fullHistory(d: Parameters<typeof applicantHistory>[0], personId: string, rows: HistoryRow[], now = new Date()): { when: string; lines: (PastLine & { group: number })[] }[] {
	const programs = new Set((d.projects as Database['projects']).filter(project => project.tool === 'activity').map(project => project.name));
	const group = (line: PastLine) => (line as Partial<Line>).group ?? (line.what === 'AISF' || programs.has(line.what) ? PROGRAM : EVENT);
	const person = d.people.find(one => one.id === personId);
	const roles = person ? rolesByTerm(d as Database, person) : {};
	const projects = person ? projectLines(d, personId) : [];
	// What they did to run AISF, by term: their part in its project, and the AISF teams an organizer's row names ("AISF co-lead").
	// The two are one line under Projects. Facilitating is the program's.
	const running = new Map<string, { places: string[]; worked: string }>();
	const runs = (when: string, place: string, worked = '') => {
		const held = running.get(when);
		running.set(when, { places: [...(held?.places ?? []), place], worked: held?.worked || worked });
	};
	for (const project of projects) if (project.id === AISF_PROJECT) runs(project.when, project.place, project.worked);
	// The role held in a term stands beside the term, so Organizing is listed only for the teams, or where the role is not said there.
	const lines = fullLines(rows).flatMap(line => {
		if (line.what !== 'Organizing') return [line];
		const teams = (line.more?.split(', ') ?? []).filter(team => {
			const [, place] = team.match(/^AISF\b:?\s*(.*)$/) ?? [];
			if (place !== undefined) runs(line.when, place || 'Contributor');
			// Nor is a project listed below said here as well.
			return place === undefined && !projects.some(one => one.when === line.when && [one.what, `${one.what}: ${one.place}`].some(name => name.toLowerCase() === team.toLowerCase()));
		});
		const more = teams.join(', ') || undefined;
		return line.note !== roles[line.when] ? [{ ...line, more }] : more ? [{ ...line, note: more, more: undefined }] : [];
	});
	const terms: { when: string; lines: (PastLine & { group: number })[] }[] = applicantHistory(d, personId, [...lines, ...projects.filter(project => project.id !== AISF_PROJECT).map(({ what, when, note, group }) => ({ what, when, note, group }))], now)
		.map(term => ({ ...term, lines: term.lines.filter(line => !MEMBER_MEETINGS.test(line.what)).map(line => ({ ...line, group: group(line) })) }));
	const linesOf = (when: string) => {
		let term = terms.find(one => one.when === when);
		if (!term) terms.push(term = { when, lines: [] });
		return term.lines;
	};
	const ledSessions = (when: string) => terms.find(term => term.when === when)?.lines.find(line => line.what === 'AISF' && /^Facilitator$/.test(line.note ?? ''));
	for (const [when, { places, worked }] of running) {
		const part = aisfPart(places, !!ledSessions(when));
		if (part) linesOf(when).unshift({ what: 'AISF', when, note: [part, worked].filter(Boolean).join(', '), group: PROJECT });
	}
	// How many sessions a facilitator ran: the portal knows it for the term on its roster.
	const ran = person && 'cohorts' in d ? facilitated(d as Database, person, now).reduce((sum, row) => sum + row.sessions, 0) : 0;
	const led = ran && ledSessions(shortTerm(TERM.label));
	if (led) led.note = `Facilitator, ${ran} ${ran === 1 ? 'session' : 'sessions'}`;
	return terms.map(term => ({ ...term, lines: term.lines.sort((a, b) => a.group - b.group) })).filter(term => term.lines.length).sort((a, b) => rank(b.when) - rank(a.when));
}
