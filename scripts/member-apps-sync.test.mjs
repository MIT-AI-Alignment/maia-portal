// The Membership Applications table in Airtable is the source for membership applications: how a row
// becomes an application, where a review is written, and what wins when the two differ.
// Run with: node --experimental-strip-types --test scripts/member-apps-sync.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { absorb, decided, finalCells, hasPangram, knownFor, mergeApplication, mergedFrom, pangramCells, reviewCells, tableApplication } from '../src/lib/portal/memberApps.ts';
import { STANCES } from '../src/lib/portal/model.ts';

const WHY = 'What do you want to get out of MAIA?';
const CAREER = 'What are your current career plans?';
const APPROACHES = "Are there any approaches to AI risk that you're excited to work on? If so, explain. If not, tell us what approaches you've considered and why you don't find them interesting.";
const person = (id, name, role = 'exec', email = `${id}@example.edu`) => ({ id, name, role, email });
const people = [person('dana', 'Dana Reed'), person('sam', 'Sam Okoye'), person('lee', 'Lee Park', 'organizer'), person('fay', 'Fay Novak', 'fellow', 'fay@example.edu')];
const row = (fields, id = 'recROW00000000001') => ({
	id, createdTime: '2026-12-01T10:00:00.000Z',
	fields: { Name: 'Fay Novak', Email: 'Fay@Example.edu ', Source: 'Ops Hub Applications', Submitted: '2026-12-01', ...fields }
});
const read = (fields, id) => tableApplication(row(fields, id), people, '2026-12-08');

test('a row becomes an application: answers by source, the form row keeps its id', () => {
	const made = read({ [WHY]: ' To learn ', [APPROACHES]: 'Evals', [CAREER]: 'Policy', 'MAIA ID': 'MAIA-0042', 'Record Link': 'https://airtable.com/appX/tblY/recFORM0000000001/' });
	assert.equal(made.id, 'recFORM0000000001');
	assert.equal(made.email, 'fay@example.edu');
	assert.equal(made.personId, 'fay');
	assert.deepEqual(made.answers, [{ label: 'Why MAIA', text: 'To learn' }, { label: 'Approaches to AI risk', text: 'Evals' }, { label: 'Career plans', text: 'Policy' }]);
	assert.deepEqual([made.airtable.row, made.airtable.maiaId, made.at, made.status], ['recROW00000000001', 'MAIA-0042', '2026-12-01', 'pending']);
	// The older form asked something else in the same column.
	assert.equal(read({ Source: 'Permanent Tables Member Applications', [APPROACHES]: 'Evals' }).answers[0].label, 'Interests in AI');
	// A row the copy automation could not link back to the form gets the row's own id.
	assert.equal(read({}).id, 'recROW00000000001');
	assert.equal(read({ Email: '' }), null);
	assert.equal(read({ Source: "Membership Application FA'23" }), null, 'the fall 2023 archive stays out');
});

test('ratings: a reviewer’s own column first, then the older columns, each under the reviewer', () => {
	const made = read({
		'Dana rating': 'AISF accept', 'Dana comments': ' Strong in discussion ', 'Dana Decision': 'Weak Accept',
		'Sam Membership Rating': 'Reject (Distance)', 'Lee Decision': '[assigned]', 'Robin Decision': 'Strong Accept',
		'Initial Decision': 'Accept', 'Legacy Final Decision': 'Accept', 'Sam comments': 'a comment with no rating'
	});
	assert.deepEqual(made.reviews.map(r => [r.by, r.stance, r.note]), [
		['dana', 'Indifferent', 'Strong in discussion'], ['Robin', 'Strong accept', undefined], ['sam', 'Reject', 'Distance']
	]);
	assert.deepEqual([made.airtable.initial, made.airtable.final], ['Accept', 'Accept']);
});

test('the Decision column: what counts as accepted, and which decision is shown', () => {
	assert.deepEqual(['Accept', 'Reject', 'Non-local reject', 'Defer', 'Interview', 'Do AISF', 'Refer to AISF (auto-approved)', 'No decision recorded', ''].map(decided),
		['approved', 'declined', 'declined', 'pending', 'pending', 'declined', 'declined', 'pending', 'pending']);
	assert.equal(read({ Decision: 'Defer', 'Legacy Final Decision': 'Accept' }).airtable.final, 'Defer');
	assert.equal(read({ Decision: 'No decision recorded', 'Legacy Final Decision': 'Reject' }).airtable.final, 'Reject');
	assert.equal(read({ Decision: 'Accept', 'Decision Email Sent': '2026-12-05' }).airtable.emailedAt, '2026-12-05');
});

