// What Atlas posts in #organizers-updates (src/lib/portal/updatesChannel.ts), and hearts that arrive as Slack reactions.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { heartEmoji, heartedBy, heartsFor, inSlack, updateKey, updateOf } from '../src/lib/portal/hearts.ts';
import { PULSE_FROM } from '../src/lib/portal/pulse.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { TEAM_FORUM, cancelledMessage, channelChanges, setChange } from '../src/lib/portal/updatesChannel.ts';
import { AUDIENCES } from '../src/lib/portal/model.ts';
import { ROUNDS } from '../src/lib/portal/rounds.ts';

// The example records are never posted, so these stand in for real ones.
const base = seed();
const found = base.projects.find(p => p.status === 'active' && !p.tool && p.leadIds.length);
const project = { ...found, id: 'comms', name: 'Comms & <Design>', visibility: 'organizers', createdAt: '2026-10-01T00:00:00Z', pulse: undefined };
const lead = base.people.find(p => p.id === project.leadIds[0]);
const d = { ...base, projects: [project, ...base.projects.filter(p => p !== found)] };
const act = (db, name, ...args) => ACTIONS[name]({ d: db, me: lead, uid: ids('n'), now: () => '2027-01-18T17:00:00Z' }, ...args);
const look = { origin: 'https://p', hearts: true };
const said = 'We ran two shoots.\n\nWhat we did\n- Posted <!channel> twice\n\nWhat’s next\n- Flyers';

test('a new update is posted once, an edit changes it, and a heart does neither', () => {
	const next = act(d, 'savePulse', project.id, PULSE_FROM, said);
	const [change, ...rest] = channelChanges(d, next);
	assert.equal(rest.length, 0);
	assert.deepEqual([change.on, change.isNew], [`update:comms/${PULSE_FROM}`, true]);
	const { text, blocks } = change.draw(look);
	assert.ok(text.includes(lead.name) && text.includes('Comms &amp; &lt;Design&gt;'));
	assert.ok(blocks.every(block => block.text?.type !== 'mrkdwn' || !block.text.text.includes('<')), 'nothing written can mention people or draw a link');
	assert.equal(blocks.filter(block => block.text?.type === 'plain_text').length, 3);
	assert.equal(heartedBy(blocks), change.on);
	assert.equal(heartedBy(change.draw({ ...look, hearts: false }).blocks), undefined);
	const edited = act(next, 'savePulse', project.id, PULSE_FROM, 'Shorter', said);
	assert.deepEqual(channelChanges(next, edited).map(one => one.isNew), [false]);
	assert.deepEqual(channelChanges(next, act(next, 'heartPulse', project.id, PULSE_FROM)), []);
});

test('what only exec or the project can see, example projects and recaps stay out', () => {
	const pulse = [{ due: PULSE_FROM, text: 'x', by: lead.id, at: '2027-01-18T17:00:00Z' }];
	const change = patch => channelChanges(d, { ...d, projects: d.projects.map(p => (p === project ? { ...p, pulse, ...patch } : p)) });
	assert.equal(change({}).length, 1);
	for (const visibility of ['exec', 'private']) assert.equal(change({ visibility }).length, 0);
	assert.equal(change({ id: 'example-one' }).length, 0);
	assert.equal(change({ pulse: [{ ...pulse[0], term: 'Fall 2026' }] }).length, 0);
});

test('a session is posted, changed and cancelled; other events are not', () => {
	const draft = { title: 'Session', projectId: project.id, start: '2027-01-20T23:00:00Z', end: '2027-01-21T00:30:00Z', location: 'Office', audience: 'members', invite: true };
	const added = act(d, 'saveEvent', draft);
	const event = added.events.at(-1);
	const [change] = channelChanges(d, added);
	assert.deepEqual([change.on, change.isNew], [`event:${event.id}`, true]);
	assert.match(JSON.stringify(change.draw(look)), /Wed, Jan 20, 6:00/);
	const moved = act(added, 'saveEvent', { ...draft, id: event.id, location: 'Stata' });
	assert.deepEqual(channelChanges(added, moved).map(one => one.isNew), [false]);
	assert.deepEqual(channelChanges(added, act(added, 'saveEvent', { ...draft, id: event.id })), [], 'saved with nothing changed');
	const [gone] = channelChanges(moved, act(moved, 'removeEvent', event.id));
	assert.equal(gone.isNew, false);
	assert.deepEqual(gone.draw(look), cancelledMessage(project, moved.events.at(-1)));
	for (const patch of [{ invite: false }, { audience: 'exec' }]) assert.deepEqual(channelChanges(d, act(d, 'saveEvent', { ...draft, ...patch })), []);
});

