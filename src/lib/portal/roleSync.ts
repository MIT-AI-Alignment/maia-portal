// How a role changed on the Community page counts when the portal is synced from MAIA People
// (scripts/portal-sync-people.mjs). A change is kept in the History table (roleChanges.ts) and settles the role, whatever
// Involvement rows still say: a step down to fellow, or one made before 23 December 2026, left the higher row where it was.
// People with no such change are untouched by any of this.
import { ROLES, type Role } from './model.ts';

/** `term` as a number that grows with time, IAP counting as the spring it comes before. */
export function termOrder(term = ''): number {
	const [, season, year] = term.match(/^(IAP|SP|SU|FA)(\d\d)$/) ?? [];
	return season ? Number(year) * 10 + { IAP: 0, SP: 0, SU: 1, FA: 2 }[season as 'IAP' | 'SP' | 'SU' | 'FA'] : -1;
}

/** A change made in Community, as its History row keeps it. `at` is when it was made, `term` as "FA26". */
export type RoleChange = { role: Role; at: string; date: string; term: string };
/** An Involvement row, with when it was created in Airtable. */
export type RoleRow = { role: string; term: string; created: string };

/** Reads a History row; undefined for one that Community did not write. */
export function roleChange(f: Record<string, unknown>): RoleChange | undefined {
	const [, role, at] = String(f['Source Key'] ?? '').match(/^portal\/setRole\/[^/]+\/([a-z]+)\/(.+)$/) ?? [];
	return role && Object.hasOwn(ROLES, role) && !Number.isNaN(Date.parse(at)) ? { role: role as Role, at, date: String(f.Date ?? at.slice(0, 10)), term: String(f.Term ?? '') } : undefined;
}

/** The Involvement rows as they count: exec, organizer and member rule each other out, so where Community changed someone's role
 * in a term, only rows of the role it left them with count for that term. */
export function settledRows<T extends { Role?: string; Term?: string; createdTime: string }>(rows: T[], changes: RoleChange[]): T[] {
	return rows.filter(row => {
		const change = changes.filter(one => one.term === row.Term).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
		return !change || row.Role === 'Fellow' || row.Role === ROLES[change.role].label || Date.parse(row.createdTime) > Date.parse(change.at);
	});
}

/** Someone's highest row in this term or one still to come: whoever is recorded as exec from next term already has the role. */
export function leadRow<T extends { Role?: string; Term?: string }>(rows: T[], term: string): T | undefined {
	const held = rows.filter(row => termOrder(row.Term) >= termOrder(term));
	return held.find(row => row.Role === 'Exec') ?? held.find(row => row.Role === 'Organizer');
}

/** The role someone holds: `derived` from their Involvement rows, unless their newest change in Community says otherwise.
 * In the term it was made, that change is their role. After that it is the most the older rows can give them. A higher
 * row added to Involvement since, for that term or a later one, is newer word and wins. */
export function settledRole(derived: Role, changes: RoleChange[], rows: RoleRow[], term: string): { role: Role; change?: RoleChange } {
	const change = changes.reduce<RoleChange | undefined>((newest, one) => (!newest || Date.parse(one.at) > Date.parse(newest.at) ? one : newest), undefined);
	if (!change) return { role: derived };
	const rank = (role: string) => ROLES[role.toLowerCase() as Role]?.rank ?? -1;
	if (rows.some(row => Date.parse(row.created) > Date.parse(change.at) && rank(row.role) > rank(change.role) && termOrder(row.term) >= termOrder(change.term))) return { role: derived };
	const settles = termOrder(term) === termOrder(change.term) || rank(derived) > rank(change.role);
	return settles && derived !== change.role ? { role: change.role, change } : { role: derived };
}
