// MAIA People's History table, one row for each thing that happened, and the roles in it. The table is append-only: a
// correction or a change is a new row that names the one it replaces (Replaces, which Airtable shows on the older row as
// Replaced By), and the older row stays as it was. Only the session count of a term still running is kept up to date in
// place. A row with a Role says someone was a fellow, member, organizer or exec in that term; these took over from the
// Involvement table on 24 December 2026, which nothing reads or writes any more.
// Readers go through here, so a replaced row is never counted. Who a row is about is its Person, which a formula reads as their MAIA ID.

export type HistoryRecord = { id: string; createdTime?: string; fields: Record<string, unknown> };

/** For a filterByFormula: rows that nothing has replaced. */
export const CURRENT = `{Replaced By} = ''`;
/** The same, and only the rows that say someone held a role. */
export const ROLES_HELD = `AND({Role} != '', ${CURRENT})`;

/** When a row was recorded. Rows moved from Involvement keep the time they were first recorded there. */
export const recordedAt = (row: HistoryRecord) => String(row.fields.Recorded ?? row.createdTime ?? '');

const STARTS: Record<string, string> = { IAP: '01', SP: '02', SU: '06', FA: '09' };
/** The day a term starts, "2026-09-01" for FA26. Empty for anything else. */
export function termStart(term: unknown): string {
	const [, season, year] = String(term ?? '').match(/^(IAP|SP|SU|FA)(\d\d)$/) ?? [];
	return season ? `20${year}-${STARTS[season]}-01` : '';
}

const ENDS: Record<string, string> = { IAP: '01-31', SP: '05-31', SU: '08-31', FA: '12-14' };
/** Whether a term is over by a day. */
export function termOver(term: unknown, day: string): boolean {
	const [, season, year] = String(term ?? '').match(/^(IAP|SP|SU|FA)(\d\d)$/) ?? [];
	return !!season && `20${year}-${ENDS[season]}` < day;
}

/** Being a member or organizing is a role and not a program anyone took part in, though History names a program for it. */
export const programOf = (program: unknown) => (/^(Membership|Organizing)$/.test(String(program ?? '')) ? '' : String(program ?? ''));

export type RoleHeld = { Person: string[]; Role: string; Term?: string; Program?: string; Started?: string; 'Term Start'?: string; 'Sessions Attended'?: number; 'Weeks Attended'?: string; createdTime: string };
/** Current History rows as the roles they say, one for each person, program and term. */
export function rolesHeld(rows: HistoryRecord[]): RoleHeld[] {
	return rows.filter(({ fields: f }) => f.Role && !(f['Replaced By'] as unknown[] | undefined)?.length).map(row => {
		const f = row.fields as Record<string, never>;
		return {
			Person: f.Person ?? [], Role: f.Role, Term: f.Term, Program: programOf(f.Program) || undefined, Started: f.Started, 'Term Start': termStart(f.Term) || undefined,
			'Sessions Attended': f['Sessions Attended'], 'Weeks Attended': f['Weeks Attended'], createdTime: recordedAt(row)
		};
	});
}

/** What a fellow's row says in words: "Fellow, 6 sessions". Which sessions is in Weeks Attended. */
export const fellowDetail = (sessions: number) => `Fellow${sessions ? `, ${sessions} ${sessions === 1 ? 'session' : 'sessions'}` : ''}`;

const COPIED = ['Summary', 'Person', 'Kind', 'Program', 'Term', 'Date', 'Date Precision', 'Detail', 'Source Base', 'Source Table', 'Source Record', 'Source Key', 'Matched By', 'Role', 'Started', 'Cohort', 'Sessions Attended', 'Weeks Attended', 'Role Source', 'Notes'];
/** A new row that says what an older one did, with these changes, and takes its place. */
export function replacing(row: HistoryRecord, changes: Record<string, unknown>, now: string): Record<string, unknown> {
	const kept = Object.fromEntries(COPIED.filter(name => row.fields[name] !== undefined).map(name => [name, row.fields[name]]));
	return { ...kept, ...changes, Recorded: now, Replaces: [row.id] };
}
