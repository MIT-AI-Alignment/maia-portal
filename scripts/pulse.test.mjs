// A project's biweekly update: when one is due, who writes it and what Atlas posts (src/lib/portal/pulse.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { PULSE_DATES, hasPulse, latePulse, pulseEvents, pulseFeed, pulseNow } from '../src/lib/portal/pulse.ts';
import { merge, world } from '../src/lib/server/portal/worlds.ts';
import { view } from '../src/lib/server/portal/view.ts';

const at = day => new Date(`${day}T17:00:00Z`);
// The example data has updates of its own; these tests start from none.
const example = seed();
const all = { ...example, projects: example.projects.map(({ pulse, ...p }) => p) };
const project = all.projects.find(p => p.status === 'active' && !p.tool && p.leadIds.length && p.contributorIds.length);
const person = id => all.people.find(p => p.id === id);
const lead = person(project.leadIds[0]), helper = person(project.contributorIds[0]);
const outsider = all.people.find(p => p.role === 'member' && !project.leadIds.includes(p.id) && !project.contributorIds.includes(p.id));
const exec = all.people.find(p => p.role === 'exec');
const save = (d, me, day, ...args) => ACTIONS.savePulse({ d, me, uid: ids('n'), now: () => at(day).toISOString() }, project.id, ...args);
const of = d => d.projects.find(p => p.id === project.id);

test('due every second Sunday, from the end of the second week of the semester', () => {
	assert.deepEqual(PULSE_DATES, ['2027-02-14', '2027-02-28', '2027-03-14', '2027-03-28', '2027-04-11', '2027-04-25', '2027-05-09']);
	for (const date of PULSE_DATES) assert.equal(at(date).getUTCDay(), 0);
	const due = day => { const { due, since, late, open } = pulseNow(project, at(day)); return [due, since, late, open]; };
	assert.deepEqual(due('2026-12-22'), ['2027-02-14', '2027-01-31', false, false]);
	assert.deepEqual(due('2027-02-06'), ['2027-02-14', '2027-01-31', false, false]);
	assert.deepEqual(due('2027-02-07'), ['2027-02-14', '2027-01-31', false, true]);
	assert.deepEqual(due('2027-02-14'), ['2027-02-14', '2027-01-31', false, true], 'the day itself is on time');
	assert.deepEqual(due('2027-02-15'), ['2027-02-14', '2027-01-31', true, true]);
	assert.deepEqual(due('2027-03-20'), ['2027-03-14', '2027-02-28', true, true], 'only the latest one missed is asked for');
	// Midnight is Eastern: 11 pm on the day is still on time.
	assert.equal(pulseNow(project, new Date('2027-02-15T04:00:00Z')).late, false);
	assert.equal(pulseNow(project, new Date('2027-02-15T05:30:00Z')).late, true);
});

test('nothing is due once the semester\u2019s last one is written', () => {
	const done = of(save(all, lead, '2027-05-10', '2027-05-09', 'Wrapped up', ''));
	assert.deepEqual(pulseNow(done, at('2027-06-01')), { due: '', since: '', late: false, open: false });
	assert.equal(latePulse(done, at('2027-06-01')), undefined);
	assert.equal(save({ ...all, projects: [done] }, lead, '2027-06-01', '', 'Extra', ''), undefined);
});

test('the dates are events, which name the projects someone leads', () => {
	const events = pulseEvents(all.projects, lead);
	assert.deepEqual(events.map(e => e.start), PULSE_DATES);
	assert.ok(events[0].description.includes(project.name));
	assert.ok(!pulseEvents(all.projects, outsider)[0].description.includes(project.name));
});

test('the feed is newest first and leaves out projects the reader cannot see', () => {
	const feed = pulseFeed(example.projects, outsider);
	assert.ok(feed.length > 1);
	assert.deepEqual(feed.map(f => f.item.at), feed.map(f => f.item.at).sort().reverse());
	assert.equal(pulseFeed(example.projects.map(p => ({ ...p, visibility: 'exec' })), outsider).length, 0);
});

test('a project less than a week old starts with the next date', () => {
	assert.equal(pulseNow({ ...project, createdAt: '2027-02-10T15:00:00Z' }, at('2027-02-15')).due, '2027-02-28');
	assert.equal(pulseNow({ ...project, createdAt: '2027-02-07T15:00:00Z' }, at('2027-02-15')).late, true);
});

