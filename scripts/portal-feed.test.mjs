// Home's feed (src/lib/portal/feed.ts): what is in it, in what order, and for whom.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { comingUp, homeFeed, mixed, splitTitle } from '../src/lib/portal/feed.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { newer, opening } from '../src/lib/server/portal/reply.ts';
import { merge, world } from '../src/lib/server/portal/worlds.ts';

const d = seed();
const now = new Date('2026-12-22T12:00:00Z');
const by = role => d.people.find(p => p.role === role);
const past = [
	{ id: 'a', title: '[Speaker Event] Tony Wang', start: '2026-12-01T22:00:00Z', end: '2026-12-01T23:00:00Z' },
	{ id: 'b', title: 'AISF Application Deadline', start: '2026-09-23' },
	{ id: 'c', title: 'Later', start: '2027-01-05T22:00:00Z' }
];

test('updates, past events, posts and forecasts are one list, newest first', () => {
	const feed = homeFeed(d, by('organizer'), past, true, now);
	assert.deepEqual([...new Set(feed.map(e => e.kind))].sort(), ['event', 'post', 'question', 'round', 'update']);
	assert.equal(feed.filter(e => e.kind === 'question' && e.question.round).length, 0, 'an open round is one card');
	assert.deepEqual(feed.map(e => e.at), feed.map(e => e.at).sort().reverse());
	assert.equal(new Set(feed.map(e => e.id)).size, feed.length);
	assert.deepEqual(feed.filter(e => e.kind === 'event').map(e => e.event.title), ['Tony Wang'], 'nothing still to come, and no deadlines');
});

test('posts are left out while the forum is closed to someone', () => {
	const feed = homeFeed(d, by('member'), past, false, now);
	assert.ok(!feed.some(e => e.kind === 'post'));
	assert.ok(!feed.some(e => e.kind === 'question' && !e.question.round), 'nor members’ own questions');
	assert.equal(feed.filter(e => e.kind === 'round').length, 1, 'the round everyone answers stays');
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

test('open and resolved forecasting questions are in the feed, closed ones waiting for an answer are not', () => {
	const organizer = by('organizer');
	const ask = (id, more) => ({ id, title: id, detail: '', topic: 'AI', closes: '2027-03-01T00:00:00Z', ...more });
	const questions = [ask('open', { at: '2026-12-20T00:00:00Z' }), ask('old', {}), ask('waiting', { closes: '2026-12-01T00:00:00Z' }), ask('done', { closes: '2026-11-01T00:00:00Z', outcome: true, resolvedAt: '2026-11-20' })];
	const db = { ...d, questions, forecasts: [{ questionId: 'old', personId: 'x', p: 0.5, at: '2026-10-02' }] };
	const shown = forum => homeFeed(db, organizer, [], forum, now).filter(e => e.kind === 'question').map(e => [e.question.id, e.at.slice(0, 10)]);
	assert.deepEqual(shown(true), [['open', '2026-12-20'], ['done', '2026-11-20'], ['old', '2026-10-02']]);
	assert.deepEqual(shown(false), []);
	assert.deepEqual(ACTIONS.heart({ d: db, me: organizer }, 'question:open').hearts['question:open'], [organizer.id]);
	assert.equal(ACTIONS.heart({ d: db, me: by('member') }, 'question:open'), undefined, 'the forum is closed to members');
});

test('before the database can hold hearts, there are none to add and everything else still saves', async () => {
	const { hearts: _none, ...without } = d;
	const member = by('member');
	assert.equal(ACTIONS.heart({ d: without, me: member, uid: () => 'x', now: () => now.toISOString() }, `event:${d.events[0].id}`), undefined);
	for (const examples of [true, false]) assert.equal(merge(without, world(without, examples), examples).hearts, undefined);
	assert.ok(!('hearts' in JSON.parse(await newer(without, member.id, {})).parts));
	assert.ok((await opening(without, member.id)).tags.people);
});

test('past events stay in date order with everything else between them, and fetching more moves nothing already shown', () => {
	const entry = (kind, at) => ({ id: `${kind}-${at}`, kind, at, ...(kind === 'event' ? { event: { id: at, title: at, start: at } } : {}) });
	const days = (kind, month, count) => Array.from({ length: count }, (_, i) => entry(kind, `2026-${String(month - Math.floor(i / 9)).padStart(2, '0')}-${String(28 - (i % 9) * 3).padStart(2, '0')}`));
	const other = [...days('question', 12, 6), ...days('update', 11, 4)];
	const first = days('event', 10, 6), older = days('event', 9, 12);
	const sort = list => [...list].sort((a, b) => b.at.localeCompare(a.at));
	const all = mixed(sort([...other, ...first, ...older]));
	assert.equal(all.length, 28);
	const events = all.filter(e => e.kind === 'event').map(e => e.at);
	assert.deepEqual(events, [...events].sort().reverse());
	// Something else follows every event until there is nothing else left.
	const lastOther = all.findLastIndex(e => e.kind !== 'event');
	assert.ok(all.slice(0, lastOther).every((e, i) => e.kind !== 'event' || all[i + 1].kind !== 'event'));
	assert.ok(all.slice(0, lastOther - 1).every((e, i) => e.kind === 'event' || all[i + 1].kind === 'event' || all[i + 2].kind === 'event'));
	const some = mixed(sort([...other, ...first]), true);
	assert.ok(some.length > 5);
	assert.deepEqual(some.map(e => e.id), all.slice(0, some.length).map(e => e.id));
	assert.deepEqual(mixed([], true), []);
	assert.equal(mixed(sort(first)).length, 6, 'a kind by itself still all shows');
});
