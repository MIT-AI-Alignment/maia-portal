// Project updates (src/lib/portal/updates.ts) and the areas they and feedback are sorted into: who posts, changes and reads them,
// and which Slack channel each goes to.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { feedbackChannel, feedbackMessage } from '../src/lib/portal/feedback.ts';
import { inSlack } from '../src/lib/portal/hearts.ts';
import { areasOf } from '../src/lib/portal/projects.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { newsFeed, newsKey } from '../src/lib/portal/updates.ts';
import { channelChanges, ORGANIZERS_UPDATES } from '../src/lib/portal/updatesChannel.ts';
import { view } from '../src/lib/server/portal/view.ts';

const base = seed();
const found = base.projects.find(p => p.status === 'active' && !p.tool && p.leadIds.length && p.contributorIds.length);
const person = id => base.people.find(p => p.id === id);
const lead = person(found.leadIds[0]), helper = person(found.contributorIds[0]);
const off = role => base.people.find(p => p.role === role && !found.leadIds.includes(p.id) && !found.contributorIds.includes(p.id));
const organizer = off('organizer'), member = off('member'), exec = off('exec');
const project = {
	...found, id: 'course', name: 'Course', visibility: 'organizers', updates: undefined, pulse: undefined,
	facts: { slack: 'team-logistics', slackId: 'C0LOGISTICS', drive: 'https://drive.google.com/drive/folders/rootfolder01', doc: 'https://docs.google.com/document/d/abcdefghijklmnop/edit', plan: 'https://docs.google.com/document/d/ponmlkjihgfedcba/edit' },
	parts: [
		{ id: 'facilitator', name: 'Facilitator', personIds: [lead.id], slack: { name: 'facilitators', id: 'C0FACILITATE' }, drive: 'https://drive.google.com/drive/folders/facilitators1' },
		{ id: 'curriculum', name: 'Curriculum', personIds: [helper.id] }
	]
};
const start = { ...base, feedback: [], projects: [project, ...base.projects.filter(p => p !== found)] };
let n = 0;
const act = (d, me, name, ...args) => ACTIONS[name]({ d, me, uid: ids(`n${n++}`), now: () => `2027-01-18T17:00:${String(n % 60).padStart(2, '0')}Z` }, ...args);
const of = d => d.projects.find(p => p.id === 'course');
const look = { origin: 'https://p', hearts: true };

test('the areas are logistics, then the roles with facilitators last', () => {
	assert.deepEqual(areasOf(project).map(area => area.name), ['Logistics', 'Curriculum', 'Facilitators']);
	assert.deepEqual(areasOf({ facts: project.facts }), []);
});

test('the people on a project and exec post on it, and it has to say which area', () => {
	assert.equal(typeof act(start, helper, 'postUpdate', 'course', 'Week 3 is done'), 'string');
	assert.equal(typeof act(start, helper, 'postUpdate', 'course', 'Week 3 is done', 'nothing'), 'string');
	for (const me of [lead, helper, exec]) assert.equal(of(act(start, me, 'postUpdate', 'course', ' Week 3 is done ', 'curriculum')).updates[0].text, 'Week 3 is done');
	for (const me of [organizer, member]) assert.equal(act(start, me, 'postUpdate', 'course', 'x', 'curriculum'), undefined);
	assert.equal(act(start, helper, 'postUpdate', 'course', '  ', 'curriculum'), undefined);
});

test('its writer, the leads and exec change or delete it, and its hearts go with it', () => {
	const posted = act(start, helper, 'postUpdate', 'course', 'One', 'curriculum'), item = of(posted).updates[0];
	for (const me of [organizer, member]) assert.equal(typeof (act(posted, me, 'editUpdate', 'course', item.id, 'Two') ?? ''), 'string');
	for (const me of [organizer, member]) assert.equal(typeof (act(posted, me, 'removeUpdate', 'course', item.id) ?? ''), 'string');
	for (const me of [helper, lead, exec]) {
		const edited = of(act(posted, me, 'editUpdate', 'course', item.id, 'Two')).updates[0];
		assert.deepEqual(edited, { ...item, text: 'Two' });
	}
	const key = newsKey(project, item), hearted = act(posted, organizer, 'heart', key);
	assert.deepEqual(hearted.hearts[key], [organizer.id]);
	assert.equal(typeof (act(posted, member, 'heart', key) ?? ''), 'string');
	assert.ok(inSlack(key));
	const gone = act(hearted, helper, 'removeUpdate', 'course', item.id);
	assert.deepEqual([of(gone).updates, gone.hearts[key]], [[], undefined]);
});