test('a review is written to the reviewer’s own two columns', () => {
	assert.deepEqual(reviewCells(people[0], people, { stance: 'Defer', note: 'Ask again in spring' }), { 'Dana rating': 'Weak reject', 'Dana comments': 'Ask again in spring' }, 'a rating saved under an older name is written under its new one');
	assert.deepEqual(reviewCells(people[0], people, { stance: 'Accept' }), { 'Dana rating': 'Accept', 'Dana comments': null }, 'a comment taken out is cleared');
	assert.equal(reviewCells(people[2], people, { stance: 'Accept' }), null, 'organizers have no columns');
	const twoDanas = [...people, person('dana2', 'Dana Wu')];
	assert.equal(reviewCells(twoDanas[0], twoDanas, { stance: 'Accept' }), null, 'two reviewers with one first name: neither is guessed');
});

const owners = new Set(['dana', 'sam']);
const held = (over = {}) => ({
	id: 'recFORM0000000001', personId: 'fay', name: 'Fay Novak', email: 'fay@example.edu', answers: [{ label: 'Why MAIA', text: 'Old words' }],
	status: 'pending', at: '2026-12-01', reviews: [], airtable: { row: 'recROW00000000001' }, ...over
});

test('conflict rule: the table wins over what the portal held', () => {
	const fresh = read({ [WHY]: 'New words', 'Dana rating': 'Reject', 'Dana comments': 'Changed in Airtable', 'Record Link': 'https://airtable.com/appX/tblY/recFORM0000000001' });
	const known = held({
		reviews: [{ by: 'dana', stance: 'Accept', note: 'Said in the portal, already written', at: '2026-12-02' }, { by: 'sam', stance: 'Accept', at: '2026-12-02' }],
		context: [{ by: 'lee', ratings: { interest: 10 }, at: '2026-12-03' }], files: [{ name: 'resume.pdf' }], ai: { ai: 0.1, assisted: 0, label: 'Human', at: '2026-12-01' },
		airtable: { row: 'recROW00000000001', past: [{ what: 'AISF', when: 'FA26' }], maiaId: 'MAIA-0042' }
	});
	const merged = mergeApplication(fresh, known, owners);
	assert.deepEqual(merged.reviews.map(r => [r.by, r.stance, r.note]), [['dana', 'Reject', 'Changed in Airtable']], 'the edit made in Airtable shows, and a rating cleared there is gone');
	assert.equal(merged.answers[0].text, 'New words');
	// What only the portal holds stays.
	assert.deepEqual([merged.context.length, merged.files.length, merged.ai.label, merged.airtable.past.length, merged.airtable.maiaId], [1, 1, 'Human', 1, 'MAIA-0042']);
});

test('conflict rule: a review saved in the portal and not yet written is kept until it is', () => {
	const fresh = read({ 'Dana rating': 'Accept', 'Record Link': 'https://airtable.com/appX/tblY/recFORM0000000001' });
	const saved = { by: 'dana', stance: 'Defer', note: 'Just saved', at: '2026-12-08', pending: true };
	const merged = mergeApplication(fresh, held({ reviews: [saved] }), owners);
	assert.deepEqual(merged.reviews, [saved]);
	// Once written, the table holds the same and the mark is gone: nothing is left to keep.
	const after = mergeApplication(read({ 'Dana rating': 'Defer', 'Dana comments': 'Just saved', 'Record Link': 'https://airtable.com/appX/tblY/recFORM0000000001' }), held({ reviews: [{ by: 'dana', stance: 'Defer', note: 'Just saved', at: '2026-12-08' }] }), owners);
	assert.deepEqual(after.reviews, [{ by: 'dana', stance: 'Weak reject', note: 'Just saved', at: '2026-12-08' }], 'and it keeps the day it was given');
});

test('the first time an application meets the table, reviews made in the portal are kept to be written', () => {
	const fresh = read({ 'Sam Decision': 'Weak Accept', 'Record Link': 'https://airtable.com/appX/tblY/recFORM0000000001' });
	const known = held({ airtable: {}, reviews: [
		{ by: 'dana', stance: 'Accept', note: 'From the portal', at: '2026-11-20' }, { by: 'sam', stance: 'Weak accept', at: '2026-11-01' }, { by: 'Robin', stance: 'Reject', at: '2026-11-01' }
	] });
	const merged = mergeApplication(fresh, known, owners);
	assert.deepEqual(merged.reviews.map(r => [r.by, r.stance, r.at, r.pending]), [['sam', 'Weak accept', '2026-11-01', undefined], ['dana', 'Accept', '2026-11-20', true]]);
	// Afterwards the table decides alone.
	const again = mergeApplication(fresh, { ...merged, reviews: merged.reviews.map(({ pending, ...r }) => r) }, owners);
	assert.deepEqual(again.reviews.map(r => r.by), ['sam']);
});

