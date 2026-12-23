import assert from 'node:assert/strict';
import test from 'node:test';
import { besidePublic, firstOfEach } from '../src/lib/portal/series.ts';
import { coming } from '../src/lib/portal/home.ts';

const now = new Date('2027-01-04T12:00:00Z');
const ev = (id, start, extra = {}) => ({ id, title: id, start, end: new Date(Date.parse(start) + 36e5).toISOString(), audience: 'organizers', source: 'calendar', ...extra });
const weekly = [ev('organizers:cowork/1', '2027-01-04T21:00:00.000Z'), ev('organizers:cowork/2', '2027-01-11T21:00:00.000Z'), ev('organizers:cowork/3', '2027-01-18T21:00:00.000Z')];

test('something weekly is listed once, at its next date, and leaves room for the rest', () => {
	const talk = ev('talk/1', '2027-01-20T23:00:00.000Z', { audience: 'everyone' });
	const rows = coming([...weekly, talk], [], now, 2).map(stop => stop.event);
	assert.deepEqual(rows.map(e => [e.id, !!e.weekly]), [['organizers:cowork/1', true], ['talk/1', false]]);
});

test('weekly holds when the clocks change, and not when next week is skipped', () => {
	const spring = [ev('a/1', '2027-03-08T21:00:00.000Z'), ev('a/2', '2027-03-15T20:00:00.000Z')];
	assert.equal(firstOfEach(spring)[0].weekly, true);
	assert.equal(!!firstOfEach([weekly[0], weekly[2]])[0].weekly, false);
});

test('portal events are never taken for a series', () => {
	const own = ['m/1', 'm/2'].map((id, i) => ev(id, weekly[i].start, { source: 'portal' }));
	assert.equal(firstOfEach(own).length, 2);
});

test('the organizers calendar adds what is ahead and is not on the public one already', () => {
	const past = ev('organizers:lunch/1', '2026-12-01T17:00:00.000Z');
	const copy = ev('organizers:talk/1', weekly[1].start);
	const open = [ev('talk/1', weekly[1].start, { audience: 'everyone' })];
	assert.deepEqual(besidePublic([past, ...weekly, copy], open, now).map(e => e.id), weekly.map(e => e.id));
});
