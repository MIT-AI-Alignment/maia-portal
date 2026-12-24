// What Atlas writes in a project's Google Docs. "<Project> (2026-27) Briefs and Updates" has a tab for each: its Biweekly Briefs
// (pulse.ts) and its updates (updates.ts), newest first under a date. "<Project> (2026-27) Planning Doc" is the team's own, and Atlas keeps
// only its "Last updated" line. This file turns the doc as Google's Docs API gives it into the requests that bring it up to date;
// server/portal/projectDocs.ts sends them.
// Each date's section is a named range, "atlas:<key>:<hash of what it says>". Only a section whose words changed in the portal is
// written again, so the others keep their comments, and so does everything people typed around them.
import { dayKey } from './format.ts';
import { isExample, type Project } from './model.ts';
import { areaOf } from './projects.ts';
import { pulseName } from './pulse.ts';
import { DID, NEXT, updateParts } from './updateText.ts';

export const TABS = { briefs: 'Briefs', updates: 'Updates' } as const;
export type TabName = keyof typeof TABS;

/** A paragraph: words, or a date, which is a date chip in the doc. */
type Line = { text: string; style?: 'HEADING_1' | 'HEADING_2'; bullet?: true; strong?: true } | { date: string; style: 'HEADING_1' };
/** One date's section. `day` puts it in order, newest first. */
export type Section = { key: string; day: string; lines: Line[] };

/** A short fingerprint of some text. */
export function hash(text: string): string {
	let [a, b] = [0x811c9dc5, 0x1000193];
	for (let i = 0; i < text.length; i++) {
		a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
		b = Math.imul(b ^ text.charCodeAt(i), 0x5bd1e995);
	}
	return ((a >>> 0).toString(36) + (b >>> 0).toString(36));
}
/** Google Docs takes a new line as a new paragraph and a tab as a deeper bullet. */
const paragraphs = (text: string) => text.replace(/\r/g, '').replace(/[\t\v\f]/g, ' ').split('\n').map(line => line.trim()).filter(Boolean);

/** What each tab should hold. Example people's are left out. */
export function sectionsOf(project: Project, name: (id: string) => string | undefined): Record<TabName, Section[]> {
	const briefs = (project.pulse ?? []).filter(item => !isExample(item.by)).map((item): Section => {
		const { words, did, next } = updateParts(item.text);
		const list = (title: string, items: string[]): Line[] => (items.length ? [{ text: title, style: 'HEADING_2' }, ...items.map((text): Line => ({ text: paragraphs(text).join(' '), bullet: true }))] : []);
		const by = name(item.by);
		return {
			key: `brief:${item.due}`, day: item.due,
			lines: [item.term ? { text: pulseName(item), style: 'HEADING_1' } : { date: item.due, style: 'HEADING_1' }, ...(by ? [{ text: `By ${by}`, strong: true as const }] : []), ...paragraphs(words).map(text => ({ text })), ...list(DID, did), ...list(NEXT, next)]
		};
	});
	const days = new Map<string, Line[]>();
	const posted = (project.updates ?? []).filter(item => !isExample(item.by)).sort((a, b) => b.at.localeCompare(a.at));
	for (const item of posted) {
		const day = dayKey(item.at);
		if (!days.has(day)) days.set(day, [{ date: day, style: 'HEADING_1' }]);
		const about = [areaOf(project, item.part)?.name, name(item.by)].filter(Boolean).join(', ');
		days.get(day)!.push(...(about ? [{ text: about, strong: true as const }] : []), ...paragraphs(item.text).map(text => ({ text })));
	}
	const newest = (a: Section, b: Section) => b.day.localeCompare(a.day);
	return { briefs: briefs.sort(newest), updates: [...days].map(([day, lines]) => ({ key: `day:${day}`, day, lines })).sort(newest) };
}
/** Stands for all of it, to tell whether a doc is behind. */
export const signature = (sections: Record<TabName, Section[]>) => hash(JSON.stringify(sections));

// --- The doc, as the API gives it (only what is read here) ---
type Element = { startIndex?: number; endIndex: number; textRun?: { content?: string }; dateElement?: { dateElementProperties?: { timestamp?: string } } };
type Block = { startIndex?: number; endIndex: number; paragraph?: { elements: Element[] } };
export type DocTab = {
	tabProperties?: { tabId?: string; title?: string };
	documentTab?: { body?: { content?: Block[] }; namedRanges?: Record<string, { namedRanges?: { namedRangeId: string; name: string; ranges?: { startIndex?: number; endIndex: number }[] }[] }> };
	childTabs?: DocTab[];
};
export type Request = Record<string, unknown>;

