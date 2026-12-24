// What MAIA People holds about someone's own events and programs, for the History tab of their Account page: workshops,
// retreats, talks and socials they were at, and what they organized, facilitated or spoke at. What the portal shows
// from its own records is left out: AISF and the intro fellowships, member meetings this term, and events checked in here.
import type { PastLine } from './applicantPast.ts';

/** A day someone came to something, from MAIA People's Attendance table. */
export type DayAt = { what: string; when: string; day: string };
export type OwnPast = { lines: PastLine[]; days: DayAt[] };
/** One thing in a term. `role` is empty for having attended; `came` is how much of it ("5 of 8 sessions"); `days` when, newest first. */
export type OwnLine = { what: string; term: string; role: string; came: string; days: string[] };

const SEASON: Record<string, string> = { IAP: 'Winter', SP: 'Spring', SU: 'Summer', FA: 'Fall' };
/** "FA26" as "Fall 2026", the way the portal names a term. Empty for anything else. */
export function longTerm(code: string): string {
	const [, season, year] = code.match(/^(IAP|SP|SU|FA)(\d\d)$/) ?? [];
	return season ? `${SEASON[season]} 20${year}` : '';
}

// Being a member or organizer is a role, AISF and the intro fellowships have entries of their own, and a one-on-one is not an event.
const ELSEWHERE = /^(AISF|Membership|MAIA|(MAIA )?Organizing)$|\bIntro\b.*\bFellowship\b|^1-1\b/i;
// A role, how much of it they came to, or both: "Attended", "Fellow, 6 sessions", "Attended 5 of 8 sessions". Applying, being accepted or confirmed is not having come.
const CAME = /^(Attended|Fellow|Facilitator|Organizer|Speaker)\b(?:, | )?(.*)$/;

/** What may be sent to the person themselves: only the lines the page can list. Applying, being accepted or turned down
 * stays on the server, so a decision never reaches someone before its email does. */
export const forThem = <T extends OwnPast>(past: T): T => ({ ...past, lines: past.lines.filter(line => CAME.test(line.note ?? '') && !ELSEWHERE.test(line.what)) });

/** What they were at or ran, in the order the lines come. `here` names what the portal itself shows, as "term|name" in lower case. */
export function ownPast(past: OwnPast, here: Set<string> = new Set()): OwnLine[] {
	return past.lines.flatMap(line => {
		const [, part, came] = line.note?.match(CAME) ?? [];
		const term = longTerm(line.when);
		if (!part || !term || ELSEWHERE.test(line.what) || here.has(`${term}|${line.what}`.toLowerCase())) return [];
		const days = past.days.filter(one => one.when === line.when && one.what.toLowerCase() === line.what.toLowerCase()).map(one => one.day);
		return [{ what: line.what, term, role: part === 'Attended' ? '' : part, came, days: [...new Set(days)].sort().reverse() }];
	});
}

/** Whether it has an entry of its own. Other events they attended are listed together, by term. */
export const standsAlone = (line: OwnLine) => !!(line.role || line.came || line.days.length > 1) || /\b(workshops?|retreat|hackathon|fellowship|residency)\b/i.test(line.what);
