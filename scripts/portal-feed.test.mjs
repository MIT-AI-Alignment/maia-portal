// Home's feed (src/lib/portal/feed.ts): what is in it, in what order, and for whom.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { homeFeed, mixed, splitTitle } from '../src/lib/portal/feed.ts';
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

test('updates, past events, posts, forecasts and appreciation are one list, newest first', () => {
	const feed = homeFeed(d, by('organizer'), past, true, now);
	assert.deepEqual([...new Set(feed.map(e => e.kind))].sort(), ['event', 'post', 'question', 'round', 'thanks', 'update']);
	assert.equal(feed.filter(e => e.kind === 'question' && e.question.round).length, 0, 'an open round is one card');
	assert.deepEqual(feed.map(e => e.at), feed.map(e => e.at).sort().reverse());
	assert.equal(new Set(feed.map(e => e.id)).size, feed.length);
	assert.deepEqual(feed.filter(e => e.kind === 'event').map(e => e.event.title), ['Tony Wang'], 'nothing still to come, and no deadlines');
});

test('events are from this calendar year, in Eastern time, and the rest stays', () => {
	const party = { id: 'eve', title: 'New year', start: '2027-01-01T03:00:00Z', end: '2027-01-01T04:00:00Z' };
	const old = { id: 'old', title: 'Last year', start: '2025-12-10' };
	const at = time => homeFeed(d, by('organizer'), [...past, party, old], true, new Date(time));
	const titles = feed => feed.filter(e => e.kind === 'event').map(e => e.event.title);
	assert.deepEqual(titles(at('2027-01-01T04:30:00Z')), ['New year', 'Tony Wang'], 'still December 31 in Boston');
	assert.deepEqual(titles(at('2027-01-01T05:30:00Z')), []);
	assert.ok(at('2027-01-01T05:30:00Z').some(e => e.kind === 'update'));
	assert.deepEqual(titles(at('2027-01-06T12:00:00Z')), ['Later']);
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

test('the feed is roughly newest first, each kind in date order, and fetching more moves nothing already shown', () => {
	const entry = (kind, at) => ({ id: `${kind}-${at}`, kind, at });
	const sort = list => [...list].sort((a, b) => b.at.localeCompare(a.at));
	const events = Array.from({ length: 24 }, (_, i) => entry('event', new Date(Date.UTC(2026, 10, 20) - i * 2 * 864e5).toISOString()));
	const others = [...[0, 1, 5, 40, 41].map(n => entry('question', new Date(Date.UTC(2026, 11, 1, 5) - n * 864e5).toISOString())), entry('update', '2026-11-29T00:00:00.000Z'), entry('post', '2026-11-12T00:00:00.000Z')];
	const all = mixed(sort([...others, ...events]));
	assert.equal(all.length, 31);
	for (const kind of ['event', 'question']) {
		const of = all.filter(e => e.kind === kind).map(e => e.at);
		assert.deepEqual(of, [...of].sort().reverse());
	}
	// Nothing comes before something more than a week newer than it.
	assert.ok(all.every((e, i) => all.slice(i + 1).every(later => Date.parse(later.at) - Date.parse(e.at) <= 7 * 864e5)));
	const run = all.findIndex(e => e.kind === 'post');
	assert.ok(run > 0 && all.indexOf(events[4]) > run, 'a post comes up between events from the same week');
	for (const known of [3, 6, 10, 15]) {
		const some = mixed(sort([...others, ...events.slice(0, known)]), true);
		assert.deepEqual(some.map(e => e.id), all.slice(0, some.length).map(e => e.id));
	}
	assert.deepEqual(mixed([], true), []);
	assert.equal(mixed(events).length, 24, 'a kind by itself still all shows');
});
