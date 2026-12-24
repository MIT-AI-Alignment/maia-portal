// What MAIA People's History table holds about a membership applicant from before, as the lines a reviewer reads
// under "With MAIA before". History is taken only from the People record that holds the applicant's own email
// address or Kerberos, never from a record that merely has the same name: two different people share one.
// Lines that cannot be theirs, or that nobody has confirmed, are held back and listed for exec on Checks.

import { classYear } from './studies.ts';
import { titleCase } from './titleCase.ts';

/** The fields of a People record and of a History row that are read here. */
export type PersonFields = { 'MAIA ID'?: string; 'Degree Type'?: string; 'Class Year'?: number; 'Expected Grad Year'?: number; [key: string]: unknown };
export type HistoryFields = { Kind?: string; Program?: string; Term?: string; Date?: string; Detail?: string; 'Weeks Attended'?: string; 'Source Key'?: string; Person?: string[]; [key: string]: unknown };
export type PersonRecord = { id: string; fields: PersonFields };
/** `more` is said under its name: which sessions they came to, and in someone's full history (fullHistory.ts) what else is on record. */
export type PastLine = { what: string; when: string; note?: string; more?: string };
export type FlaggedLine = PastLine & { why: string };

const clean = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** The term a day falls in, as MAIA People writes terms: January IAP, to May SP, to August SU, else FA ("FA26"). */
export function termCode(day: string): string {
	const month = Number(String(day).slice(5, 7));
	return month ? `${month === 1 ? 'IAP' : month <= 5 ? 'SP' : month <= 8 ? 'SU' : 'FA'}${String(day).slice(2, 4)}` : '';
}

// What counts as someone's part in a program, strongest first. Interest forms, mailing lists and
// surveys say little about a person and are left out.
export const KINDS = ['Organized', 'Facilitated', 'Role', 'Attended', 'Accepted', 'Confirmed', 'Enrolled', 'Waitlisted', 'Not accepted', 'Withdrew', 'Applied'];

/** The one People record for each address or Kerberos; an address two records hold leads to neither. */
export function byAddress(people: PersonRecord[]): Map<string, PersonRecord | null> {
	const found = new Map<string, PersonRecord | null>();
	for (const record of people) {
		const f = record.fields;
		if ((f['Merged Into'] as unknown[] | undefined)?.length) continue;
		const keys = [f['MIT Email'], f['Personal Email'], ...String(f['Other Emails'] ?? '').split(/[\s,;]+/), f.Kerberos && `${f.Kerberos}@mit.edu`].filter(Boolean).map(key => clean(key).toLowerCase());
		for (const key of keys) found.set(key, found.has(key) && found.get(key)?.id !== record.id ? null : record);
	}
	return found;
}

/** Names on record that say too little, and what the event is called instead, by its term. */
const CALLED: Record<string, string> = { 'FA26|Organizer Meeting': 'Fall Organizer Kickoff' };

/** A program's name as a reviewer reads it under its term: in title case, with no "Workshop:" or "Event:" prefix and no term repeated.
 * The same workshop listed by two bases ("Fall 2026 Workshop 3 (Nov 20-22)", "AIST/MAIA Workshop 3 (Nov 20-22 2026)") comes out the same. */
