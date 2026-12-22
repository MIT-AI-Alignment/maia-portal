import assert from 'node:assert/strict';
import test from 'node:test';
import { DM, byDay, byPerson, examples, kept, placeOf, plainWords, spent, tally, totals } from '../src/lib/portal/atlasUsage.ts';

test('A message costs what its calls to Claude cost together', () => {
	const sum = tally('claude-opus-5-6', [
		{ input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 10000, cache_read_input_tokens: 0, cache_creation: { ephemeral_1h_input_tokens: 10000, ephemeral_5m_input_tokens: 0 } },
		{ input_tokens: 2000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 10000 }
	]);
	assert.deepEqual({ ...sum, cost: sum.cost.toFixed(6) }, { calls: 2, input: 3000, written: 10000, read: 10000, output: 300, cost: '0.100000' });
	assert.equal(tally('claude-opus-5-6', [{ input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1e6, cache_creation: { ephemeral_5m_input_tokens: 1e6, ephemeral_1h_input_tokens: 0 } }]).cost, 5);
});

test('Words are kept only where every exec could read them', () => {
	const exec = { id: 'C1', name: 'exec-atlas', private: true };
	assert.equal(kept(' hi ', exec, { kind: 'exec' }, 'answered'), 'hi');
	assert.equal(kept('hi', { id: 'C2', name: 'general' }, { kind: 'public' }, 'answered'), 'hi');
	assert.equal(kept('hi', exec, { kind: 'exec' }, 'left'), undefined);
	assert.equal(kept('hi', { id: 'D1', dm: true }, { kind: 'own' }, 'answered'), undefined);
	assert.equal(kept('hi', { id: 'C3', name: 'team-secret', private: true }, { kind: 'project', ids: ['p'], open: false }, 'answered'), undefined);
	assert.equal(kept('hi', { id: 'C4' }, { kind: 'public' }, 'answered'), undefined);
	assert.equal(placeOf({ id: 'D1', dm: true }, { kind: 'own' }), DM);
	assert.equal(placeOf({ id: 'C3', name: 'team-secret', private: true }, { kind: 'public' }), 'Private channel');
	assert.equal(placeOf(exec, { kind: 'exec' }), '#exec-atlas');
});

test('Slack markup reads as it does in Slack', async () => {
	assert.equal(await plainWords('<@UA> ask <@UB> in <#C1|general> about <https://x.org|this> &amp; <https://y.org>', async user => (user === 'UA' ? 'Atlas' : 'Wen Zhao')), '@Atlas ask @Wen Zhao in #general about this & https://y.org');
});

test('Messages Atlas only read are in the total and not in the average', () => {
	const row = (cost, outcome, personId = 'a', at = '2026-12-22T17:00:00Z') => ({ id: String(cost), at, cost, outcome, personId });
	const rows = [row(0.02, 'answered'), row(0.04, 'failed', 'b'), row(0.03, 'left')];
	const { asked, left, cost } = totals(rows);
	assert.deepEqual([asked.prompts, asked.average.toFixed(3), left.prompts, cost.toFixed(2)], [2, '0.030', 1, '0.09']);
	assert.deepEqual(byPerson(rows).map(one => [one.personId, one.prompts]), [['b', 1], ['a', 1]]);
	// Late evening in Boston is still that day there.
	const days = byDay([row(0.05, 'answered', 'a', '2026-12-22T04:30:00Z')], 3, new Date('2026-12-22T17:00:00Z'));
	assert.deepEqual(days.map(one => [one.day, one.cost]), [['2026-12-20', 0], ['2026-12-21', 0.05], ['2026-12-22', 0]]);
	assert.equal(totals([]).asked.average, 0);
	assert.ok(examples().every(one => one.prompt === undefined || one.place !== DM));
});

test('Costs read in cents below a dollar', () => {
	assert.deepEqual([0, 0.0421, 0.154, 0.9996, 1.3].map(spent), ['$0.00', '4.2¢', '15¢', '$1.00', '$1.30']);
});
