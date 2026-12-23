// The three parts of a project update: a few sentences, then bullets on what was done and what is next. Kept as plain text in
// `Pulse.text`, so Atlas and anything else that reads one needs nothing special. Written in PostUpdate.svelte, drawn in
// UpdateText.svelte.
export const DID = 'What we did', NEXT = 'What’s next';
export type UpdateParts = { words: string; did: string[]; next: string[] };

const heading = (line: string) => {
	const said = line.trim().toLowerCase().replace(/’/g, "'").replace(/:$/, '');
	return said === 'what we did' ? 'did' : said === "what's next" ? 'next' : undefined;
};
/** One bullet a line, however it was typed. */
export const bullets = (text: string) => text.split('\n').map(line => line.replace(/^\s*(?:[-*•–]\s+)?/, '').trim()).filter(Boolean);

/** An update with no headings is all `words`. */
export function updateParts(text: string): UpdateParts {
	const lines: Record<keyof UpdateParts, string[]> = { words: [], did: [], next: [] };
	let part: keyof UpdateParts = 'words';
	for (const line of text.split('\n')) {
		const found = heading(line);
		if (found) part = found;
		else lines[part].push(line);
	}
	return { words: lines.words.join('\n').trim(), did: bullets(lines.did.join('\n')), next: bullets(lines.next.join('\n')) };
}
export function updateText({ words, did, next }: UpdateParts): string {
	const list = (title: string, items: string[]) => (items.length ? [`${title}\n${items.map(item => `- ${item}`).join('\n')}`] : []);
	return [...(words.trim() ? [words.trim()] : []), ...list(DID, did), ...list(NEXT, next)].join('\n\n');
}
