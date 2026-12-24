// Hearts on thank-yous and on feedback: who can add one, who is told, and the button under Atlas's Slack messages
// (src/lib/portal/hearts.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { reminders } from '../src/lib/portal/atlas.ts';
import { feedbackMessage } from '../src/lib/portal/feedback.ts';
import { checkedKey, notices } from '../src/lib/portal/notices.ts';
import { EXAMPLE_HEART, hasHeart, heartButton, turnedOver, withHearts } from '../src/lib/portal/hearts.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { merge, world } from '../src/lib/server/portal/worlds.ts';
import { view } from '../src/lib/server/portal/view.ts';

const base = seed();
const project = base.projects.find(p => p.status === 'active' && !p.tool && p.leadIds.length);
const on = id => project.leadIds.includes(id) || project.contributorIds.includes(id);
const person = id => base.people.find(p => p.id === id);
const lead = person(project.leadIds[0]);
const fellow = base.people.find(p => p.role === 'fellow' && !on(p.id));
const member = base.people.find(p => p.role === 'member' && !on(p.id));
const exec = base.people.find(p => p.role === 'exec' && !on(p.id));
const all = { ...base, feedback: [
	{ id: 'signed', projectId: project.id, authorId: fellow.id, text: 'Signed', at: '2026-12-22' },
	{ id: 'nameless', projectId: project.id, text: 'Nameless', at: '2026-12-22' },
	{ id: 'talk', eventId: 'e-capstone', text: 'Great', at: '2026-12-22' }
] };
const heart = (d, me, key) => ACTIONS.heart({ d, me, uid: ids('n'), now: () => '2026-12-22T17:00:00Z' }, key);

test('only the person thanked can heart a thank-you, and only they and the sender are told', () => {
	const thanks = all.thanks.find(t => t.id === 't1'), key = 'thanks:t1';
	const to = person(thanks.toId), from = person(thanks.fromId);
	const d = heart(all, to, key);
	assert.deepEqual(d.hearts[key], [to.id]);
	assert.deepEqual(heart(d, to, key).hearts[key], [], 'pressing again takes it back');
	for (const other of [from, exec]) assert.equal(heart(all, other, key), undefined);
	for (const reader of [to, from]) assert.deepEqual(view(d, reader).hearts[key], [to.id]);
	for (const other of base.people.filter(p => ![to.id, from.id].includes(p.id))) assert.ok(!(key in view(d, other).hearts), other.id);
	assert.equal(view(d, to).thanks.find(t => t.id === 't1').fromId, '', 'a nameless one stays nameless');
	assert.deepEqual(merge(all, heart(world(all, false), to, key), false).hearts[key], [to.id]);
});

test('the sender has a notice when their thank-you is hearted, until they have seen it, and no message', () => {
	const now = new Date('2026-12-22T18:00:00Z'), [from, to] = [lead, member];
	const sent = ['one', 'two'].map(id => ({ id, toId: to.id, fromId: from.id, text: `Thanks, ${id}`, named: true, at: '2026-12-21T12:00:00Z' }));
	const told = (d, who) => notices(view(d, d.people.find(p => p.id === who.id)), d.people.find(p => p.id === who.id), now).filter(n => n.kind === 'hearted');
	let d = { ...all, thanks: sent };
	assert.deepEqual(told(d, from), []);
	for (const { id } of sent) d = heart(d, to, `thanks:${id}`);
	assert.deepEqual(told(d, from).map(n => [n.text, n.note]), sent.map(t => [`${to.name} hearted your appreciation`, t.text]));
	assert.equal(new Set(told(d, from).map(checkedKey)).size, 2);
	for (const other of [to, exec]) assert.deepEqual(told(d, other), []);
	assert.ok(!reminders(d, now).some(r => r.kind === 'hearted'));
	assert.deepEqual(told(heart(d, to, 'thanks:one'), from).map(n => n.dismiss), ['hearted:two'], 'taken back, so nothing to tell');
	assert.deepEqual(told(ACTIONS.dismissNotice({ d, me: from }, 'hearted:one'), from).map(n => n.dismiss), ['hearted:two']);
	assert.deepEqual(told({ ...d, thanks: sent.map(t => ({ ...t, at: '2026-09-01T12:00:00Z' })) }, from), [], 'not for old ones');
});