test('an accept or reject reaches the applicant only once its email has gone out', () => {
	const link = { 'Record Link': 'https://airtable.com/appX/tblY/recFORM0000000001' };
	assert.equal(mergeApplication(read({ ...link, Decision: 'Accept' }), held(), owners).status, 'pending');
	assert.equal(mergeApplication(read({ ...link, Decision: 'Accept' }), undefined, owners).status, 'pending');
	assert.equal(mergeApplication(read({ ...link, Decision: 'Accept', 'Decision Email Sent': '2026-12-05' }), held(), owners).status, 'approved');
	assert.equal(mergeApplication(read({ ...link, Decision: 'Reject', 'Decision Email Sent': '2026-12-05' }), held(), owners).status, 'declined');
	assert.equal(mergeApplication(read({ ...link, Decision: 'Accept' }), held({ status: 'approved' }), owners).status, 'approved', 'an outcome already shown stays');
	assert.equal(mergeApplication(read({ ...link, Decision: 'Defer' }), held({ status: 'approved' }), owners).status, 'pending', 'a decision taken back in Airtable is taken back here');
});

test('finding the application a row belongs to', () => {
	const fresh = read({});
	const byRow = held({ id: 'other' });
	const byId = held({ id: 'recROW00000000001', airtable: {} });
	const sameDay = held({ id: 'x1', airtable: undefined });
	assert.equal(knownFor(fresh, [sameDay, byId, byRow]), byRow);
	assert.equal(knownFor(fresh, [sameDay, byId]), byId);
	assert.equal(knownFor(fresh, [sameDay]), sameDay);
	assert.equal(knownFor(fresh, [held({ id: 'x2', airtable: undefined, at: '2026-11-01' })]), undefined);
	assert.equal(mergeApplication(fresh, byRow, owners).id, 'other', 'the application keeps the id it has');
});

test('a table row with only a first name takes the last name from the roster entry with its address', async () => {
	const { tableApplication } = await import('../src/lib/portal/memberApps.ts');
	const row = fields => ({ id: 'recAAAAAAAAAAAAAA', createdTime: '2026-11-01T00:00:00.000Z', fields: { Email: 'sam@example.com', ...fields } });
	const roster = [{ id: 'slee', name: 'Sam Lee', email: 'sam@example.com', role: 'member' }];
	assert.equal(tableApplication(row({ Name: 'Sam' }), roster, '2026-12-08').name, 'Sam Lee');
	assert.equal(tableApplication(row({ 'First Name': 'Sam', 'Last Name': 'Lee' }), [], '2026-12-08').name, 'Sam Lee');
	assert.equal(tableApplication(row({ Name: 'Sam Lee', 'Last Name': 'Lee' }), [], '2026-12-08').name, 'Sam Lee');
});

test('a Pangram result goes to four cells, and a row that holds them is left alone', () => {
	const cells = pangramCells({ ai: 0.123456, assisted: 0, label: 'Mostly Human Written', at: '2026-12-08' });
	assert.deepEqual(cells, { 'Pangram result': 'Mostly Human Written', 'Pangram AI share': 0.1235, 'Pangram AI-assisted share': 0, 'Pangram checked': '2026-12-08' });
	assert.equal(hasPangram({ ...cells }, cells), true);
	assert.equal(hasPangram({}, cells), false);
	assert.equal(hasPangram({ ...cells, 'Pangram result': 'Human Written' }, cells), false);
	assert.equal(hasPangram({ ...cells, 'Pangram AI share': 0.5 }, cells), false);
});

