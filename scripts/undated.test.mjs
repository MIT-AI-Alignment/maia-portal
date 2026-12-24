import assert from 'node:assert/strict';
import test from 'node:test';
import { UNDATED, undated, withUndated } from '../src/lib/portal/undated.ts';

const now = new Date('2026-12-23T17:00:00Z');
const ev = (id, start, title = id) => ({ id, title, start });
const ids = rows => rows.map(row => row.id);

test('events with no date sit where their days begin, in the order they are listed', () => {
	const events = [ev('jan', '2027-01-21'), ev('feb', '2027-02-07'), ev('mar', '2027-03-07')];
	const [soon, later] = [UNDATED.filter(item => item.from), UNDATED.filter(item => !item.from)].map(ids);
	assert.deepEqual(ids(withUndated(events, undated(events, now))), ['jan', ...soon, 'feb', 'mar', ...later]);
	assert.deepEqual(ids(withUndated([ev('jan', '2027-01-21')], undated([], now))), ['jan', ...UNDATED.map(item => item.id)]);
});

test('one goes once its event is on the schedule or its days have passed', () => {
	const left = schedule => undated(schedule, now).map(item => item.id);
	assert.deepEqual(left([ev('a', '2027-02-04T23:00:00Z', 'MAIA Kickoff Meeting')]), UNDATED.slice(1).map(item => item.id));
	assert.equal(left([ev('a', '2025-02-04T23:00:00Z', 'Kickoff meeting')]).length, UNDATED.length);
	assert.deepEqual(undated([], new Date('2027-02-20T17:00:00Z')).map(item => item.id), UNDATED.slice(1).map(item => item.id));
	assert.deepEqual(undated([], new Date('2027-06-02T17:00:00Z')), []);
});

test('another event with the words in its name does not hide one', () => {
	assert.ok(undated([ev('a', '2027-02-04T23:00:00Z', 'Fall Member Social')], now).some(item => item.id === 'social-2027'));
});
