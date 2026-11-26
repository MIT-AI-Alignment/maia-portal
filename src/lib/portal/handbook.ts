// Handbook text shown at /portal/handbook/. The handbook is one Google Doc with a tab per
// chapter: edit the doc, save each changed tab as Markdown to tmp/handbook/<chapter id>.md,
// then run scripts/portal-handbook.mjs to refresh the text in handbookText.ts.

export type HandbookDoc = {
	id: string;
	doc?: string;
	/** The chapter's tab in that doc. */
	tab?: string;
	/** The heading it sits under in the contents, and its folder in Drive. */
	group: string;
	title: string;
	summary: string;
	sections: { heading: string; text?: string[]; items?: string[] }[];
};

export { HANDBOOK } from './handbookText.ts';

export const docUrl = (id: string, tab?: string) => `https://docs.google.com/document/d/${id}/edit${tab ? `?tab=${tab}` : ''}`;

/** The handbook's Google Doc, and its chapters in order: each one's tab and the heading it sits under in the contents. */
export const HANDBOOK_DOC = '1rEVxAhOZRNafTNkDnXmcBQ2TiuQQMFoxSarZ-O6Zpqw';
export const CHAPTERS: { id: string; tab: string; group: string }[] = [
	{ id: 'welcome', tab: 't.0', group: 'MAIA' },
	{ id: 'mission', tab: 't.z9fvsdzd5nna', group: 'MAIA' },
	{ id: 'community', tab: 't.8uua4mucna5y', group: 'MAIA' },
	{ id: 'misc', tab: 't.nf38vy33r0vs', group: 'MAIA' },
	{ id: 'membership', tab: 't.93o6ab4maocs', group: 'Membership' },
	{ id: 'leadership', tab: 't.x7u8xmevd096', group: 'Leadership' },
	{ id: 'organizer', tab: 't.12xcixukn87t', group: 'Leadership' },
	{ id: 'titles', tab: 't.zf1i682dxeby', group: 'Leadership' },
	{ id: 'programming', tab: 't.87acgbw1olq8', group: 'Programs' },
	{ id: 'facilitator', tab: 't.wleeeny7sh84', group: 'Programs' },
	{ id: 'research', tab: 't.jg5g80fablk4', group: 'Programs' },
	{ id: 'office', tab: 't.tnkjf1q3chaa', group: 'The office' },
	{ id: 'card', tab: 't.y3ec68zf10nd', group: 'The office' },
	{ id: 'portal', tab: 't.9h5dqu9oilal', group: 'The portal' },
	{ id: 'using', tab: 't.t2ocekidhaki', group: 'The portal' },
	{ id: 'decisions', tab: 't.gf4vssq90srx', group: 'The portal' }
];

// A chapter as Markdown, the shape its Google Doc has: a title, a line of summary,
// then a heading per section with its paragraphs and bullets.
export const toMarkdown = (doc: Pick<HandbookDoc, 'title' | 'summary' | 'sections'>) =>
	[
		`# ${doc.title}`,
		doc.summary,
		...doc.sections.flatMap(section => [
			`## ${section.heading}`,
			...(section.text ?? []),
			...(section.items?.length ? [section.items.map(item => `- ${item}`).join('\n')] : [])
		])
	].join('\n\n') + '\n';

export function fromMarkdown(markdown: string): Pick<HandbookDoc, 'title' | 'summary' | 'sections'> {
	const doc = { title: '', summary: '', sections: [] as HandbookDoc['sections'] };
	for (const raw of markdown.split('\n')) {
		// Google escapes punctuation with a backslash when it exports Markdown.
		// Bold and links come through as their text: the portal shows plain paragraphs and lists.
		const line = raw.trim().replace(/\\([^\w\s])/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, '$1');
		const section = doc.sections.at(-1);
		if (!line) continue;
		// A table becomes a list, one row an item with its cells joined; the header row is dropped.
		if (line.startsWith('|') && section) {
			const cells = line.split('|').slice(1, -1).map(cell => cell.trim());
			if (cells.every(cell => /^:?-+:?$/.test(cell))) section.items?.pop();
			else (section.items ??= []).push(cells.filter(Boolean).join(': '));
			continue;
		}
		if (line.startsWith('# ')) doc.title = line.slice(2).trim();
		else if (/^#{2,} /.test(line)) doc.sections.push({ heading: line.replace(/^#+ /, '').trim() });
		else if (!section) doc.summary = doc.summary ? `${doc.summary} ${line}` : line;
		else if (/^([-*]|\d+\.) /.test(line)) (section.items ??= []).push(line.replace(/^([-*]|\d+\.) /, '').trim());
		else (section.text ??= []).push(line);
	}
	return doc;
}
