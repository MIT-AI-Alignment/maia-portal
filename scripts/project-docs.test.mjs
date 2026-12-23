// What Atlas writes in each project's Google Doc, run against a small stand-in for the Docs API: one tab as a row of characters.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sectionsOf, signature, stampRequests, tabRequests } from '../src/lib/portal/projectDocs.ts';

const DATE = '\u0001';
/** `chars` starts at index 1. Each is { c, day? }. */
function open(text) {
	const doc = { chars: [], ranges: [] };
	for (const part of text.split(/(\[\d{4}-\d\d-\d\d\])/)) {
		if (/^\[\d{4}/.test(part)) doc.chars.push({ c: DATE, day: part.slice(1, 11) });
		else doc.chars.push(...[...part].map(c => ({ c })));
	}
	return doc;
}
const show = doc => doc.chars.map(x => (x.day ? `[${x.day}]` : x.c)).join('');
function apply(doc, requests) {
	const splice = (index, remove, add) => {
		assert.ok(index >= 1 && index <= doc.chars.length, `inside the doc: ${index} of ${doc.chars.length}`);
		assert.ok(index - 1 + remove < doc.chars.length || !remove, 'the last paragraph stays');
		doc.chars.splice(index - 1, remove, ...add);
		const move = at => (at <= index ? at : at < index + remove ? index : at - remove);
		doc.ranges = doc.ranges.map(r => ({ ...r, start: move(r.start), end: move(r.end) })).filter(r => r.end > r.start)
			.map(r => ({ ...r, start: r.start > index ? r.start + add.length : r.start, end: r.end > index ? r.end + add.length : r.end }));
	};
	for (const request of requests) {
		const [kind, body] = Object.entries(request)[0];
		if (kind === 'insertText') splice(body.location.index, 0, [...body.text].map(c => ({ c })));
		else if (kind === 'insertDate') splice(body.location.index, 0, [{ c: DATE, day: body.dateElementProperties.timestamp.slice(0, 10) }]);
		else if (kind === 'deleteContentRange') splice(body.range.startIndex, body.range.endIndex - body.range.startIndex, []);
		else if (kind === 'deleteNamedRange') doc.ranges = doc.ranges.filter(r => r.name !== body.name);
		else if (kind === 'createNamedRange') doc.ranges.push({ name: body.name, start: body.range.startIndex, end: body.range.endIndex });
		else assert.ok(body.range.endIndex <= doc.chars.length + 1 && body.range.endIndex > body.range.startIndex, kind);
	}
	return doc;
}
/** The doc as the API gives it. */
function tab(doc) {
	const content = [{ endIndex: 1 }];
	let start = 1, elements = [];
	doc.chars.forEach((x, i) => {
		const at = i + 1;
		if (x.day) elements.push({ startIndex: at, endIndex: at + 1, dateElement: { dateElementProperties: { timestamp: `${x.day}T17:00:00Z` } } });
		else elements.push({ startIndex: at, endIndex: at + 1, textRun: { content: x.c } });
		if (x.c === '\n') {
			content.push({ startIndex: start, endIndex: at + 1, paragraph: { elements } });
			[start, elements] = [at + 1, []];
		}
	});
	return { tabProperties: { tabId: 't.1', title: 'Updates' }, documentTab: { body: { content }, namedRanges: Object.fromEntries(doc.ranges.map((r, i) => [r.name, { namedRanges: [{ namedRangeId: String(i), name: r.name, ranges: [{ startIndex: r.start, endIndex: r.end }] }] }])) } };
}
const held = doc => [...doc.ranges].sort((a, b) => a.start - b.start).map(r => show({ chars: doc.chars.slice(r.start - 1, r.end - 1) }));

const people = { ana: 'Ana Example', ben: 'Ben Example' };
const project = { id: 'p', parts: [{ id: 'facilitator', name: 'Facilitator', personIds: [] }, { id: 'curriculum', name: 'Curriculum', personIds: [] }], facts: {} };
const update = (id, at, text, more = {}) => ({ id, by: 'ana', at, text, ...more });
const run = (doc, p, which = 'updates', today = '2027-03-01') => {
	const wanted = sectionsOf(p, id => people[id])[which];
	apply(doc, tabRequests(tab(doc), wanted, today));
	assert.deepEqual(tabRequests(tab(doc), wanted, today), [], 'nothing more to do');
	return doc;
};

test('an empty tab gets the date line and every day, newest first', () => {
	const doc = run(open('\n'), { ...project, updates: [update('a', '2027-02-01T15:00:00Z', 'Older'), update('b', '2027-02-10T15:00:00Z', 'Two\n\nparagraphs', { part: 'curriculum' }), update('c', '2027-02-10T18:00:00Z', 'Later that day', { by: 'ben', part: 'main' })] });
	assert.equal(show(doc), 'Last updated [2027-03-01]\n[2027-02-10]\nLogistics, Ben Example\nLater that day\nCurriculum, Ana Example\nTwo\nparagraphs\n[2027-02-01]\nAna Example\nOlder\n\n');
	assert.deepEqual(held(doc).map(text => text.slice(0, 12)), ['[2027-02-10]', '[2027-02-01]']);
});

test('a changed day is written again and the rest, with what people typed, is left', () => {
	const first = { ...project, updates: [update('a', '2027-02-01T15:00:00Z', 'Older'), update('b', '2027-02-10T15:00:00Z', 'Newer')] };
	const doc = run(open('Last updated [2027-01-02]\nNotes from the team\n'), first);
	assert.match(show(doc), /^Last updated \[2027-03-01\]\n\[2027-02-10\]\nAna Example\nNewer\n\[2027-02-01\]\nAna Example\nOlder\nNotes from the team\n$/);
	const next = { ...project, updates: [update('a', '2027-02-01T15:00:00Z', 'Older'), update('b', '2027-02-10T15:00:00Z', 'Newer, corrected'), update('d', '2027-02-05T15:00:00Z', 'Between'), update('e', '2027-02-20T15:00:00Z', 'Newest')] };
	run(doc, next);
	assert.deepEqual(held(doc), ['[2027-02-20]\nAna Example\nNewest\n', '[2027-02-10]\nAna Example\nNewer, corrected\n', '[2027-02-05]\nAna Example\nBetween\n', '[2027-02-01]\nAna Example\nOlder\n']);
	const kept = tabRequests(tab(doc), sectionsOf({ ...next, updates: next.updates.filter(item => item.id !== 'd') }, id => people[id]).updates, '2027-03-02');
	assert.equal(kept.filter(request => request.insertText).length, 0, 'taking one out writes nothing');
	apply(doc, kept);
	assert.match(show(doc), /Newer, corrected\n\[2027-02-01\]\nAna Example\nOlder\nNotes from the team\n$/);
	run(doc, { ...project, updates: [] });
	assert.equal(show(doc), 'Last updated [2027-03-01]\nNotes from the team\n');
});

test('a doc that ends with the last section still takes changes', () => {
	const one = { ...project, updates: [update('a', '2027-02-01T15:00:00Z', 'Only')] };
	const doc = run(open('\n'), one);
	doc.chars.pop(); // the blank line at the end
	run(doc, { ...project, updates: [update('a', '2027-02-01T15:00:00Z', 'Only, longer')] });
	assert.match(show(doc), /Only, longer\n\n$/);
	const typed = open('Last updated yesterday\n');
	run(typed, one);
	assert.equal(show(typed), 'Last updated [2027-03-01]\n[2027-02-01]\nAna Example\nOnly\n\n');
});

test('briefs have their parts under headings, and a term’s goes by its name', () => {
	const p = { ...project, pulse: [{ due: '2027-01-21', by: 'ben', at: '2027-01-21T12:00:00Z', text: 'We met.\n\nWhat we did\n- One\n- Two\n\nWhat’s next\n- Three' }, { due: '2026-12-20', by: '', term: 'Fall 2026', at: '2026-12-22T12:00:00Z', text: 'We began.' }, { due: '2027-01-21', by: 'example-1', at: '', text: 'Made up' }] };
	const doc = run(open('\n'), p, 'briefs');
	assert.equal(show(doc), 'Last updated [2027-03-01]\n[2027-01-21]\nBy Ben Example\nWe met.\nWhat we did\nOne\nTwo\nWhat’s next\nThree\nFall 2026 Brief\nWe began.\n\n');
	const requests = tabRequests(tab(open('\n')), sectionsOf(p, id => people[id]).briefs, '2027-03-01');
	assert.equal(requests.filter(request => request.createParagraphBullets).length, 2);
});

test('the line on a Planning Doc changes only when the day does', () => {
	const doc = open('Last updated [2027-01-02]\nIdeas\n');
	assert.deepEqual(stampRequests(tab(doc), '2027-01-02').requests, []);
	assert.equal(show(apply(doc, stampRequests(tab(doc), '2027-01-05').requests)), 'Last updated [2027-01-05]\nIdeas\n');
	assert.deepEqual(stampRequests(tab(open('Ideas\n')), '2027-01-05').requests, [], 'one without the line is left alone');
	assert.notEqual(signature(sectionsOf({ ...project, updates: [update('a', '2027-02-01T15:00:00Z', 'x')] }, () => 'A')), signature(sectionsOf(project, () => 'A')));
});
