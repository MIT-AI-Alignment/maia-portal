// The people offered wherever someone is picked by name: projects, one-on-ones, Bigs, appreciation, check-in, View as.
import { roleLabel, standing, type Person } from './model.ts';
import { yearLabel } from './studies.ts';
import { majorLabel } from './courses.ts';

/** False for a few old records that have a mailing-list address for a name ("[Mailinglist] someone@mit.edu"). They are kept, but never offered. */
export const hasName = (person: Pick<Person, 'name'>) => !person.name.includes('@');

/** Those people as dropdown options, each with a word on who they are: their role ("Organizer", "Affiliate"). People who
 * share a name and a role also get their class, then their major, then their address, until they differ. Only what the
 * viewer was sent is used, so a fellow, who is not sent other people's class or major, sees roles alone. */
export function pickPeople(people: Person[]): { value: string; label: string; personId: string; detail: string }[] {
	const listed = people.filter(hasName).map(person => ({ person, detail: roleLabel(person.role, standing(person)) }));
	const looks = (row: (typeof listed)[number]) => `${row.person.name.trim().toLowerCase()}|${row.detail}`;
	for (const more of [(p: Person) => yearLabel(p.year), (p: Person) => majorLabel(p.course), (p: Person) => p.email]) {
		const seen = new Map<string, number>();
		for (const row of listed) seen.set(looks(row), (seen.get(looks(row)) ?? 0) + 1);
		const alike = listed.filter(row => seen.get(looks(row))! > 1);
		if (!alike.length) break;
		for (const row of alike) row.detail = [row.detail, more(row.person)].filter(Boolean).join(', ');
	}
	return listed.map(({ person, detail }) => ({ value: person.id, label: person.name, personId: person.id, detail }));
}
