// Names of events, programs and projects are in title case everywhere (AGENTS.md). This puts one there however it was
// typed or wherever it was read from.

/** Left lower case inside a name, but not as its first or last word. */
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'nor', 'of', 'on', 'or', 'the', 'to', 'via', 'vs', 'vs.', 'w', 'with', 'x']);

/** "Organizer meeting" as "Organizer Meeting", "Setting up for rooftop social" as "Setting Up for Rooftop Social". Only a
 * first letter is ever raised and nothing is lowered, so "CBAI", "iPhone" and a name already right stay as they are. */
export function titleCase(name: string): string {
	const words = name.split(/(\s+)/);
	const last = words.findLastIndex(word => /\p{L}/u.test(word));
	const first = words.findIndex(word => /\p{L}/u.test(word));
	return words.map((word, n) => {
		// An address is not a word, and "w/" is always small.
		if (/[@_]|:\/\/|\w\.\w/.test(word) || /^w\//.test(word)) return word;
		// A name after a colon starts anew: "Explainer: The US and China".
		const starts = n === first || n === last || /[:–—]$/.test(words[n - 2] ?? '');
		// Each part of "end-of-year" is a word of its own, and so is what follows a bracket, a quote or a slash.
		return word.replace(/(^|[-/("“‘])(\p{Ll}[\p{L}\p{N}'’]*)/gu, (whole, before: string, part: string, at: number) =>
			/\p{Lu}/u.test(part) || (SMALL.has(part) && !(starts && at === 0)) ? whole : before + part[0].toUpperCase() + part.slice(1));
	}).join('');
}
