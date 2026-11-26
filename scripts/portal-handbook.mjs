// Refreshes the handbook text from its Google Doc, which has a tab per chapter (the list
// is CHAPTERS in src/lib/portal/handbook.ts). Save a chapter's tab as Markdown to
// tmp/handbook/<chapter id>.md and run this to rewrite the text the portal shows.
// Chapters with no file are left as they are.
//
//   node --experimental-strip-types scripts/portal-handbook.mjs tmp/handbook
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CHAPTERS, HANDBOOK, HANDBOOK_DOC, fromMarkdown } from '../src/lib/portal/handbook.ts';

const dir = process.argv[2] ?? 'tmp/handbook';
const changed = [];
const docs = CHAPTERS.map(({ id, tab, group }) => {
	const before = HANDBOOK.find(item => item.id === id);
	const file = `${dir}/${id}.md`;
	if (!existsSync(file)) {
		if (!before) throw new Error(`No text for the ${id} chapter: save its tab to ${file}.`);
		return { ...before, doc: HANDBOOK_DOC, tab, group };
	}
	const after = { id, doc: HANDBOOK_DOC, tab, group, ...fromMarkdown(readFileSync(file, 'utf8')) };
	if (JSON.stringify(after) !== JSON.stringify(before)) changed.push(id);
	return after;
});
writeFileSync(
	'src/lib/portal/handbookText.ts',
	`// Written by scripts/portal-handbook.mjs from the handbook's Google Doc. Edit the doc, not this file.\nimport type { HandbookDoc } from './handbook.ts';\n\nexport const HANDBOOK: HandbookDoc[] = ${JSON.stringify(docs, null, '\t')};\n`
);
console.log(changed.length ? `Updated: ${changed.join(', ')}` : 'No changes');