test('Pangram highlights land on the answers when Pangram tidied the text it read', async () => {
	const { marks } = await import('../src/lib/portal/pangramCheck.ts');
	// Pangram drops blank lines, trailing spaces and carriage returns, and counts characters in its own copy.
	const answers = [{ label: 'Why', text: 'First answer here. ' }, { label: 'Plans', text: 'Second one,\r\nsplit over lines.' }, { label: 'Risks', text: 'Third.' }];
	const sent = answers.map(answer => answer.text).join('\n\n');
	const returned = 'First answer here.\nSecond one,\nsplit over lines.\nThird.';
	const windows = [
		{ text: returned.slice(0, 30), label: 'AI-Generated', start_index: 0, end_index: 30 },
		{ text: returned.slice(30, 48), label: 'Human Written', start_index: 30, end_index: 48 },
		{ text: returned.slice(48), label: 'AI-Assisted', start_index: 48, end_index: returned.length }
	];
	const found = marks({ answers }, sent, { stage: 'STAGE_SUCCESS', text: returned, windows });
	const shown = found.map(mark => [mark.a, answers[mark.a].text.slice(mark.s, mark.e), mark.k]);
	assert.deepEqual(shown, [[0, 'First answer here. ', 'ai'], [1, 'Second one,\r', 'ai'], [2, 'Third.', 'assisted']]);
	// Untouched text keeps Pangram's own offsets.
	assert.deepEqual(marks({ answers }, sent, { stage: 'STAGE_SUCCESS', text: sent, windows: [{ text: '', label: 'AI-Generated', start_index: 21, end_index: 32 }] }), [{ a: 1, s: 0, e: 11, k: 'ai' }]);
});

test('a row merged into another hands over what only the portal held', () => {
	assert.deepEqual(mergedFrom({ 'Merged from': 'Ops Hub Applications #968: row recAAAAAAAAAAAAAA, source record recBBBBBBBBBBBBBB, applied 2026-11-26' }), ['recAAAAAAAAAAAAAA', 'recBBBBBBBBBBBBBB']);
	assert.deepEqual(mergedFrom({}), []);
	const base = { personId: 'p', status: 'pending', at: '2026-09-01', name: 'A', email: 'a@mit.edu', answers: [] };
	const stays = { ...base, id: 'stays', reviews: [{ by: 'x', stance: 'Accept', at: '2026-12-01' }], ai: { ai: 0.1, assisted: 0, label: 'Human Written', at: '2026-12-08' } };
	const gone = {
		...base, id: 'gone', files: [{ name: 'resume.pdf' }], context: [{ by: 'f', ratings: {}, at: '2026-12-02' }], ai: { ai: 0.9, assisted: 0, label: 'AI Detected', at: '2026-11-24' },
		reviews: [{ by: 'x', stance: 'Reject', at: '2026-12-02', pending: true }, { by: 'y', stance: 'Defer', at: '2026-12-02', pending: true }, { by: 'z', stance: 'Accept', at: '2026-11-01' }]
	};
	const one = absorb(stays, gone);
	// Its own review and check win; a review still waiting to be written comes over; one the table already had does not.
	assert.deepEqual(one.reviews.map(r => [r.by, r.stance]), [['x', 'Accept'], ['y', 'Defer']]);
	assert.equal(one.ai.label, 'Human Written');
	assert.equal(one.context.length, 1);
	assert.equal(one.files.length, 1);
});

test('a row ticked for exec review carries its reason, and an unticked one carries none', () => {
	assert.equal(read({ 'Needs exec review': true, 'Review flag': ' Two conflicting decisions. ' }).airtable.flag, 'Two conflicting decisions.');
	assert.equal(read({ 'Needs exec review': true }).airtable.flag, 'Flagged in Airtable with no reason given.');
	// A note about something already settled is not a flag.
	assert.equal(read({ 'Review flag': 'Reviewed, keep both rows.' }).airtable.flag, undefined);
});

test('a row from the 2026-27 form carries its basic info, résumé and time to complete', () => {
	const { airtable } = read({
		School: 'MIT', Year: 'Junior', Major: '6-4', 'How long did you take to complete this application?': 4500,
		Resume: [{ filename: 'cv.pdf', url: 'https://example.com/cv.pdf' }], 'Dana rating': 'AISF apply'
	});
	assert.deepEqual([airtable.school, airtable.year, airtable.major, airtable.took], ['MIT', 'Junior', '6-4', '1:15']);
	assert.deepEqual(airtable.resume, [{ name: 'cv.pdf', url: 'https://example.com/cv.pdf' }]);
	const bare = read({}).airtable;
	assert.deepEqual([bare.school, bare.took, bare.resume], [undefined, undefined, undefined]);
});