test('a reaction sets a heart one way, however often Slack says so', () => {
	const next = act(d, 'savePulse', project.id, PULSE_FROM, said);
	const hearts = db => db.projects.find(p => p.id === project.id).pulse[0].hearts;
	const on = act(next, 'heartPulse', project.id, PULSE_FROM, true);
	assert.deepEqual(hearts(on), [lead.id]);
	assert.equal(act(on, 'heartPulse', project.id, PULSE_FROM, true), undefined);
	assert.deepEqual(hearts(act(on, 'heartPulse', project.id, PULSE_FROM, false)), []);
	assert.equal(act(next, 'heartPulse', project.id, PULSE_FROM, false), undefined);
	const event = `event:${d.events.find(e => e.audience === 'members').id}`;
	const hearted = act({ ...d, hearts: {} }, 'heart', event, true);
	assert.deepEqual(hearted.hearts[event], [lead.id]);
	assert.equal(act(hearted, 'heart', event, true), undefined);
	assert.deepEqual(act(hearted, 'heart', event, false).hearts[event], []);
});

test('which reactions are hearts, and what one is for', () => {
	for (const name of ['heart', 'purple_heart', 'sparkling_heart', 'heart_on_fire']) assert.ok(heartEmoji(name), name);
	for (const name of ['broken_heart', 'heart_eyes', '+1', 'heartless']) assert.ok(!heartEmoji(name), name);
	assert.deepEqual(updateOf(updateKey('a/b', '2027-01-21')), { project: 'a/b', due: '2027-01-21' });
	assert.equal(updateOf('event:x'), undefined);
	const button = value => ({ type: 'actions', elements: [{ action_id: 'heart:0', value }] });
	assert.equal(heartedBy([button('thanks:a'), button('thanks:b')]), undefined, 'a message with two could mean either');
	assert.ok(inSlack('event:x'));
	assert.deepEqual(heartsFor({ 'event:x': ['a'], 'thanks:y': ['b'] }, [], []), { 'event:x': ['a'] }, 'only thank-yous and feedback are kept from others');
});

test('a new Forum post, poll and set of forecasts goes to #team-forum, and votes and comments do not', () => {
	const exec = base.people.find(p => p.role === 'exec');
	const run = (db, name, ...args) => ACTIONS[name]({ d: db, me: exec, uid: ids('n'), now: () => '2027-01-02T17:00:00Z' }, ...args);
	const only = (before, after) => { const list = channelChanges(before, after); assert.equal(list.length, 1); assert.equal(list[0].channel, TEAM_FORUM); return list[0]; };
	const posted = run(d, 'addPost', 'A <new> post', 'First paragraph.\n\nSecond.');
	const post = only(d, posted);
	assert.equal(post.isNew, true);
	const { blocks } = post.draw(look);
	assert.ok(blocks[0].text.text.includes(exec.name) && blocks[0].text.text.includes('&lt;new&gt;'));
	assert.equal(blocks[1].text.text, 'First paragraph.');
	const edited = run(posted, 'editPost', posted.posts[0].id, 'Another title', 'First paragraph.');
	assert.deepEqual([only(posted, edited).isNew, only(posted, edited).on], [false, post.on]);
	const polled = run(d, 'askPoll', { title: 'Which day suits people?', options: ['Mon', 'Tue'], audience: AUDIENCES[0].value });
	const poll = only(d, polled);
	assert.match(poll.draw(look).blocks[1].text.text, /• Mon\n• Tue/);
	assert.deepEqual(channelChanges(polled, run(polled, 'votePoll', polled.polls[0].id, 0)), []);
	assert.deepEqual([only(polled, run(polled, 'removePoll', polled.polls[0].id)).isNew], [false]);
	const set = setChange(ROUNDS[0], []);
	assert.equal(set.channel, TEAM_FORUM);
	assert.match(set.draw(look).blocks[0].text.text, /New set of forecasts\n\*Welcome to 2027\*/);
});
