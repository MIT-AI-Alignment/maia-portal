// Feedback on projects and comments on events: who can leave and read them, that a nameless one holds nothing about its
// writer, and which Slack channel hears of it (src/lib/portal/feedback.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { lookUp, narrow } from '../src/lib/portal/askAtlas.ts';
import { feedbackMessage, heardBy, postedIn, teamFor } from '../src/lib/portal/feedback.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { merge, world } from '../src/lib/server/portal/worlds.ts';
import { view } from '../src/lib/server/portal/view.ts';

const base = seed();
// Every live project is open to members, as on the hosted portal.
const all = { ...base, feedback: [], projects: base.projects.map(p => ({ ...p, visibility: 'members' })) };
const project = all.projects.find(p => p.status === 'active' && !p.tool && p.leadIds.length);
const on = id => project.leadIds.includes(id) || project.contributorIds.includes(id);
const lead = all.people.find(p => p.id === project.leadIds[0]);
const fellow = all.people.find(p => p.role === 'fellow' && !on(p.id));
const member = all.people.find(p => p.role === 'member' && !on(p.id));
const exec = all.people.find(p => p.role === 'exec' && !on(p.id));
// Someone who can see the project without being on it, and another like them.
const visitor = all.people.find(p => p.role === 'organizer' && !on(p.id)), passer = { ...visitor, id: 'passer' };
const NOW = '2026-12-22T17:04:09.123Z';
let sends = 0;
const leave = (d, me, about, words, named) => ACTIONS.leaveFeedback({ d, me, uid: ids(`n${sends++}`), now: () => NOW }, about, words, named);
const reads = (d, me) => view(d, me).feedback.map(f => f.text);

test('without a name, nothing about the writer is kept', () => {
	for (const named of [false, undefined, 'yes']) {
		const after = leave(all, visitor, { projectId: project.id }, ' Slow replies. ', named);
		const [item] = after.feedback;
		assert.deepEqual(Object.keys(item).sort(), ['at', 'id', 'projectId', 'text']);
		assert.equal(item.at, '2026-12-22', 'the day and not the time');
		const { feedback: _a, ...rest } = after, { feedback: _b, ...before } = all;
		assert.deepEqual(rest, before, 'nothing else changed that could say who');
		for (const reader of [exec, lead, visitor]) assert.ok(!JSON.stringify(view(after, reader).feedback).includes(visitor.id));
		assert.ok(!JSON.stringify(feedbackMessage(item, project, undefined, 'https://p')).includes(visitor.name));
	}
	assert.equal(leave(all, visitor, { projectId: project.id }, 'Hi', true).feedback[0].authorId, visitor.id);
});

test('project feedback is read by the people on it, exec and whoever signed it', () => {
	const signed = leave(all, visitor, { projectId: project.id }, 'Signed', true);
	const both = leave(signed, visitor, { projectId: project.id }, 'Nameless', false);
	for (const reader of [lead, exec]) assert.deepEqual(reads(both, reader), ['Nameless', 'Signed']);
	assert.deepEqual(reads(both, visitor), ['Signed']);
	assert.deepEqual(reads(both, passer), []);
	assert.equal(leave(all, visitor, { projectId: 'nope' }, 'Hi', true), undefined);
	assert.equal(leave({ ...all, projects: all.projects.map(p => ({ ...p, visibility: 'exec' })) }, visitor, { projectId: project.id }, 'Hi', true), undefined);
	assert.equal(leave(all, visitor, { projectId: project.id }, '   ', true), undefined);
	for (const outside of [fellow, member]) assert.equal(leave(all, outside, { projectId: project.id }, 'Hi', true), undefined);
});