test('leads, contributors and exec write it; nobody else, and only the one that is due', () => {
	for (const me of [lead, helper, exec]) assert.equal(of(save(all, me, '2027-02-13', '2027-02-14', ' Done. ', '')).pulse[0].text, 'Done.');
	assert.equal(save(all, outsider, '2027-02-13', '2027-02-14', 'Hi', ''), undefined);
	assert.equal(save(all, lead, '2027-02-13', '2027-02-28', 'Early', ''), undefined);
	assert.equal(save(all, lead, '2027-02-13', '2027-02-14', '  ', ''), undefined);
	const once = save(all, lead, '2027-02-15', '2027-02-14', 'Late but here', '');
	assert.equal(pulseNow(of(once), at('2027-02-15')).due, '2027-02-28');
	const twice = save(once, helper, '2027-02-16', '2027-02-28', 'Next', '');
	assert.deepEqual(of(twice).pulse.map(p => p.due), ['2027-02-28', '2027-02-14']);
	assert.equal(of(save(twice, helper, '2027-03-20', '2027-02-14', 'Fixed a typo', 'Late but here')).pulse[1].by, helper.id, 'a past one can be edited');
	assert.equal(typeof save(twice, helper, '2027-02-16', '2027-02-14', 'Mine', ''), 'string', 'what someone else saved is not written over');
});

test('members read it', () => {
	const d = save(all, lead, '2027-02-13', '2027-02-14', 'Booked the room', '');
	assert.equal(of(view(d, outsider)).pulse[0].text, 'Booked the room');
});

test('Atlas asks once a status is late, naming the leads who are active', () => {
	assert.equal(latePulse(project, at('2027-02-14')), undefined);
	const late = latePulse(project, at('2027-02-15'));
	assert.equal(late.key, `pulse:${project.id}:2027-02-14`);
	assert.ok(late.text.startsWith(`@[${lead.id}]`));
	assert.ok(latePulse({ ...project, leadIds: [lead.id, helper.id], contributorIds: [] }, at('2027-02-15')).text.startsWith(`@[${lead.id}] @[${helper.id}] The`), 'every active lead');
	assert.ok(!latePulse({ ...project, inactiveIds: project.leadIds }, at('2027-02-15')).text.includes('@['), 'nobody who marked themselves inactive');
	assert.equal(latePulse({ ...project, status: 'closed' }, at('2027-02-15')), undefined);
	assert.equal(latePulse(of(save(all, lead, '2027-02-15', '2027-02-14', 'Here', '')), at('2027-02-15')), undefined);
});

test('programs, AISF facilitation and projects with nobody on them have none', () => {
	assert.equal(hasPulse({ ...project, tool: 'aisf' }), false);
	assert.equal(hasPulse({ ...project, tool: 'activity' }), false);
	assert.equal(hasPulse({ ...project, tool: 'applications' }), true);
	assert.equal(hasPulse({ ...project, leadIds: [], contributorIds: [] }), false, 'nobody on it to write one');
});

test('real people and the example accounts keep their own', () => {
	const d = { ...all, projects: all.projects.map(p => (p.id === project.id ? { ...p, pulse: [{ due: '2027-02-14', text: 'Example', by: 'example-lead', at: '2027-02-13T00:00:00Z' }] } : p)) };
	assert.deepEqual(of(world(d, false)).pulse, []);
	const after = save(world(d, false), lead, '2027-02-13', '2027-02-14', 'Real', '');
	assert.deepEqual(of(merge(d, after, false)).pulse.map(p => p.text).sort(), ['Example', 'Real']);
	assert.deepEqual(of(merge(d, world(d, false), false)), of(d), 'an untouched project is stored as it was');
});

test('everyone who sees a project can heart its status, fellows included, and an edit keeps the hearts', () => {
	const due = '2027-02-14';
	const fellow = all.people.find(p => p.role === 'fellow' && !project.leadIds.includes(p.id) && !project.contributorIds.includes(p.id));
	const heart = (d, me, id = project.id, when = due) => ACTIONS.heartPulse({ d, me, uid: ids('n'), now: () => at(due).toISOString() }, id, when);
	const hearts = d => of(d).pulse[0].hearts;
	const d = save(all, lead, '2027-02-13', due, 'Booked the room', '');
	let next = d;
	for (const me of [fellow, outsider, helper, exec]) next = heart(next, me);
	assert.deepEqual(hearts(next), [fellow.id, outsider.id, helper.id, exec.id]);
	assert.deepEqual(hearts(view(next, fellow)), hearts(next));
	assert.deepEqual(hearts(heart(next, outsider)), [fellow.id, helper.id, exec.id], 'pressing again takes it back');
	assert.deepEqual(hearts(save(next, helper, '2027-02-15', due, 'Booked the big room', 'Booked the room')), hearts(next));
	assert.equal(heart(d, fellow, project.id, '2027-02-28'), undefined, 'nothing written for that date');
	const shut = { ...d, projects: d.projects.map(p => (p.id === project.id ? { ...p, visibility: 'exec' } : p)) };
	assert.equal(heart(shut, fellow), undefined);
	assert.deepEqual(hearts(merge(d, heart(world(d, false), fellow), false)), [fellow.id]);
});

test('a fellow put on a project sees all of it', () => {
	const fellow = all.people.find(p => p.role === 'fellow');
	const d = { ...all, projects: all.projects.map(p => (p.id === project.id ? { ...p, contributorIds: [...p.contributorIds, fellow.id] } : p)) };
	assert.equal(of(view(d, fellow)).log.length, project.log.length);
	assert.equal(of(view(all, fellow)).log.length, 0);
});
