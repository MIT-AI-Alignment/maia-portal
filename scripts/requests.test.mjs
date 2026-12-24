import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMPLES, KINDS, MOVES, handlesRequests, inOrder, kindsFor, linesOf, movesFor, noteLine, readableNotes, stageOf, statusAfter, statusLabel } from '../src/lib/portal/requests.ts';

const move = (kind, id) => MOVES[kind].find(one => one.id === id);

test('Exec and the Operations title handle requests, and nobody else', () => {
	assert.equal(handlesRequests({ role: 'exec' }), true);
	assert.equal(handlesRequests({ role: 'organizer', titles: ['Operations'] }), true);
	for (const role of ['fellow', 'member', 'organizer']) assert.equal(handlesRequests({ role }), false);
	assert.equal(handlesRequests(undefined), false);
});

test('Portal support is for exec alone', () => {
	assert.deepEqual(kindsFor({ role: 'exec' }), Object.keys(KINDS));
	assert.deepEqual(kindsFor({ role: 'organizer', titles: ['Operations'] }), ['reimbursement', 'travel', 'compute']);
	for (const role of ['fellow', 'member', 'organizer']) assert.deepEqual(kindsFor({ role }), []);
	assert.deepEqual(kindsFor(undefined), []);
});

test('A support request waits until it is done, and can be reopened', () => {
	const at = status => movesFor({ kind: 'support', status }).map(one => one.id);
	assert.deepEqual(['New', 'In progress', '', 'Done'].map(status => stageOf({ kind: 'support', status })), ['help', 'help', 'help', 'done']);
	assert.deepEqual([at('New'), at('In progress'), at('Done')], [['done', 'start'], ['done'], ['reopen']]);
});

test('Each status in Airtable lands in one list', () => {
	const stages = (kind, statuses) => statuses.map(status => stageOf({ kind, status }));
	assert.deepEqual(stages('reimbursement', ['New', 'Processing', 'Approved', 'Paid', 'Rejected']), ['decide', 'decide', 'pay', 'done', 'done']);
	assert.deepEqual(stages('travel', ['New', 'In review', 'More information needed', 'Approved', 'Partially approved', 'Declined', 'Withdrawn']), ['decide', 'decide', 'decide', 'done', 'done', 'done', 'done']);
	assert.deepEqual(stages('compute', ['', 'Yes', 'No']), ['decide', 'done', 'done']);
});

test('Every decision can be taken back, and nothing decided can be decided again without that', () => {
	for (const kind of Object.keys(KINDS).filter(kind => kind !== 'support')) {
		for (const id of ['approve', 'decline']) {
			const after = { kind, amount: 100, status: move(kind, id).to };
			assert.ok(movesFor(after).some(one => one.id === 'reopen'));
			assert.ok(!movesFor(after).some(one => ['approve', 'decline'].includes(one.id)));
		}
		assert.equal(stageOf({ kind, status: move(kind, 'reopen').to }), 'decide');
	}
});

test('Approving part of a trip is recorded as partly approved', () => {
	assert.equal(statusAfter({ kind: 'travel', amount: 640 }, move('travel', 'approve'), 400), 'Partially approved');
	assert.equal(statusAfter({ kind: 'travel', amount: 640 }, move('travel', 'approve'), 640), 'Approved');
	assert.equal(statusAfter({ kind: 'reimbursement', amount: 640 }, move('reimbursement', 'approve'), null), 'Approved');
});

test('The soonest deadline comes first, then the oldest', () => {
	assert.deepEqual(inOrder(EXAMPLES, 'decide').map(one => one.id), ['example-2', 'example-6', 'example-1', 'example-3']);
	assert.equal(statusLabel('Yes'), 'Approved');
	assert.equal(noteLine('2026-12-22', 'Kofi Mensah', 'Approved', ' for January '), '2026-12-22, Kofi Mensah: Approved. for January');
});

test('An open request says its description once', () => {
	const long = 'a'.repeat(100);
	assert.deepEqual(linesOf({ what: 'Pizza', details: [{ label: 'Event', value: 'Retreat' }] }), [{ label: 'Event', value: 'Retreat' }]);
	assert.deepEqual(linesOf({ what: 'Retreat', details: [{ label: 'Event', value: 'Retreat' }] }), []);
	assert.deepEqual(linesOf({ what: long, details: [] }), [{ label: 'For', value: long }]);
	assert.deepEqual(linesOf({ what: long, details: [{ label: 'Use', value: `${long}\nmore` }] }).map(line => line.label), ['Use']);
});

test('The note left by the old base is not shown, and what people wrote is', () => {
	assert.equal(readableNotes('Copied from the Ops Hub on 2026-12-16 (rec0). Submitted 2026-09-26, type there: Exec.\n2026-12-22, Kofi Mensah: Approved'), '2026-12-22, Kofi Mensah: Approved');
	assert.equal(readableNotes('Copied from the Ops Hub on 2026-12-16 (rec0). Submitted 2026-09-26, type there: Exec.'), '');
});

test('the page opens with the last copy, and an older reading never undoes a decision', async t => {
	const { first, heldFor, keep, latest } = await import('../src/lib/portal/requestsCopy.ts');
	const [one, two] = [EXAMPLES[0], EXAMPLES.find(r => r.kind !== EXAMPLES[0].kind)];
	const asked = [];
	let answer = {};
	t.mock.method(globalThis, 'fetch', async url => (asked.push(url), { ok: true, json: async () => answer }));

	answer = { requests: [one, two], unread: [], old: true };
	const [a, b] = await Promise.all([first('sam'), first('sam')]);
	assert.equal(asked.length, 1, 'one read for two askers');
	assert.equal(a, b);
	assert.equal((await first('sam')).old, true);
	assert.equal(asked.length, 1, 'then from memory');
	assert.equal(heldFor('kim'), undefined, 'never shown to another account');

	const changed = { ...one, status: 'Approved' };
	const reading = latest('sam');
	keep('sam', changed);
	assert.equal((await reading).requests[0].status, 'Approved');

	answer = { requests: [changed], unread: [two.kind] };
	assert.deepEqual((await latest('sam')).requests, [changed, two], 'a table that could not be read keeps its rows');
});