test('the team and exec can heart a project’s feedback, not its writer or anyone who cannot read it', () => {
	let d = all;
	for (const me of [lead, exec]) d = heart(d, me, 'feedback:signed');
	assert.deepEqual(d.hearts['feedback:signed'], [lead.id, exec.id]);
	assert.deepEqual(heart(all, lead, 'feedback:nameless').hearts['feedback:nameless'], [lead.id]);
	for (const [me, key] of [[fellow, 'feedback:signed'], [member, 'feedback:signed'], [fellow, 'feedback:nameless'], [lead, 'feedback:gone']]) assert.equal(typeof heart(all, me, key), 'string');
	assert.deepEqual(view(d, fellow).hearts['feedback:signed'], [lead.id, exec.id], 'the writer sees them');
	assert.ok(!('feedback:signed' in view(d, member).hearts));
	assert.deepEqual(heart(all, member, 'feedback:talk').hearts['feedback:talk'], [member.id], 'a comment, by anyone who sees the event');
	assert.ok(!('feedback:signed' in ACTIONS.removeFeedback({ d, me: exec }, 'signed').hearts), 'deleted with it');
});

test('before the database can hold hearts, a person is still sent everything else', () => {
	const { hearts: _none, ...without } = all;
	assert.equal(view(without, lead).hearts, undefined);
	assert.equal(ACTIONS.removeFeedback({ d: without, me: exec }, 'signed').hearts, undefined);
});

test('the button in Slack counts hearts and leaves the rest of the message alone', () => {
	const key = 'feedback:signed';
	const { blocks } = feedbackMessage(all.feedback[0], project, fellow.name, 'https://p', true);
	assert.ok(hasHeart(blocks, key) && !hasHeart(blocks, 'feedback:other'));
	assert.ok(!hasHeart(feedbackMessage(all.feedback[0], project, fellow.name, 'https://p').blocks, key), 'not where Slack cannot reach the portal');
	const words = n => withHearts(blocks, key, n)[2].elements[0].text.text;
	assert.deepEqual([words(0), words(1), words(3)], ['💜 Heart', '💜 1', '💜 3']);
	assert.deepEqual(withHearts(withHearts(blocks, key, 3), key, 0), blocks);
	assert.deepEqual(withHearts(blocks, 'feedback:other', 3), blocks);
});

test('Atlas’s message about a thank-you says what its heart is for', () => {
	const due = reminders(all, new Date('2026-12-22T17:00:00Z')).filter(r => r.kind === 'thanks');
	assert.ok(due.length);
	for (const reminder of due) assert.equal(reminder.heart, reminder.key);
	// They go to everyone while reminders are off, so nothing else may be marked the same.
	assert.ok(due.every(r => r.personal) && reminders(all, new Date('2026-12-22T17:00:00Z')).every(r => !r.personal || r.kind === 'thanks'));
	const early = heart(all, person(all.thanks[0].toId), `thanks:${all.thanks[0].id}`);
	assert.equal(reminders(early, new Date('2026-12-22T17:00:00Z')).find(r => r.key === `thanks:${all.thanks[0].id}`).hearts, 1);
});

test('a press on an example of the message only turns its button over', () => {
	const link = { type: 'button', action_id: 'open:0:0', text: { type: 'plain_text', text: 'See your appreciation' } };
	const blocks = [{ type: 'section', text: { type: 'mrkdwn', text: 'Example' } }, { type: 'actions', elements: [heartButton(EXAMPLE_HEART), link] }];
	const hearted = turnedOver(blocks);
	assert.equal(hearted[1].elements[0].text.text, '💜 Hearted');
	assert.deepEqual(hearted[1].elements[1], link);
	assert.deepEqual(turnedOver(hearted), blocks);
});
