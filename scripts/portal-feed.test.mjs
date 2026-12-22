// Home's feed (src/lib/portal/feed.ts): what is in it, in what order, and for whom.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { comingUp, homeFeed, splitTitle } from '../src/lib/portal/feed.ts';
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

test('the next events come first, soonest first, without deadlines', () => {
	const more = [{ id: 'd', title: 'Sooner', start: '2026-12-30T22:00:00Z' }, { id: 'e', title: 'Form deadline', start: '2026-12-29' }];
	assert.deepEqual(comingUp([...past, ...more], now).map(e => e.event.title), ['Sooner', 'Later']);
	assert.equal(comingUp([...past, ...more], now, 1).length, 1);
});

test('events and posts can be hearted and unhearted, only by people who can see them', () => {
	const member = by('member'), organizer = by('organizer');
	const event = 'event:abc@google.com/2026-11-23T23:00:00Z', post = `post:${d.posts[0].id}`;
	const once = ACTIONS.heart({ d, me: member }, event);
	assert.deepEqual(once.hearts[event], [member.id]);
	assert.deepEqual(ACTIONS.heart({ d: once, me: member }, event).hearts[event], []);
	assert.deepEqual(ACTIONS.heart({ d, me: organizer }, post).hearts[post], [organizer.id]);
	assert.equal(ACTIONS.heart({ d, me: member }, post), undefined, 'the forum is closed to members');
	assert.equal(ACTIONS.heart({ d, me: member }, 'event:organizers:abc@google.com/2026-11-23'), undefined);
	const hidden = { ...d, events: [{ ...d.events[0], id: 'secret', audience: 'exec' }] };
	assert.equal(ACTIONS.heart({ d: hidden, me: member }, 'event:secret'), undefined);
	for (const bad of ['post:nope', 'event:anything', 'x', null]) assert.equal(ACTIONS.heart({ d, me: organizer }, bad), undefined);
});