test('the ratings on offer, and the four older ones that read as one of them', () => {
	assert.deepEqual([...STANCES], ['Strong accept', 'Accept', 'Indifferent', 'Weak reject', 'Reject']);
	const rated = option => read({ 'Dana rating': option }).reviews.find(r => r.by === 'dana')?.stance;
	assert.deepEqual(['Defer', 'AISF accept', 'AISF apply'].map(rated), ['Weak reject', 'Indifferent', 'Indifferent']);
	assert.equal(rated('Distance'), 'Accept');
	assert.deepEqual(['Interview', 'Weak accept'].map(rated), ['Interview', 'Weak accept'], 'other older ratings keep their name');
	assert.equal(read({ Decision: 'Defer' }).airtable.final, 'Defer', 'the decision has its own options');
	const old = read({ 'Dana Membership Rating': 'Reject (Distance)' }).reviews.find(r => r.by === 'dana');
	assert.deepEqual([old?.stance, old?.note], ['Reject', 'Distance']);
});

test('a final decision saved in the portal goes to the Decision column alone, and stays until the table has it', () => {
	const fresh = read({ Decision: 'Reject' });
	const known = { ...fresh, airtable: { ...fresh.airtable, final: 'Accept', finalPending: true } };
	assert.deepEqual(finalCells(known), { Decision: 'Accept' }, 'nothing else, so no "Send decision email"');
	assert.deepEqual(finalCells({ ...known, airtable: { ...known.airtable, final: undefined } }), { Decision: null }, 'cleared');
	assert.equal(finalCells(fresh), null, 'nothing waiting');
	assert.equal(finalCells({ ...known, airtable: { ...known.airtable, row: undefined } }), null, 'no row to write to');
	const kept = mergeApplication(fresh, known, new Set());
	assert.deepEqual([kept.airtable.final, kept.airtable.finalPending], ['Accept', true]);
	const written = mergeApplication(fresh, { ...known, airtable: { ...known.airtable, finalPending: undefined } }, new Set());
	assert.deepEqual([written.airtable.final, written.airtable.finalPending], ['Reject', undefined], 'once written, the table wins');
});

test('conflicting reviews are an accept against a weak reject or a reject; other ratings count for neither side', async () => {
	const { conflicting } = await import('../src/lib/portal/reviewStage.ts');
	const given = (...stances) => conflicting({ reviews: stances.map((stance, i) => ({ by: `r${i}`, stance, at: '2026-12-01' })) });
	assert.equal(given('Strong accept', 'Reject'), true);
	assert.equal(given('Accept', 'Weak reject'), true);
	assert.equal(given('Strong accept', 'Accept'), false);
	assert.equal(given('Reject', 'Weak reject'), false);
	assert.equal(given('Accept', 'Indifferent', 'Interview', 'Distance'), false);
	assert.equal(given(), false);
});

test('the review status starts In review, turns to Discussing on a conflict and back, and is written to its own cell', () => {
	const merged = (fields, known) => mergeApplication(read({ 'Decision Email Sent': undefined, Decision: undefined, ...fields }), known, new Set());
	const written = m => ({ ...m, airtable: { ...m.airtable, stagePending: undefined } });
	const stage = m => [m.airtable.stage, m.airtable.stageAuto, m.airtable.stagePending];
	const calm = { 'Dana rating': 'Accept' };
	const split = { 'Dana rating': 'Accept', 'Zed rating': 'Reject' };
	const start = merged(calm);
	assert.deepEqual(stage(start), ['In review', true, true]);
	assert.deepEqual(finalCells(start), { 'Review status': 'In review' }, 'nothing else, so no email');
	const conflict = merged({ ...split, 'Review status': 'In review' }, written(start));
	assert.deepEqual(stage(conflict), ['Discussing', true, true]);
	assert.equal(conflict.status, 'pending', 'the applicant is shown nothing new');
	assert.deepEqual(stage(merged({ ...calm, 'Review status': 'Discussing' }, written(conflict))), ['In review', true, true], 'settled');
	assert.deepEqual(stage(merged({ ...split, 'Robin rating': 'Interview', 'Review status': 'In review' }, written(start))), ['Interviewing', true, true], 'a reviewer asked for an interview');
	assert.equal(stage(merged({ ...split, 'Decision Email Sent': '2026-12-20' }))[0], 'Finalized');
});