export function programName(program: string, term = '') {
	const workshop = /^Workshop:/.test(program);
	const name = program.replace(/^(Workshop|Event): /, '').replace(/^AIS?S?T\/MAIA /, '').replace(/^AISST\b/, 'AIST').replace(/^Organizer (?=Organizer\b)/, '').replace(/\b(Spring|Summer|Fall|Winter) (20\d\d|'\d\d)\s*/g, '')
		.replace(/\(([^)]*?)\s*20\d\d\)/, '($1)').replace(/\s+/g, ' ').trim();
	const named = titleCase(workshop && !/workshop/i.test(name) ? `${name} workshop` : name);
	return CALLED[`${term}|${named}`] ?? named;
}

/** How much of it they came to, where a count was kept: "6 sessions", "5 of 8 sessions", "2 of 11 weeks". */
function attendance(detail: string) {
	const [, came, of, unit] = detail.match(/\b(\d+) of (\d+)(?: recorded)?(?: (week|session)s?)?\b/) ?? [];
	if (came) return `${came} of ${of} ${unit ?? 'session'}s`;
	const sessions = detail.match(/\b(\d+) sessions?\b/)?.[1];
	return sessions && `${sessions} ${sessions === '1' ? 'session' : 'sessions'}`;
}

/** Which sessions, said under the count: "Sessions 1, 2, 5". Nothing where the list and the count disagree. */
export function whichSessions(weeks: unknown, note = ''): string | undefined {
	const list = [...new Set(String(weeks ?? '').split(',').map(Number).filter(week => week > 0))].sort((a, b) => a - b);
	return list.length && list.length === Number(note.match(/^Fellow, (\d+) sessions?$/)?.[1]) ? `${list.length === 1 ? 'Session' : 'Sessions'} ${list.join(', ')}` : undefined;
}

/** What they did in it, in a word or two: "Fellow, 6 sessions", "Attended 5 of 8 sessions", "Applied". Where no count
 * was kept the line says nothing of attendance. */
export function status(kind: string, detail: string) {
	if (kind === 'Role') {
		const role = detail.split(',')[0].trim();
		// An AISF term has eight sessions; a larger count in an older record is not attendance and is left off.
		// (Fall 2026's own counts come from the portal: server/portal/attendanceSync.ts.)
		const came = attendance(detail);
		const named = ['Fellow', 'Facilitator', 'Member', 'Exec', 'Organizer'].includes(role) ? role : 'Took part';
		return came && (/ of /.test(came) || Number.parseInt(came) <= 8) ? `${named}, ${came}` : named;
	}
	if (kind === 'Attended') {
		const came = attendance(detail);
		return came ? `Attended ${came}` : 'Attended';
	}
	if (kind === 'Facilitated' && /speaker/i.test(detail)) return 'Speaker';
	if (kind === 'Accepted' && detail === 'Did not take part') return 'Accepted, did not take part';
	return ({ Facilitated: 'Facilitator', Organized: 'Organizer' } as Record<string, string>)[kind] ?? kind;
}

const SEASON_MONTH: Record<string, string> = { IAP: '01', SP: '03', SU: '07', FA: '10' };
const termOrder = (when: string) => (when ? `20${when.slice(-2)}-${SEASON_MONTH[when.replace(/\d+$/, '')] ?? '06'}` : '0000');

/** One line per program and term, the strongest part they had in it; terms newest first. The application being
 * reviewed (membership in its own term) is left out, and a term's general workshop application gives way to the
 * workshop they went on to. */
export function pastLines(rows: HistoryFields[], appliedTerm: string): PastLine[] {
	const best = new Map<string, { kind: string; name: string; when: string; date: string; status: string; more?: string }>();
	for (const f of rows) {
		const kind = f.Kind === 'Other' && /^Enrolled/.test(clean(f.Detail)) ? 'Enrolled' : clean(f.Kind);
		const program = clean(f.Program);
		const when = clean(f.Term);
		if (!KINDS.includes(kind) || !program || program === 'Mailing list') continue;
		if (program === 'Membership' && when === appliedTerm) continue;
		const name = programName(program, when);
		const key = `${name.toLowerCase()}|${when}`;
		const held = best.get(key);
		if (held && KINDS.indexOf(held.kind) <= KINDS.indexOf(kind)) continue;
		const said = status(kind, clean(f.Detail));
		best.set(key, { kind, name, when, date: clean(f.Date), status: said, more: whichSessions(f['Weeks Attended'], said) });
	}
	// "AIST Fellowship" is a facilitator's report on one of that term's fellowships, which is listed by its own name.
	const items = [...best.values()].filter((item, _, all) => !(item.name === 'Workshops' && all.some(other => other !== item && other.when === item.when && /workshop/i.test(other.name)))
		&& !(item.name === 'AIST Fellowship' && all.some(other => other !== item && other.when === item.when && other.kind === 'Attended' && /^AIST .+ Fellowship$/.test(other.name))));
	return items.sort((a, b) => termOrder(b.when).localeCompare(termOrder(a.when)) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (b.date || termOrder(b.when)).localeCompare(a.date || termOrder(a.when)))
		.map(item => ({ what: item.name, when: item.when, note: item.status, ...(item.more ? { more: item.more } : {}) }));
}

const SEASONS = ['IAP', 'SP', 'SU', 'FA'];
/** Where a term like "FA24" falls: its year, then its season within the year. Undefined for anything else. */
function termRank(code: string): number | undefined {
	const [, season, year] = clean(code).match(/^(IAP|SP|SU|FA)(\d\d)$/) ?? [];
	return season ? (2000 + Number(year)) * 4 + SEASONS.indexOf(season) : undefined;
}

/** Why a term cannot be this person's, if it cannot: an undergraduate in the class of Y arrives in the fall of
 * Y-4, so the summer before is the earliest MAIA could have met them. Other degrees, or no class year, say nothing. */
export function beforeTheirTime(person: PersonFields | undefined, code: string): string | undefined {
	const year = classYear(person);
	const rank = termRank(code);
	if (!year || rank === undefined) return undefined;
	return rank < (year - 4) * 4 + SEASONS.indexOf('SU') ? `Before a class of ${year} undergraduate would have started.` : undefined;
}

export const UNCONFIRMED = 'Matched by name only and not yet confirmed in Match review.';

/** The applicant's past as reviewers see it, and the lines held back with the reason. `record` is the People record
 * matched by the applicant's address (nothing is shown without one), `rows` that record's History rows, and
 * `inReview` the Source Keys still waiting in MAIA People's Match review table. */
export function applicantPast(record: PersonRecord | null | undefined, rows: HistoryFields[], appliedTerm: string, inReview: Set<string> = new Set()): { past: PastLine[]; flagged: FlaggedLine[] } {
	if (!record) return { past: [], flagged: [] };
	const own = rows.filter(row => !row.Person || row.Person.includes(record.id));
	const reason = (row: HistoryFields) => beforeTheirTime(record.fields, clean(row.Term)) ?? (inReview.has(clean(row['Source Key'])) ? UNCONFIRMED : undefined);
	const past = pastLines(own.filter(row => !reason(row)), appliedTerm);
	const shown = new Set(past.map(line => `${line.what}|${line.when}`));
	const flagged: FlaggedLine[] = [];
	for (const why of new Set(own.map(reason).filter((value): value is string => !!value))) {
		for (const line of pastLines(own.filter(row => reason(row) === why), appliedTerm)) if (!shown.has(`${line.what}|${line.when}`)) flagged.push({ ...line, why });
	}
	return { past, flagged };
}
