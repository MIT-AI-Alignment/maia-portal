import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY, assign, current, feedbackOf, fellows, isTheirs, termRank } from '../src/lib/portal/aisfReview.ts';

const people = [
	{ id: 'fac1', name: 'Ada Facilitator', email: 'ada@mit.edu' },
	{ id: 'fac2', name: 'Ben Facilitator', email: 'ben@mit.edu' },
	{ id: 'fac3', name: 'Cy Facilitator', email: 'cy@mit.edu' },
	{ id: 'fellow', name: 'Fay Fellow', email: 'fay@mit.edu' }
];
const entry = (by, at, ratings = { understanding: 10, participation: 50, interest: 100 }, note) => ({ by, at, ratings, note });
const block = (facilitator, comments = '') => ({ ...EMPTY, facilitator, understanding: 'Top 10%', participation: 'Top half', interest: 'Bottom half', comments });

test('feedback is written with the option names the Airtable columns have', () => {
	assert.deepEqual(feedbackOf(entry('fac1', '2026-12-01', { understanding: 10, participation: 25, interest: 50 }, ' Sharp. '), people),
		{ facilitator: 'Ada Facilitator', understanding: 'Top 10%', participation: 'Top 25%', interest: 'Top half', comments: 'Sharp.' });
	assert.deepEqual(feedbackOf(entry('fac1', '2026-12-01', { interest: 100 }), people),
		{ facilitator: 'Ada Facilitator', understanding: '', participation: '', interest: 'Bottom half', comments: '' });
	assert.equal(feedbackOf(entry('gone', '2026-12-01'), people), null);
});

test('the first two facilitators take blocks 1 and 2, and a third is left out', () => {
	const { writes, skipped } = assign([EMPTY, EMPTY], [block('Ada Facilitator'), block('Ben Facilitator'), block('Cy Facilitator')]);
	assert.deepEqual(writes.map(w => [w.slot, w.block.facilitator]), [[0, 'Ada Facilitator'], [1, 'Ben Facilitator']]);
	assert.deepEqual(skipped, ['Cy Facilitator']);
});

test('a facilitator keeps their block when they edit, whatever the order', () => {
	const { writes, skipped } = assign([EMPTY, block('ada facilitator ', 'old')], [block('Ada Facilitator', 'new'), block('Ben Facilitator')]);
	assert.deepEqual(writes.map(w => [w.slot, w.block.facilitator, w.block.comments]), [[1, 'Ada Facilitator', 'new'], [0, 'Ben Facilitator', '']]);
	assert.deepEqual(skipped, []);
});

test('nothing is written when the table already matches', () => {
	assert.deepEqual(assign([block('Ada Facilitator'), block('Ben Facilitator')], [block('Ben Facilitator'), block('Ada Facilitator')]), { writes: [], skipped: [] });
});

test('a block someone filled in by hand is never overwritten', () => {
	const typed = { ...EMPTY, comments: 'Typed in Airtable' };
	const named = block('Someone Else');
	assert.deepEqual(assign([named, typed], [block('Ada Facilitator')]), { writes: [], skipped: ['Ada Facilitator'] });
	const { writes } = assign([named, EMPTY], [block('Ada Facilitator')]);
	assert.deepEqual(writes.map(w => w.slot), [1]);
});

test('terms from FA26 on are current', () => {
	assert.ok(termRank('IAP27') < termRank('SP27') && termRank('SP27') < termRank('SU27') && termRank('SU27') < termRank('FA27'));
	assert.deepEqual(['SU26', 'FA26', 'IAP27', 'SP27', 'FA25', ''].map(current), [false, true, true, true, false, false]);
});

test('a fellow with two applications is one fellow, with each facilitator once (the later entry)', () => {
	const membership = [
		{ id: 'recA', personId: 'fellow', email: 'fay@gmail.com', airtable: { maiaId: 'MAIA-1' }, context: [entry('fac1', '2026-11-01', { interest: 50 }, 'early')] },
		{ id: 'recB', personId: 'fellow', email: 'fay@mit.edu', context: [entry('fac1', '2026-12-01', { interest: 10 }, 'late'), entry('fac2', '2026-11-15')] },
		{ id: 'recC', personId: 'other', email: 'x@mit.edu' }
	];
	const [fellow, ...rest] = fellows(membership, people);
	assert.equal(rest.length, 0);
	assert.deepEqual(fellow.applicationIds, ['recA', 'recB']);
	assert.equal(fellow.maiaId, 'MAIA-1');
	assert.deepEqual(fellow.emails, ['fay@gmail.com', 'fay@mit.edu']);
	assert.deepEqual(fellow.feedback.map(f => [f.facilitator, f.comments, f.interest]), [['Ben Facilitator', '', 'Bottom half'], ['Ada Facilitator', 'late', 'Top 10%']]);
});

test('a row is matched by its application, then MAIA ID, and by address only without a MAIA ID', () => {
	const row = (over) => ({ id: 'row', maiaId: '', email: '', term: 'FA26', source: '', blocks: [EMPTY, EMPTY], ...over });
	const withId = { applicationIds: ['recA'], maiaId: 'MAIA-1', emails: ['fay@mit.edu'], feedback: [] };
	assert.ok(isTheirs(row({ source: 'recA' }), withId));
	assert.ok(isTheirs(row({ maiaId: 'MAIA-1' }), withId));
	assert.ok(!isTheirs(row({ maiaId: 'MAIA-2', email: 'fay@mit.edu' }), withId));
	assert.ok(!isTheirs(row({ email: 'fay@mit.edu' }), withId));
	const without = { ...withId, maiaId: '' };
	assert.ok(isTheirs(row({ email: 'Fay@MIT.edu' }), without));
	assert.ok(!isTheirs(row({ email: '' }), { ...without, emails: [] }));
});
