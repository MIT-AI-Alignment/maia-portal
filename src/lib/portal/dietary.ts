// What someone cannot eat. MAIA People (Airtable) holds it as any number of choices from a fixed list and a
// line for anything else; the portal keeps the two as one line of text, the choices first.

import type { Person } from './model.ts';

/** Said by whoever has no restrictions. It is on file as an answer, and never beside another choice. */
export const NO_DIET = 'None';
/** The other choices MAIA People's "Dietary Restrictions" field offers. */
export const DIETARY = ['Vegetarian', 'Pescatarian', 'Vegan', 'Halal', 'Kosher', 'Gluten-Free', 'Dairy-Free', 'Nut-Free', 'Jain'] as const;

// Other ways people have written a choice, as past forms recorded it.
const ALSO: Record<string, (typeof DIETARY)[number]> = { pescetarian: 'Pescatarian', 'no gluten': 'Gluten-Free', celiac: 'Gluten-Free', coeliac: 'Gluten-Free', 'no dairy': 'Dairy-Free', 'lactose intolerant': 'Dairy-Free', 'no nuts': 'Nut-Free' };
const key = (text: string) => text.toLowerCase().replace(/[\s-]+/g, ' ').replace(/[.!]+$/, '').trim();
const KNOWN = new Map<string, (typeof DIETARY)[number]>([...DIETARY.map(choice => [key(choice), choice] as const), ...Object.entries(ALSO)]);

/** The portal's line split into the choices it names (in list order) and the rest. Each comma- or
 * semicolon-separated part that is exactly a choice counts as one; everything else stays as written. */
export function splitDietary(text: string | undefined): { choices: string[]; other: string } {
	const found = new Set<string>();
	const rest: string[] = [];
	let none = false;
	for (const part of (text ?? '').split(/[,;]/)) {
		const choice = KNOWN.get(key(part));
		if (choice) found.add(choice);
		else if (key(part) === 'none') none = true;
		else if (part.trim()) rest.push(part.trim());
	}
	return { choices: none && !found.size ? [NO_DIET] : DIETARY.filter(choice => found.has(choice)), other: rest.join(', ') };
}

/** The choices and the rest as the portal keeps them. */
export function joinDietary(choices: readonly string[], other: string) {
	const real = DIETARY.filter(choice => choices.includes(choice));
	return [...(!real.length && choices.includes(NO_DIET) ? [NO_DIET] : real), other.trim()].filter(Boolean).join(', ').slice(0, 200);
}

/** What the portal keeps once MAIA People's line is read: `None` there only answers for someone the portal has nothing for, so it never takes a restriction away. */
export const fromPeople = (line: string, held: string | null | undefined) => (!line || (held && splitDietary(line).choices.includes(NO_DIET)) ? held || '' : line);

/** MAIA People's "Dietary Restrictions" value as a list of choices: a list, or one choice from when it held one. */
export const airtableChoices = (value: unknown): string[] =>
	(Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).filter(Boolean);

/** What a group cannot eat: how many need each choice, most common first, and who wrote something else. */
export function tallyDietary(people: Person[]) {
	const needs = people.map(person => ({ person, ...splitDietary(person.dietary) }));
	return {
		counts: DIETARY.map(choice => ({ choice, n: needs.filter(one => one.choices.includes(choice)).length })).filter(c => c.n).sort((a, b) => b.n - a.n),
		notes: needs.filter(one => one.other).map(one => one.person).sort((a, b) => a.name.localeCompare(b.name))
	};
}
export type Tally = ReturnType<typeof tallyDietary>;