export const allTabs = (tabs: DocTab[] = []): DocTab[] => tabs.flatMap(tab => [tab, ...allTabs(tab.childTabs)]);
export const tabNamed = (tabs: DocTab[] | undefined, title: string) => allTabs(tabs).find(tab => tab.tabProperties?.title?.trim().toLowerCase() === title.toLowerCase());

const chip = (date: string, index: number, tabId: string): Request => ({
	insertDate: { location: { index, tabId }, dateElementProperties: { timestamp: `${date}T17:00:00Z`, locale: 'en', dateFormat: 'DATE_FORMAT_MONTH_DAY_YEAR_ABBREVIATED', timeFormat: 'TIME_FORMAT_DISABLED' } }
});
const STYLES = 'bold,italic,underline,strikethrough,smallCaps,foregroundColor,backgroundColor,fontSize,weightedFontFamily,baselineOffset,link';
/** A chip takes up one place, like a letter. */
const size = (lines: Line[]) => lines.reduce((sum, line) => sum + ('date' in line ? 1 : line.text.length) + 1, 0);

/** Puts a section in at `index`, the start of a paragraph. What is there takes its style from the paragraph it pushes down, so everything is set. */
function insert(lines: Line[], index: number, tabId: string): Request[] {
	const text = lines.map(line => ('date' in line ? '' : line.text) + '\n').join('');
	const whole = { startIndex: index, endIndex: index + text.length, tabId };
	const out: Request[] = [
		{ insertText: { location: { index, tabId }, text } },
		{ deleteParagraphBullets: { range: whole } },
		{ updateParagraphStyle: { range: whole, paragraphStyle: { namedStyleType: 'NORMAL_TEXT' }, fields: 'namedStyleType,indentStart,indentFirstLine,alignment,spacingMode' } },
		{ updateTextStyle: { range: whole, textStyle: {}, fields: STYLES } }
	];
	const chips: Request[] = [];
	let at = index;
	let bullets: { startIndex: number; endIndex: number; tabId: string } | undefined;
	const close = () => {
		if (bullets) out.push({ createParagraphBullets: { range: bullets, bulletPreset: 'BULLET_DISC_CIRCLE_SQUARE' } });
		bullets = undefined;
	};
	for (const line of lines) {
		const end = at + ('date' in line ? 0 : line.text.length) + 1;
		const range = { startIndex: at, endIndex: end, tabId };
		if ('date' in line) chips.unshift(chip(line.date, at, tabId));
		if (line.style) out.push({ updateParagraphStyle: { range, paragraphStyle: { namedStyleType: line.style }, fields: 'namedStyleType' } });
		if ('text' in line && line.strong) out.push({ updateTextStyle: { range, textStyle: { bold: true }, fields: 'bold' } });
		if ('text' in line && line.bullet) bullets = { startIndex: bullets?.startIndex ?? at, endIndex: end, tabId };
		else close();
		at = end;
	}
	close();
	// Last, and from the bottom up, since each moves what is after it.
	return [...out, ...chips];
}

const said = (block: Block) => (block.paragraph?.elements ?? []).map(element => element.textRun?.content ?? '').join('');
/** The "Last updated" line in the first few paragraphs of a tab: where its date is, and what it says. */
function stamp(content: Block[]) {
	const line = content.filter(block => block.paragraph).slice(0, 3).find(block => /^last updated\b/i.test(said(block)));
	if (!line) return;
	const date = line.paragraph!.elements.find(element => element.dateElement);
	return { end: line.endIndex, start: line.startIndex ?? 1, at: date?.startIndex, day: date?.dateElement?.dateElementProperties?.timestamp?.slice(0, 10) };
}
const LABEL = 'Last updated ';
/** Sets a tab's "Last updated" line. With `add`, one that has none gets it at the top. `lift` is how far that moves what is below. */
export function stampRequests(tab: DocTab, day: string, add = false): { requests: Request[]; lift: number } {
	const tabId = tab.tabProperties!.tabId!, found = stamp(tab.documentTab?.body?.content ?? []);
	const cut = (startIndex: number, endIndex: number) => ({ deleteContentRange: { range: { startIndex, endIndex, tabId } } });
	if (found?.at !== undefined) return { requests: found.day === day ? [] : [cut(found.at, found.at + 1), chip(day, found.at, tabId)], lift: 0 };
	if (found) return { requests: [cut(found.start, found.end - 1), { insertText: { location: { index: found.start, tabId }, text: LABEL } }, chip(day, found.start + LABEL.length, tabId)], lift: LABEL.length + 1 - (found.end - 1 - found.start) };
	if (!add) return { requests: [], lift: 0 };
	return {
		requests: [
			...insert([{ text: LABEL }], 1, tabId),
			{ updateParagraphStyle: { range: { startIndex: 1, endIndex: LABEL.length + 2, tabId }, paragraphStyle: { namedStyleType: 'SUBTITLE' }, fields: 'namedStyleType' } },
			chip(day, LABEL.length + 1, tabId)
		],
		lift: LABEL.length + 2
	};
}

