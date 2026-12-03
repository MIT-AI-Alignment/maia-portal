// Handbook text shown at /portal/handbook/. The handbook is three Google Docs (BOOKS), each
// with a tab per chapter: edit a doc, save each changed tab as Markdown to
// tmp/handbook/<chapter id>.md, then run scripts/portal-handbook.mjs to refresh handbookText.ts.

export type HandbookDoc = {
	id: string;
	/** Which of the three documents it is in, and that document's Google Doc. */
	book: string;
	doc?: string;
	/** The chapter's tab in that doc. */
	tab?: string;
	/** The chapter whose sub-tab it is, if any. */
	under?: string;
	title: string;
	summary: string;
	sections: { heading: string; text?: string[]; items?: string[] }[];
};

export { HANDBOOK } from './handbookText.ts';

export const docUrl = (id: string, tab?: string) => `https://docs.google.com/document/d/${id}/edit${tab ? `?tab=${tab}` : ''}`;

/** The handbook's three documents, each a Google Doc. */
export const BOOKS: { id: string; title: string; about: string; doc: string }[] = [
	{ id: 'community', title: 'Community health', about: 'What MAIA is for and how we treat each other', doc: '1C9Uv5kOBPROB2vWx2kQ_mFQOglADRJ8bU1v7yxO7vbs' },
	{ id: 'roles', title: 'Roles and expectations', about: 'What members, organizers, facilitators and leadership take on', doc: '1pruB8B8ZGNoKz4Xr1zjOJBQKNJ1uD3KW_4VK9aybqRQ' },
	{ id: 'operations', title: 'Operations', about: 'Programs, the office, research and the MAIA portal', doc: '1xFtMuExXQS3avu-pbN8P0WtRY2TarltCpvQGhxCVFRc' }
];

/** Every chapter in order: its document, its tab there, and the chapter it is a sub-tab of. */
export const CHAPTERS: { id: string; book: string; tab: string; under?: string }[] = [
	{ id: 'welcome', book: 'community', tab: 't.0' },
	{ id: 'mission', book: 'community', tab: 't.z9fvsdzd5nna' },
	{ id: 'community', book: 'community', tab: 't.8uua4mucna5y' },
	{ id: 'misc', book: 'community', tab: 't.nf38vy33r0vs' },
	{ id: 'membership', book: 'roles', tab: 't.93o6ab4maocs' },
	{ id: 'leadership', book: 'roles', tab: 't.x7u8xmevd096' },
	{ id: 'organizer', book: 'roles', tab: 't.12xcixukn87t', under: 'leadership' },
	{ id: 'titles', book: 'roles', tab: 't.zf1i682dxeby', under: 'leadership' },
	{ id: 'facilitator', book: 'roles', tab: 't.l9ufdlmiljgh' },
	{ id: 'programming', book: 'operations', tab: 't.87acgbw1olq8' },
	{ id: 'office', book: 'operations', tab: 't.tnkjf1q3chaa' },
	{ id: 'card', book: 'operations', tab: 't.y3ec68zf10nd', under: 'office' },
	{ id: 'research', book: 'operations', tab: 't.jg5g80fablk4' },
	{ id: 'portal', book: 'operations', tab: 't.9h5dqu9oilal' },
	{ id: 'using', book: 'operations', tab: 't.t2ocekidhaki', under: 'portal' },
	{ id: 'decisions', book: 'operations', tab: 't.gf4vssq90srx', under: 'portal' }
];

/** A book's chapters, in order. */
export const chaptersOf = <T extends { book: string }>(chapters: T[], book: string) => chapters.filter(chapter => chapter.book === book);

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
