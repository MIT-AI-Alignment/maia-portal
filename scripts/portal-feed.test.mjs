// Home's feed (src/lib/portal/feed.ts): what is in it, in what order, and for whom.
import assert from 'node:assert/strict';
import test from 'node:test';
import { homeFeed, splitTitle } from '../src/lib/portal/feed.ts';
import { seed } from '../src/lib/portal/seed.ts';

const d = seed();
const now = new Date('2026-12-22T12:00:00Z');
const by = role => d.people.find(p => p.role === role);
const past = [
	{ id: 'a', title: '[Speaker Event] Tony Wang', start: '2026-12-01T22:00:00Z', end: '2026-12-01T23:00:00Z' },
	{ id: 'b', title: 'AISF Application Deadline', start: '2026-09-23' },
	{ id: 'c', title: 'Later', start: '2027-01-05T22:00:00Z' }
];

test('updates, past events and posts are one list, newest first', () => {
	const feed = homeFeed(d, by('organizer'), past, true, now);
	assert.deepEqual([...new Set(feed.map(e => e.kind))].sort(), ['event', 'post', 'update']);
	assert.deepEqual(feed.map(e => e.at), feed.map(e => e.at).sort().reverse());
	assert.equal(new Set(feed.map(e => e.id)).size, feed.length);
	assert.deepEqual(feed.filter(e => e.kind === 'event').map(e => e.event.title), ['Tony Wang'], 'nothing still to come, and no deadlines');
});

test('posts are left out while the forum is closed to someone', () => {
	assert.ok(!homeFeed(d, by('member'), past, false, now).some(e => e.kind === 'post'));
});

test('a calendar title’s label is taken off it', () => {
	assert.deepEqual(splitTitle('[Speaker] Brad Carson Talk'), { label: 'Speaker event', title: 'Brad Carson Talk' });
	assert.deepEqual(splitTitle('Rock Climbing'), { label: 'Event', title: 'Rock Climbing' });
});
