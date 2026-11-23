import assert from 'node:assert/strict';
import test from 'node:test';
import { brier, leaderboard, median, runningMean, scored } from '../src/lib/portal/brier.ts';

const questions = [
	{ id: 'a', outcome: true, resolvedAt: '2026-10-02' },
	{ id: 'b', outcome: false, resolvedAt: '2026-10-01' },
	{ id: 'open' }
];
const forecasts = [
	{ questionId: 'a', personId: 'x', p: 0.9 },
	{ questionId: 'b', personId: 'x', p: 0.2 },
	{ questionId: 'open', personId: 'x', p: 0.7 },
	{ questionId: 'a', personId: 'y', p: 0.5 },
	{ questionId: 'b', personId: 'y', p: 0.5 }
];

test('Brier score is squared error against the outcome', () => {
	assert.equal(brier(1, true), 0);
	assert.equal(brier(0.5, true), 0.25);
	assert.equal(brier(0.5, false), 0.25);
	assert.equal(brier(1, false), 1);
});

test('only resolved questions are scored, oldest resolution first', () => {
	const items = scored('x', questions, forecasts);
	assert.deepEqual(items.map(item => item.question.id), ['b', 'a']);
	assert.ok(Math.abs(items[0].score - 0.04) < 1e-12);
	assert.ok(Math.abs(items[1].score - 0.01) < 1e-12);
	const running = runningMean(items);
	assert.ok(Math.abs(running[1].value - 0.025) < 1e-12);
});

test('leaderboard ranks lower scores first and applies the minimum', () => {
	assert.deepEqual(leaderboard(['y', 'x'], questions, forecasts, 2).map(row => row.personId), ['x', 'y']);
	assert.deepEqual(leaderboard(['y', 'x'], questions, forecasts, 3), []);
});

test('median handles even, odd and empty lists', () => {
	assert.equal(median([0.2, 0.8, 0.4]), 0.4);
	assert.equal(median([0.2, 0.4]), 0.30000000000000004);
	assert.equal(median([]), undefined);
});

import { currentWeek, termOver, weekRange } from '../src/lib/portal/model.ts';

test('fellowship weeks run Wednesday to Tuesday across the November clock change', () => {
	assert.equal(weekRange(1).start.toISOString().slice(0, 10), '2026-09-30');
	assert.equal(weekRange(6).start.toISOString().slice(0, 10), '2026-11-04');
	assert.equal(weekRange(8).end.toISOString().slice(0, 10), '2026-11-24');
	assert.equal(currentWeek(new Date('2026-11-04T04:30:00Z')), 5); // 11:30 pm Eastern on Nov 3
	assert.equal(currentWeek(new Date('2026-11-04T05:30:00Z')), 6);
	assert.equal(termOver(new Date('2026-11-24T23:00:00-05:00')), false);
	assert.equal(termOver(new Date('2026-11-25T01:00:00-05:00')), true);
});