test('an event’s comments are read by whoever can see the event', () => {
	const open = leave(all, fellow, { event: { id: 'e-capstone' } }, 'Great', true);
	assert.deepEqual(reads(open, member), ['Great']);
	assert.equal(leave(all, fellow, { event: { id: 'e-dinner-dec' } }, 'Hi', true), undefined, 'a members’ event');
	assert.deepEqual(reads(leave(all, member, { event: { id: 'e-dinner-dec' } }, 'Hi', true), fellow), []);
	const planned = { id: 'organizers:x', title: 'Planning', start: NOW, audience: 'organizers', source: 'calendar' };
	assert.equal(leave(all, member, { event: planned }, 'Hi', true), undefined);
	const said = leave(all, exec, { event: planned }, 'Hi', false);
	assert.equal(said.feedback[0].eventTitle, 'Planning');
	assert.deepEqual([reads(said, member), reads(said, exec)], [[], ['Hi']]);
	assert.equal(typeof leave(all, member, { event: { id: 'gone' } }, 'Hi', true), 'string');
});

test('whoever signed it and exec can delete it', () => {
	const d = leave(leave(all, fellow, { event: { id: 'e-capstone' } }, 'Mine', true), fellow, { event: { id: 'e-capstone' } }, 'Nameless', false);
	const [nameless, mine] = d.feedback;
	const remove = (me, item) => ACTIONS.removeFeedback({ d, me, uid: ids('n'), now: () => NOW }, item.id)?.feedback.length;
	assert.deepEqual([remove(fellow, mine), remove(member, mine), remove(exec, mine)], [1, undefined, 1]);
	assert.deepEqual([remove(fellow, nameless), remove(exec, nameless)], [undefined, 1]);
});

test('example accounts and real people never read each other’s', () => {
	const me = { ...member, id: 'example-mia' };
	const d = { ...all, people: [...all.people, me] };
	const example = leave(world(d, true), me, { event: { id: 'public', title: 'Talk', audience: 'everyone' } }, 'Test', false);
	const both = leave(merge(d, example, true), fellow, { event: { id: 'e-capstone' } }, 'Real', false);
	assert.deepEqual([reads(both, me), reads(both, exec)], [['Test'], ['Real']]);
});

test('the channel is the team’s own, or that of the team running events of its kind', () => {
	const team = (id, name, slackId, more = {}) => ({ id, name, status: 'active', facts: slackId ? { slackId } : undefined, ...more });
	const teams = [team('bond', 'Team bonding', 'C1'), team('soc', 'Socials', 'C2'), team('talks', 'Speaker events', 'C3'), team('mm', 'MM facilitation', 'C4'), team('merch', 'Merch'), team('old', 'Orientation', 'C5', { status: 'closed' }), team('ori', 'Orientation', 'C6')];
	const goes = event => teamFor(teams, { source: 'calendar', start: NOW, audience: 'everyone', ...event })?.id;
	assert.equal(goes({ title: 'Work session', projectId: 'soc', source: 'portal' }), 'soc');
	assert.equal(goes({ title: 'Speaker lunch', projectId: 'merch', source: 'portal' }), undefined, 'its own project has no channel');
	assert.equal(goes({ title: 'Game night' }), 'soc');
	assert.equal(goes({ title: 'Team bonding dinner' }), 'bond');
	assert.equal(goes({ title: 'Talk: evals' }), 'talks');
	assert.equal(goes({ title: 'Anything', kind: 'meeting', projectId: 'all-members', source: 'portal' }), 'mm');
	assert.equal(goes({ title: 'Orientation' }), 'ori');
	assert.equal(goes({ title: 'Hackathon' }), undefined);
});

test('the box says Slack only where it will be posted, and a fellow or member is sent no channel', () => {
	const d = { ...all, projects: all.projects.map(p => (p.id === project.id ? { ...p, facts: { slack: 'team-x', slackId: 'C012345678' } } : { ...p, facts: undefined })) };
	for (const outside of [fellow, member]) assert.ok(!JSON.stringify(view(d, outside)).includes('C012345678'));
	const seen = view(d, visitor).projects;
	assert.equal(heardBy(seen, { projectId: project.id })?.facts.slack, 'team-x');
	const other = d.projects.find(p => p.id !== project.id && p.status === 'active' && !p.tool);
	assert.equal(heardBy(seen, { projectId: other.id }), undefined);
	const event = { id: 'e', title: 'Talk', start: NOW, audience: 'everyone', source: 'portal' };
	assert.equal(heardBy(seen, { event: { ...event, projectId: project.id } })?.id, project.id);
	assert.equal(heardBy(seen, { event: { ...event, projectId: 'gone' } }), undefined);
});

