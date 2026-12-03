// Refreshes the handbook text from its three Google Docs, each with a tab per chapter (BOOKS
// and CHAPTERS in src/lib/portal/handbook.ts). Save a chapter's tab as Markdown to
// tmp/handbook/<chapter id>.md and run this to rewrite the text the portal shows.
// Chapters with no file are left as they are.
//
//   node --experimental-strip-types scripts/portal-handbook.mjs tmp/handbook
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BOOKS, CHAPTERS, HANDBOOK, fromMarkdown } from '../src/lib/portal/handbook.ts';

const dir = process.argv[2] ?? 'tmp/handbook';
const changed = [];
const docs = CHAPTERS.map(({ id, book, tab, under }) => {
	const doc = BOOKS.find(item => item.id === book).doc;
	const before = HANDBOOK.find(item => item.id === id);
	const file = `${dir}/${id}.md`;
	if (!existsSync(file)) {
		if (!before) throw new Error(`No text for the ${id} chapter: save its tab to ${file}.`);
		const { title, summary, sections } = before;
		return { id, book, doc, tab, ...(under ? { under } : {}), title, summary, sections };
	}
	const after = { id, book, doc, tab, ...(under ? { under } : {}), ...fromMarkdown(readFileSync(file, 'utf8')) };
	if (JSON.stringify(after) !== JSON.stringify(before)) changed.push(id);
	return after;
});
writeFileSync(
	'src/lib/portal/handbookText.ts',
	`// Written by scripts/portal-handbook.mjs from the handbook's Google Doc. Edit the doc, not this file.\nimport type { HandbookDoc } from './handbook.ts';\n\nexport const HANDBOOK: HandbookDoc[] = ${JSON.stringify(docs, null, '\t')};\n`
);
console.log(changed.length ? `Updated: ${changed.join(', ')}` : 'No changes');