test('a review status picked by hand is never replaced, wherever it was picked', async () => {
	const { pickStage, settleStage } = await import('../src/lib/portal/reviewStage.ts');
	const merged = (fields, known) => mergeApplication(read({ 'Decision Email Sent': undefined, Decision: undefined, ...fields }), known, new Set());
	const written = m => ({ ...m, airtable: { ...m.airtable, stagePending: undefined } });
	const split = { 'Dana rating': 'Accept', 'Zed rating': 'Reject' };
	const conflict = written(merged(split));
	assert.equal(conflict.airtable.stage, 'Discussing');
	const inTable = merged({ ...split, 'Review status': 'In review' }, conflict);
	assert.deepEqual([inTable.airtable.stage, inTable.airtable.stageAuto, inTable.airtable.stagePending], ['In review', false, undefined]);
	assert.equal(merged({ ...split, 'Review status': 'In review' }, inTable).airtable.stage, 'In review', 'still so on the next read');
	const inPortal = written(pickStage(conflict, 'Interviewing'));
	assert.equal(settleStage(inPortal).airtable.stage, 'Interviewing');
	assert.equal(merged({ ...split, 'Review status': 'Interviewing' }, inPortal).airtable.stage, 'Interviewing');
	assert.equal(pickStage(inPortal, 'Discussing').airtable.stageAuto, true, 'picking the automatic one hands it back');
});

test('a review status under its old name is kept and written back under the new one', () => {
	const fresh = read({ Decision: undefined, 'Review status': 'Interview' });
	const kept = mergeApplication(fresh, { ...fresh, airtable: { ...fresh.airtable, stage: 'Interview', stagePending: undefined } }, new Set());
	assert.deepEqual([kept.airtable.stage, kept.airtable.stageAuto], ['Interviewing', false]);
	assert.deepEqual(finalCells(kept), { 'Review status': 'Interviewing' });
	assert.equal(mergeApplication(read({ 'Review status': 'Discuss' }), undefined, new Set()).airtable.stage, 'Discussing');
});

test('Pangram checks go to new, undecided, unchecked applications, within the day\'s allowance', async () => {
	const { due } = await import('../src/lib/portal/pangramCheck.ts');
	const text = Array(80).fill('word').join(' ');
	const app = (id, at, more = {}) => ({ id, at, status: 'pending', answers: [{ label: 'Why', text }], reviews: [], ...more });
	const now = new Date('2026-12-12T15:00:00Z');
	const result = at => ({ ai: 0, assisted: 0, label: 'Human Written', at });
	const all = [
		app('new', '2026-12-11'), app('newest', '2026-12-12'), app('old', '2026-07-31'), app('decided', '2026-12-10', { status: 'approved' }),
		app('done', '2026-12-10', { ai: result('2026-12-12') }), app('short', '2026-12-12', { answers: [{ label: 'Why', text: 'Because.' }] })
	];
	assert.deepEqual(due(all, now, 10).map(m => m.id), ['newest', 'new']);
	// One was already checked today, so an allowance of two has one left.
	assert.deepEqual(due(all, now, 2).map(m => m.id), ['newest']);
	assert.deepEqual(due(all, now, 1), []);
});

test('the decision the ratings give', async () => {
	const { ruledDecision } = await import('../src/lib/portal/decisionRule.ts');
	const rule = (did, ...stances) => ruledDecision({ reviews: stances.map((stance, i) => ({ by: `r${i}`, stance, at: '2026-12-01' })) }, did);
	assert.equal(rule(false, 'Strong accept'), 'Accept', 'one is enough');
	assert.equal(rule(true, 'Strong accept', 'Reject', 'Reject'), 'Accept');
	assert.equal(rule(false), undefined);
	assert.equal(rule(false, 'Accept'), undefined, 'two are needed');
	assert.equal(rule(false, 'Accept', 'Interview', 'Distance'), undefined, 'ratings off the scale do not count');
	const [A, I, W, R] = ['Accept', 'Indifferent', 'Weak reject', 'Reject'];
	assert.deepEqual([rule(false, A, A), rule(true, A, I)], ['Accept', 'Accept'], '0.5 and up');
	for (const did of [false, true]) for (const pair of [[A, W], [I, I], [I, W], [A, R]]) assert.equal(rule(did, ...pair), undefined, `${pair.join()} is in between and needs a third`);
	for (const pair of [[I, R], [W, W], [W, R], [R, R], [A, W, R], [R, R, R]]) assert.deepEqual([rule(false, ...pair), rule(true, ...pair)], ['Reject', 'Reject'], `${pair.join()} is under -0.5`);
	assert.deepEqual([rule(false, A, A, W), rule(true, A, I, I)], ['Accept', 'Accept'], 'just over 0, after a third');
	assert.deepEqual([rule(false, A, W, I), rule(false, A, A, R), rule(false, A, W, W)], ['AISF accept', 'AISF accept', 'AISF accept'], '0 or just under, after a third');
	assert.deepEqual([rule(true, A, W, I), rule(true, A, W, W)], ['Reject', 'Reject'], 'not AISF a second time');
	assert.deepEqual([rule(false, I, I, W, W), rule(true, I, I, W, W)], ['Reject', 'Reject'], 'exactly -0.5');
	const { needsThird } = await import('../src/lib/portal/decisionRule.ts');
	const app = (stances, airtable) => ({ status: 'pending', airtable, reviews: stances.map((stance, i) => ({ by: `r${i}`, stance, at: '2026-12-01' })) });
	assert.deepEqual([app([A, W]), app([A]), app([A, I]), app([A, W], { final: 'Accept' }), app([A, W, 'Interview']), app([I, W]), app([I, R]), app([A, W, I])].map(needsThird), [true, false, false, false, false, true, false, false]);
});