test('the Slack message says who and where, and its words cannot mention anyone', () => {
	const item = { id: 'f', projectId: 'soc', text: '<!channel> hi & *bye*', at: '2026-12-22' };
	const { text, blocks } = feedbackMessage(item, { name: 'Socials' }, 'Ann <Lee>', 'https://p');
	assert.equal(blocks[0].text.text, '*Ann &lt;Lee&gt;* left feedback on *Socials*');
	assert.deepEqual(blocks[1].text, { type: 'plain_text', text: item.text, emoji: true });
	assert.ok(!text.includes('<!channel>'));
	const event = feedbackMessage({ id: 'f', eventId: 'a:b', text: 'x', at: '2026-12-22' }, { name: 'Talk', start: '2026-12-04T22:00:00Z' }, undefined, 'https://p').blocks;
	assert.equal(event[0].text.text, 'Anonymous feedback on *Talk* (Dec 4)');
	assert.equal(event[2].elements[0].url, 'https://p/portal/events/?comments=a%3Ab');
});

test('Atlas says it only where the team reads it, and has no name for a nameless one', () => {
	const d = view(leave(leave(all, visitor, { projectId: project.id }, 'NAMELESS', false), fellow, { event: { id: 'e-capstone' } }, 'EVENT', false), exec);
	const ask = scope => lookUp(narrow(d, exec, scope), exec, scope, { what: 'projects', name: project.name }, 'https://p', new Date(NOW));
	const team = { kind: 'project', ids: [project.id], open: false };
	assert.match(ask({ kind: 'own' }), /2026-12-22, anonymous: NAMELESS/);
	assert.match(ask(team), /NAMELESS/);
	assert.doesNotMatch(ask({ ...team, open: true }), /NAMELESS/);
	assert.equal(narrow(d, exec, { kind: 'public' }).feedback.length, 0);
	assert.match(lookUp(d, exec, { kind: 'own' }, { what: 'past_events', name: 'capstone' }, 'https://p', new Date(NOW)), /anonymous: EVENT/);
});

test('feedback on a set of forecasts: anyone leaves it, exec read it, and it goes to #team-forum', () => {
	const on = { setId: 'welcome-2027' };
	const d = leave(leave(all, fellow, on, 'Mine', true), member, on, 'NAMELESS', false);
	assert.deepEqual(Object.keys(d.feedback[0]).sort(), ['at', 'id', 'setId', 'text']);
	assert.deepEqual([reads(d, exec), reads(d, fellow), reads(d, member), reads(d, visitor)], [['NAMELESS', 'Mine'], ['Mine'], [], []]);
	assert.equal(leave(all, fellow, { setId: 'nope' }, 'Hi', true), undefined);
	const { channel, about } = postedIn(d.projects, d.feedback[0]);
	assert.equal(channel.name, 'team-forum');
	const { blocks } = feedbackMessage(d.feedback[0], about, undefined, 'https://p');
	assert.equal(blocks[0].text.text, 'Anonymous feedback on *Welcome to 2027* forecasts');
	assert.equal(blocks[2].elements[0].url, 'https://p/portal/forum/?tab=forecasts&set=welcome-2027#feedback');
	const heart = me => ACTIONS.heart({ d, me, uid: ids('n'), now: () => NOW }, `feedback:${d.feedback[0].id}`);
	assert.equal(typeof heart(member), 'string');
	assert.equal(typeof heart(exec), 'object');
	const questions = [{ id: 'q-set', round: 'welcome-2027', title: 'Will it?', detail: '', topic: 'AI', closes: '2027-01-15', at: '2026-12-22' }];
	const ask = (person, scope) => lookUp(narrow(view({ ...d, questions }, person), person, scope), person, scope, { what: 'forum' }, 'https://p', new Date(NOW));
	assert.match(ask(exec, { kind: 'own' }), /anonymous: NAMELESS/);
	assert.doesNotMatch(ask(exec, { kind: 'public' }), /NAMELESS/);
});
