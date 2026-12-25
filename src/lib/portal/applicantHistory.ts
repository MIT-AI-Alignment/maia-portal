// What an applicant has done with MAIA, for the panel that opens from their name while exec review: the lines
// MAIA People holds from before (applicantPast.ts), with this term's attendance as the portal has it. Attendance
// is given only where it was taken: with none on record a line says nothing about it, never zero.
import { isMeeting } from './meetings.ts';
import { TERM, type Database, type RegisterStatus } from './model.ts';
import { shortTerm } from './history.ts';
import { fellowDetail } from './roleRows.ts';
import { termCode, whichSessions, type PastLine } from './applicantPast.ts';

const SEASONS = ['IAP', 'SP', 'SU', 'FA'];
/** Puts terms written short ("FA26") in order. */
export const rank = (when: string) => {
	const [, season, year] = when.match(/^(IAP|SP|SU|FA)(\d\d)$/) ?? [];
	return season ? Number(year) * 4 + SEASONS.indexOf(season) : -1;
};

/** How a fellow was marked each week of this term. A weekly form names the session they came to, so it counts as
 * attending (at another cohort's, a make-up). */
export function aisfMarks(d: Pick<Database, 'register' | 'forms'>, personId: string, cohortId: string): Map<number, RegisterStatus> {
	const marks = new Map<number, RegisterStatus>(d.register.filter(r => r.personId === personId).map(r => [r.week, r.status]));
	for (const form of d.forms) {
		if (form.personId !== personId) continue;
		const mark = marks.get(form.week);
		if (mark !== 'present' && mark !== 'makeup') marks.set(form.week, form.cohortId === cohortId ? 'present' : 'makeup');
	}
	return marks;
}

const same = (a: PastLine, b: PastLine) => a.what.toLowerCase() === b.what.toLowerCase() && a.when === b.when;

/** The terms, newest first, each with what they did in it. */
export function applicantHistory(d: Pick<Database, 'people' | 'register' | 'forms' | 'projects' | 'events' | 'checkins'>, personId: string | undefined, past: PastLine[], now = new Date()): { when: string; lines: PastLine[] }[] {
	const lines = past.map(line => ({ ...line, when: shortTerm(line.when) }));
	const person = d.people.find(p => p.id === personId);
	if (person) {
		const term = shortTerm(TERM.label);
		if (person.cohortId) {
			const weeks = [...aisfMarks(d, person.id, person.cohortId)].filter(([, mark]) => mark === 'present' || mark === 'makeup').map(([week]) => week);
			const came = weeks.length;
			const note = fellowDetail(came);
			const more = whichSessions(weeks, note);
			const line: PastLine = { what: 'AISF', when: term, note, ...(more ? { more } : {}) };
			const held = lines.find(item => same(item, line));
			// Whoever ran AISF in a term was not a fellow in it.
			if (!held) lines.unshift(line);
			else if (came && !/Facilitator/.test(held.note ?? '')) Object.assign(held, { note, more });
		}
		// Facilitating is on the portal's roster for terms MAIA People has no row for, such as summer 2026.
		for (const item of person.history ?? []) {
			const line = { what: 'AISF', when: shortTerm(item.when ?? ''), note: 'Facilitator' };
			if (item.what === 'AISF facilitator' && item.when && !lines.some(other => same(other, line))) lines.push(line);
		}
		// Programs that take attendance at their own events, such as a reading group: how many they came to of those
		// where anyone was checked in.
		const taken = d.events.filter(event => event.start <= now.toISOString() && event.source !== 'aisf' && d.checkins[event.id]?.length);
		const programs = d.projects.filter(project => project.tool === 'activity');
		for (const program of programs) {
			for (const when of new Set(taken.filter(event => event.projectId === program.id).map(event => termCode(event.start)))) {
				const held = taken.filter(event => event.projectId === program.id && termCode(event.start) === when);
				const came = held.filter(event => d.checkins[event.id].includes(person.id)).length;
				if (!came) continue;
				const line = { what: program.name, when, note: `Attended ${came} of ${held.length} ${held.length === 1 ? 'session' : 'sessions'}` };
				const found = lines.find(item => same(item, line));
				if (found) found.note = line.note;
				else lines.push(line);
			}
		}
		// Everything else they were checked in at: member meetings as one count a term, other events by name.
		const went = taken.filter(event => d.checkins[event.id].includes(person.id) && !programs.some(program => program.id === event.projectId));
		for (const when of new Set(went.filter(isMeeting).map(event => termCode(event.start)))) {
			const line = { what: 'Member meetings', when, note: `Attended ${went.filter(event => isMeeting(event) && termCode(event.start) === when).length}` };
			const found = lines.find(item => same(item, line));
			if (found) found.note = line.note;
			else lines.push(line);
		}
		for (const event of went.filter(event => !isMeeting(event))) {
			const line = { what: event.title, when: termCode(event.start), note: 'Attended' };
			const found = lines.find(item => same(item, line));
			if (!found) lines.push(line);
			else if (found.note === 'RSVP') found.note = line.note;
		}
	}
	const terms = [...new Set(lines.map(line => line.when))].sort((a, b) => rank(b) - rank(a));
	return terms.map(when => ({ when, lines: lines.filter(line => line.when === when) }));
}