/** The requests, in order, that make a tab hold these sections. Nothing when it already does. */
export function tabRequests(tab: DocTab, wanted: Section[], today: string): Request[] {
	const tabId = tab.tabProperties!.tabId!;
	const content = tab.documentTab?.body?.content ?? [];
	const end = content.at(-1)?.endIndex ?? 2;
	const ranges = Object.values(tab.documentTab?.namedRanges ?? {}).flatMap(group => group.namedRanges ?? []).filter(range => range.name.startsWith('atlas:'));
	// Where each section Atlas wrote is now. Someone may have emptied one, or joined two.
	let last = 0;
	const had = ranges.flatMap(range => {
		const [, kind, day, print] = range.name.split(':');
		const spans = (range.ranges ?? []).map(({ startIndex = 1, endIndex }) => ({ startIndex, endIndex }));
		return spans.length ? [{ key: `${kind}:${day}`, day, print, start: Math.min(...spans.map(s => s.startIndex)), end: Math.max(...spans.map(s => s.endIndex)) }] : [];
	}).sort((a, b) => a.start - b.start).flatMap(one => {
		const start = Math.max(one.start, last);
		if (one.end <= start) return [];
		last = one.end;
		return [{ ...one, start }];
	}).filter((one, index, list) => list.findIndex(other => other.key === one.key) === index);
	const print = (section: Section) => hash(JSON.stringify(section.lines));
	const place = new Map(had.map(one => [one.key, one]));
	const kept = had.filter(one => wanted.some(section => section.key === one.key && print(section) === one.print));
	const added = wanted.filter(section => !kept.some(one => one.key === section.key));
	const gone = had.filter(one => !kept.includes(one));
	if (!added.length && !gone.length) return [];

	const top = stamp(content)?.end ?? 1;
	/** Where a section goes: where it was, else above the next older one, else below the oldest newer one, else under "Last updated". */
	const goes = (section: Section) => {
		const own = place.get(section.key);
		if (own) return own.start;
		const older = had.filter(one => one.day < section.day).sort((a, b) => b.day.localeCompare(a.day))[0];
		if (older) return older.start;
		return had.filter(one => one.day > section.day).sort((a, b) => a.day.localeCompare(b.day))[0]?.end ?? top;
	};
	type Step = { at: number; section?: Section; drop?: number };
	// Down the page: at one place, what is put in goes above what was there, newest first.
	const steps: Step[] = [...added.map((section): Step => ({ at: goes(section), section })), ...gone.map((one): Step => ({ at: one.start, drop: one.end - one.start }))]
		.sort((a, b) => a.at - b.at || Number(!!a.drop) - Number(!!b.drop) || b.section!.day.localeCompare(a.section!.day));

	const out: Request[] = [];
	// A doc's last paragraph can't be deleted, and nothing can go after it, so a blank one is put below first.
	if (steps.some(step => step.at + (step.drop ?? 0) >= end)) out.push({ insertText: { location: { index: end - 1, tabId }, text: '\n' } });
	for (const name of new Set(ranges.map(range => range.name))) out.push({ deleteNamedRange: { name, tabsCriteria: { tabIds: [tabId] } } });
	// From the bottom up, so that nothing moves what is still to be done.
	for (const step of [...steps].reverse()) {
		if (step.drop) out.push({ deleteContentRange: { range: { startIndex: step.at, endIndex: step.at + step.drop, tabId } } });
		else out.push(...insert(step.section!.lines, step.at, tabId));
	}
	const line = stampRequests(tab, today, true);
	out.push(...line.requests);
	// Then every section is named again, where it ended up.
	const moved = (index: number) => steps.reduce((sum, step) => (step.at > index || (step.at === index && step.drop) ? sum : sum + (step.drop ? -step.drop : size(step.section!.lines))), 0);
	const name = (key: string, mark: string, startIndex: number, length: number) => out.push({ createNamedRange: { name: `atlas:${key}:${mark}`, range: { startIndex: startIndex + line.lift, endIndex: startIndex + line.lift + length, tabId } } });
	for (const one of kept) name(one.key, one.print, one.start + moved(one.start), one.end - one.start);
	let shift = 0;
	for (const step of steps) {
		if (step.section) name(step.section.key, print(step.section), step.at + shift, size(step.section.lines));
		shift += step.drop ? -step.drop : size(step.section!.lines);
	}
	return out;
}