test('organizers read them, and members are sent none, nor their hearts, docs, channels or folders', () => {
	const posted = act(start, helper, 'postUpdate', 'course', 'Room code is on the door', 'curriculum');
	const hearted = act(posted, organizer, 'heart', newsKey(project, of(posted).updates[0]));
	assert.equal(newsFeed(view(hearted, organizer).projects, organizer).filter(line => line.project.id === 'course').length, 1);
	const sent = JSON.stringify(view(hearted, member));
	for (const secret of ['Room code', 'news:course', 'team-logistics', 'C0FACILITATE', 'drive/folders/rootfolder01', 'folders/facilitators1', 'abcdefghijklmnop', 'ponmlkjihgfedcba']) assert.ok(!sent.includes(secret), secret);
});

test('an update goes to its area’s channel, or the project’s own, and never to all organizers', () => {
	const channel = part => channelChanges(start, act(start, lead, 'postUpdate', 'course', 'Hello <!channel>', part)).map(change => [change.isNew, change.channel.id]);
	assert.deepEqual(channel('facilitator'), [[true, 'C0FACILITATE']]);
	assert.deepEqual(channel('main'), [[true, 'C0LOGISTICS']]);
	assert.deepEqual(channel('curriculum'), [[true, 'C0LOGISTICS']], 'curriculum has no channel here');
	assert.ok(!JSON.stringify([channel('main'), channel('facilitator')]).includes(ORGANIZERS_UPDATES));
	const posted = act(start, lead, 'postUpdate', 'course', 'Hello <!channel>', 'facilitator'), id = of(posted).updates[0].id;
	const { blocks } = channelChanges(start, posted)[0].draw(look);
	assert.ok(blocks[0].text.text.includes('*Course* facilitators update'));
	assert.equal(blocks[1].text.type, 'plain_text');
	const [edit] = channelChanges(posted, act(posted, lead, 'editUpdate', 'course', id, 'Bye'));
	const [gone] = channelChanges(posted, act(posted, lead, 'removeUpdate', 'course', id));
	assert.deepEqual([edit.isNew, gone.isNew, edit.on, gone.on], [false, false, `news:course/${id}`, `news:course/${id}`]);
	assert.match(gone.draw(look).text, /deleted$/);
	assert.deepEqual(channelChanges(posted, act(posted, organizer, 'heart', `news:course/${id}`)), []);
});

test('feedback says which area too, and goes to that channel', () => {
	assert.equal(typeof act(start, organizer, 'leaveFeedback', { projectId: 'course' }, 'More snacks', true), 'string');
	const [item] = act(start, organizer, 'leaveFeedback', { projectId: 'course', part: 'facilitator' }, 'More snacks', false).feedback;
	assert.equal(item.part, 'facilitator');
	assert.equal(item.authorId, undefined);
	assert.equal(feedbackChannel(project, item).id, 'C0FACILITATE');
	assert.ok(feedbackMessage(item, { name: 'Course', area: 'Facilitators' }, undefined, 'https://p').blocks[0].text.text.includes('*Course* facilitators'));
	assert.equal(act({ ...start, projects: [{ ...project, parts: undefined }] }, organizer, 'leaveFeedback', { projectId: 'course' }, 'Fine', true).feedback[0].part, undefined);
});

test('a lead sets the Planning Doc and a role’s folder, and only Google addresses are taken', () => {
	const set = drive => act(start, lead, 'setPartChannel', 'course', 'curriculum', { name: '', link: '', drive });
	assert.equal(of(set('https://drive.google.com/drive/folders/abcdefghijklmnop')).parts[1].drive, 'https://drive.google.com/drive/folders/abcdefghijklmnop');
	assert.equal(typeof set('https://example.com/folders/x'), 'string');
	const { plan, ...rest } = project.facts;
	assert.equal(of(act(start, lead, 'setProjectFacts', 'course', { ...rest, plan })).facts.plan, plan);
	assert.equal(typeof act(start, lead, 'setProjectFacts', 'course', { ...rest, plan: 'https://example.com/doc' }), 'string');
});