test('having done AISF is coming to it, not applying to it', async () => {
	const { didAisf } = await import('../src/lib/portal/decisionRule.ts');
	const d = { people: [{ id: 'p', email: 'p@x.edu', cohortId: 'U01' }], cohorts: [], register: [], forms: [] };
	const past = note => ({ email: 'q@x.edu', airtable: { past: [{ what: 'AISF', when: "SP26", note }] } });
	assert.deepEqual(['Fellow, 6 sessions', 'Facilitator', 'Not accepted', 'Applied', 'Accepted, did not take part', undefined].map(note => didAisf(d, past(note))), [true, true, false, false, false, false]);
	assert.equal(didAisf(d, { personId: 'p', email: 'p@x.edu' }), false, 'on a cohort list and never came');
	assert.equal(didAisf({ ...d, register: [{ personId: 'p', week: 1, status: 'present' }] }, { personId: 'p', email: 'p@x.edu' }), true);
});

test('a fellow who came to 3 AISF sessions or fewer gets AISF accept in place of being turned down', async () => {
	const { fewSessions, ruledDecision } = await import('../src/lib/portal/decisionRule.ts');
	const rule = (few, ...stances) => ruledDecision({ reviews: stances.map((stance, i) => ({ by: `r${i}`, stance, at: '2026-12-01' })) }, true, few);
	assert.deepEqual([rule(true, 'Reject', 'Reject'), rule(false, 'Reject', 'Reject'), rule(true, 'Accept', 'Accept'), rule(true, 'Reject')], ['AISF accept', 'Reject', 'Accept', undefined]);
	const d = { people: [{ id: 'p', email: 'p@x.edu', cohortId: 'U01' }], cohorts: [], register: [], forms: [] };
	const past = (...notes) => ({ email: 'q@x.edu', airtable: { past: notes.map((note, i) => ({ what: 'AISF', when: `SP2${i}`, note })) } });
	assert.deepEqual([['Fellow, 3 sessions'], ['Fellow, 1 session'], ['Fellow, 4 sessions'], ['Fellow, 2 sessions', 'Fellow, 2 sessions'], ['Fellow'], ['Fellow, 2 sessions', 'Facilitator'], ['Not accepted'], []].map(notes => fewSessions(d, past(...notes))),
		[3, 1, undefined, undefined, undefined, undefined, undefined, undefined]);
	const none = when => ({ email: 'q@x.edu', airtable: { past: [{ what: 'AISF', when, note: 'Accepted, did not take part' }] } });
	assert.deepEqual([fewSessions(d, none("FA'26")), fewSessions(d, none("SP'26"))], [0, undefined], 'accepted this term and never came counts as 0');
	const came = n => ({ ...d, register: Array.from({ length: n }, (_, i) => ({ personId: 'p', week: i + 1, status: 'present' })) });
	const m = { personId: 'p', email: 'p@x.edu', airtable: { past: [{ what: 'AISF', when: "FA'26", note: 'Fellow, 2 sessions' }] } };
	assert.deepEqual([fewSessions(d, m), fewSessions(came(2), m), fewSessions(came(4), m)], [2, 2, undefined], 'one term on record twice counts once');
});

