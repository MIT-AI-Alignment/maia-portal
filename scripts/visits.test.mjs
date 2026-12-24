import test from 'node:test';
import assert from 'node:assert/strict';
import { byDay, byPerson } from '../src/lib/portal/visits.ts';

const rows = [
	{ personId: 'a', day: '2026-12-22', visits: 3 },
	{ personId: 'b', day: '2026-12-22', visits: 1 },
	{ personId: 'a', day: '2026-12-24', visits: 2 },
	{ personId: 'b', day: '2026-11-30', visits: 5 }
];

test('Days run to today in Boston, with empty days kept and people counted once each', () => {
	// 3 am UTC on the 25th is still the 24th in Boston.
	assert.deepEqual(byDay(rows, 3, new Date('2026-12-25T03:00:00Z')), [
		{ day: '2026-12-22', visits: 4, people: 2 }, { day: '2026-12-23', visits: 0, people: 0 }, { day: '2026-12-24', visits: 2, people: 1 }
	]);
});

test('A person’s visits are summed over the period only', () => {
	assert.deepEqual([...byPerson(rows, '2026-12-22')], [['a', 5], ['b', 1]]);
});
