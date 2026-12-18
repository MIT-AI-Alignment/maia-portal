// Handbook text shown at /portal/handbook/. The handbook is four Google Docs (BOOKS), each
// with a tab per chapter: edit a doc, save each changed tab as Markdown to
// tmp/handbook/<chapter id>.md, then run scripts/portal-handbook.mjs to refresh handbookText.ts.

export type HandbookDoc = {
	id: string;
	/** Which of the four documents it is in, and that document's Google Doc. */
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

/** The handbook's four documents, each a Google Doc. */
export const BOOKS: { id: string; title: string; about: string; doc: string }[] = [
	{ id: 'logistics', title: 'Logistics and operations', about: 'The office, card access, reimbursements, Slack and the portal', doc: '1v_V7BHxg880uQd-bsVtYw6fs-zbYPHa3zi9QX-Ztn9k' },
	{ id: 'programs', title: 'Programs and events', about: 'AISF, member meetings, events, projects and signing up', doc: '1oBUY6UN695kKfQkNXhQTdNMB5GpUUlJn0Z1WDJ0a5ls' },
	{ id: 'roles', title: 'Roles and responsibilities', about: 'What members, organizers, facilitators and leadership take on', doc: '13qIvlAKHTX3WdIt1PuhYaOdalj_JV-FMlSfT8n5bNuo' },
	{ id: 'community', title: 'Community health', about: 'What MAIA is for and how we treat each other', doc: '1Cy8_mGMlDdtZOg0uYvTQhneywArtZLXCxqFc2__OOpE' }
];

/** Every chapter in order: its document, its tab there, and the chapter it is a sub-tab of. */
export const CHAPTERS: { id: string; book: string; tab: string; under?: string }[] = [
	{ id: 'welcome', book: 'logistics', tab: 't.0' },
	{ id: 'office', book: 'logistics', tab: 't.4jnjqt9q0r79' },
	{ id: 'card', book: 'logistics', tab: 't.no9epgw1m0p3', under: 'office' },
	{ id: 'travel', book: 'logistics', tab: 't.jfw7w77dkl5w' },
	{ id: 'portal', book: 'logistics', tab: 't.sz5enz5lcous' },
	{ id: 'using', book: 'logistics', tab: 't.9om0g1xjnbtl', under: 'portal' },
	{ id: 'decisions', book: 'logistics', tab: 't.1y12tthic0ir', under: 'portal' },
	{ id: 'programming', book: 'programs', tab: 't.0' },
	{ id: 'aisf', book: 'programs', tab: 't.wn7otrl8xcfa' },
	{ id: 'meetings', book: 'programs', tab: 't.ch1vaitusp5u' },
	{ id: 'programs', book: 'programs', tab: 't.kyikrack897f' },
	{ id: 'projects', book: 'programs', tab: 't.3e5sgkxnh5lf' },
	{ id: 'signup', book: 'programs', tab: 't.ng4j3fan693' },
	{ id: 'membership', book: 'roles', tab: 't.0' },
	{ id: 'leadership', book: 'roles', tab: 't.369fcv8r1nto' },
	{ id: 'organizer', book: 'roles', tab: 't.2w4phycysntl', under: 'leadership' },
	{ id: 'titles', book: 'roles', tab: 't.jthxb85k0c8o', under: 'leadership' },
	{ id: 'facilitator', book: 'roles', tab: 't.12y30546qme8' },
	{ id: 'mission', book: 'community', tab: 't.0' },
	{ id: 'community', book: 'community', tab: 't.xq1rlictgwtv' }
];

// Addresses of chapters and sections that have moved, so old links still land on the right text.
const MOVED: Record<string, string> = {
	operations: 'welcome',
	logistics: 'welcome',
	research: 'programs/research',
	'office/reimbursements-and-conference-travel': 'travel',
	'using/your-profile': 'using/your-account',
	'using/reading-and-posting-in-the-forum': 'using/the-forum',
	'using/reactions-votes-and-karma': 'using/the-forum',
	'using/working-on-a-project': 'projects/working-on-a-project',
	'using/project-pages': 'projects/working-on-a-project',
	'using/starting-and-running-a-project': 'projects/running-a-project'
};

/** Where a handbook address (chapter or chapter/section, without the #) points now. A section of a chapter that is gone goes to where the chapter went. */
export const movedTo = (hash: string) => MOVED[hash] ?? MOVED[hash.split('/')[0]] ?? hash;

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