test('a decision from the ratings follows them, and one picked by hand stays', async () => {
	const { settleDecision } = await import('../src/lib/portal/decisionRule.ts');
	const merged = (fields, known) => settleDecision(mergeApplication(read(fields), known, new Set()), false);
	const written = m => ({ ...m, airtable: { ...m.airtable, finalPending: undefined } });
	const two = { 'Dana rating': 'Accept', 'Robin rating': 'Accept' };
	const first = merged(two);
	assert.deepEqual([first.airtable.final, first.airtable.finalPending, first.status], ['Accept', true, 'pending']);
	assert.equal(finalCells(first).Decision, 'Accept');
	const held = merged({ ...two, Decision: 'Accept' }, written(first));
	assert.deepEqual([held.airtable.final, held.airtable.finalPending], ['Accept', undefined], 'nothing to write twice');
	const turned = merged({ 'Dana rating': 'Reject', 'Robin rating': 'Accept', Decision: 'Accept' }, written(held));
	assert.deepEqual([turned.airtable.final, turned.airtable.finalPending], [undefined, true], 'taken back until a third rating');
	assert.equal(finalCells(turned).Decision, null);
	const byHand = merged({ ...two, Decision: 'Reject' }, written(first));
	assert.deepEqual([byHand.airtable.final, byHand.airtable.finalPending, byHand.airtable.finalAuto], ['Reject', undefined, false]);
	assert.equal(merged({ ...two, Decision: 'Reject' }, byHand).airtable.final, 'Reject');
	assert.equal(merged({ ...two, Decision: 'Non-local reject' }).airtable.final, 'Non-local reject', 'decisions from before stay');
	assert.equal(merged({ ...two, Decision: 'No decision recorded' }).airtable.final, undefined, 'marked as having none');
	assert.deepEqual([merged({ ...two, Decision: 'No decision recorded' }, written(first)).airtable.final, merged({ ...two, Decision: 'No decision recorded' }, written(first)).airtable.finalPending], [undefined, undefined]);
	const cleared = { ...first, airtable: { ...first.airtable, final: undefined, finalAuto: false, finalPending: undefined } };
	assert.equal(merged(two, cleared).airtable.final, undefined, 'cleared in the portal');
	const interviewing = merged({ ...two, 'Zed rating': 'Interview' });
	assert.deepEqual([interviewing.airtable.stage, interviewing.airtable.final], ['Interviewing', undefined], 'none while being interviewed');
	assert.equal(merged({ ...two, 'Zed rating': 'Interview', 'Review status': 'In review' }, { ...written(interviewing), airtable: { ...interviewing.airtable, stagePending: undefined } }).airtable.final, 'Accept', 'moved on by hand');
	assert.equal(merged({ ...two, 'Decision Email Sent': '2026-12-20' }).airtable.final, undefined, 'the email has gone out');
});

test('a rating taken back leaves its cell, and an older rating does not come back in its place', () => {
	assert.equal(reviewCells({ id: 'dana', name: 'Dana Lee', role: 'exec' }, [{ id: 'dana', name: 'Dana Lee', role: 'exec' }], { stance: '' })['Dana rating'], null);
	const known = withdrawn => { const m = read({}); return { ...m, reviews: [], airtable: { ...m.airtable, withdrawn: [withdrawn] } }; };
	const by = (fields, held) => mergeApplication(read(fields), held, new Set()).reviews.filter(r => r.by === 'dana').map(r => r.stance);
	assert.deepEqual(by({ 'Dana rating': 'Accept' }, known({ by: 'dana', pending: true })), [], 'the table has not been written yet');
	assert.deepEqual(by({ 'Dana Decision': 'Accept' }, known({ by: 'dana' })), []);
	assert.deepEqual(by({ 'Dana rating': 'Reject' }, known({ by: 'dana' })), ['Reject'], 'rated again in the table');
});

test('the current review cycle leaves out what an earlier one settled', async () => {
	const { isEarlier } = await import('../src/lib/portal/reviewCycle.ts');
	const app = (id, at, more = {}) => ({ id, email: `${id}@mit.edu`, at, status: 'pending', ...more });
	const answered = app('a', '2026-09-05', { status: 'declined', airtable: { emailedAt: '2026-12-08' } });
	const unanswered = app('b', '2026-09-16', { airtable: { final: 'No decision recorded' } });
	const now = app('c', '2026-11-20', { status: 'approved', airtable: { emailedAt: '2026-12-23' } });
	const old = app('d', '2026-11-20', { email: 'Same@mit.edu' });
	const again = app('e', '2026-12-03', { email: 'same@mit.edu' });
	const all = [answered, unanswered, now, old, again];
	assert.deepEqual(all.filter(m => isEarlier(m, all)).map(m => m.id), ['a', 'd']);
});
