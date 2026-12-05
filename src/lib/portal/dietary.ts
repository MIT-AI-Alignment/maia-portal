// What someone cannot eat. MAIA People (Airtable) holds it as one choice from a fixed list and a
// line for anything else; the portal keeps the two as one line of text, the choice first.

/** The choices MAIA People's "Dietary Restrictions" field offers, besides None. */
export const DIETARY = ['Vegan', 'Vegetarian', 'Halal', 'Kosher', 'Gluten-Free', 'Dairy-Free', 'Jain'] as const;

/** The portal's line split back into the choice (or '') and the rest. */
export function splitDietary(text: string | undefined): { choice: string; other: string } {
	const line = (text ?? '').trim();
	for (const choice of DIETARY) {
		if (!line.toLowerCase().startsWith(choice.toLowerCase())) continue;
		const rest = line.slice(choice.length);
		if (!rest.trim() || /^\s*[,;]/.test(rest)) return { choice, other: rest.replace(/^\s*[,;]\s*/, '').trim() };
	}
	return { choice: '', other: line };
}

/** The choice and the rest as the portal keeps them. */
export const joinDietary = (choice: string, other: string) => [DIETARY.find(item => item === choice) ?? '', other.trim()].filter(Boolean).join(', ').slice(0, 200);
