// A project's twice-monthly update: when one is due, who writes it and what Atlas posts (src/lib/portal/pulse.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { hasPulse, latePulse, pulseDates, pulseEvents, pulseFeed, pulseNow } from '../src/lib/portal/pulse.ts';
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

test('due on the 7th and 21st, from 21 January 2027', () => {
	const due = day => { const { due, since, late, open } = pulseNow(project, at(day)); return [due, since, late, open]; };
	assert.deepEqual(due('2026-12-22'), ['2027-01-21', '2027-01-01', false, false]);
	assert.deepEqual(due('2027-01-13'), ['2027-01-21', '2027-01-01', false, false]);
	assert.deepEqual(due('2027-01-15'), ['2027-01-21', '2027-01-01', false, false]);
	assert.deepEqual(due('2027-01-16'), ['2027-01-21', '2027-01-01', false, true], 'asked for once its half is over');
	assert.deepEqual(due('2027-01-21'), ['2027-01-21', '2027-01-01', false, true], 'the day itself is on time');
	assert.deepEqual(due('2027-01-22'), ['2027-01-21', '2027-01-01', true, true]);
	assert.deepEqual(due('2027-02-26'), ['2027-02-21', '2027-02-01', true, true], 'only the latest one missed is asked for');
	// Midnight is Eastern: 11 pm on the 21st is still on time.
	assert.equal(pulseNow(project, new Date('2027-01-22T04:00:00Z')).late, false);
	assert.equal(pulseNow(project, new Date('2027-01-22T05:30:00Z')).late, true);
});

test('the dates are events, which name the projects someone leads', () => {
	assert.deepEqual(pulseDates(at('2026-12-22')).slice(0, 4), ['2027-01-21', '2027-02-07', '2027-02-21', '2027-03-07']);
	const events = pulseEvents(all.projects, lead, at('2026-12-22'));
	assert.deepEqual(events.map(e => e.start), pulseDates(at('2026-12-22')));
	assert.ok(events[0].description.includes(project.name));
	assert.ok(!pulseEvents(all.projects, outsider, at('2026-12-22'))[0].description.includes(project.name));
});

test('the feed is newest first and leaves out projects the reader cannot see', () => {
	const feed = pulseFeed(example.projects, outsider);
	assert.ok(feed.length > 1);
	assert.deepEqual(feed.map(f => f.item.at), feed.map(f => f.item.at).sort().reverse());
	assert.equal(pulseFeed(example.projects.map(p => ({ ...p, visibility: 'exec' })), outsider).length, 0);
});

test('a project less than a week old starts with the next date', () => {
	assert.equal(pulseNow({ ...project, createdAt: '2027-01-18T15:00:00Z' }, at('2027-01-22')).due, '2027-02-07');
	assert.equal(pulseNow({ ...project, createdAt: '2027-01-14T15:00:00Z' }, at('2027-01-22')).late, true);
});

test('leads, contributors and exec write it; nobody else, and only the one that is due', () => {
	for (const me of [lead, helper, exec]) assert.equal(of(save(all, me, '2027-01-20', '2027-01-21', ' Done. ', '')).pulse[0].text, 'Done.');
	assert.equal(save(all, outsider, '2027-01-20', '2027-01-21', 'Hi', ''), undefined);
	assert.equal(save(all, lead, '2027-01-20', '2027-02-07', 'Early', ''), undefined);
	assert.equal(save(all, lead, '2027-01-20', '2027-01-21', '  ', ''), undefined);
	const once = save(all, lead, '2027-01-22', '2027-01-21', 'Late but here', '');
	assert.equal(pulseNow(of(once), at('2027-01-22')).due, '2027-02-07');
	const twice = save(once, helper, '2027-01-23', '2027-02-07', 'Next', '');
	assert.deepEqual(of(twice).pulse.map(p => p.due), ['2027-02-07', '2027-01-21']);
	assert.equal(of(save(twice, helper, '2027-03-26', '2027-01-21', 'Fixed a typo', 'Late but here')).pulse[1].by, helper.id, 'a past one can be edited');
	assert.equal(typeof save(twice, helper, '2027-01-23', '2027-01-21', 'Mine', ''), 'string', 'what someone else saved is not written over');
});

test('members read it', () => {
	const d = save(all, lead, '2027-01-20', '2027-01-21', 'Booked the room', '');
	assert.equal(of(view(d, outsider)).pulse[0].text, 'Booked the room');
});

test('Atlas asks once a status is late, naming the leads who are active', () => {
	assert.equal(latePulse(project, at('2027-01-21')), undefined);
	const late = latePulse(project, at('2027-01-22'));
	assert.equal(late.key, `pulse:${project.id}:2027-01-21`);
	assert.ok(late.text.startsWith(`@[${lead.id}]`));
	assert.ok(latePulse({ ...project, leadIds: [lead.id, helper.id], contributorIds: [] }, at('2027-01-22')).text.startsWith(`@[${lead.id}] @[${helper.id}] The`), 'every active lead');
	assert.ok(!latePulse({ ...project, inactiveIds: project.leadIds }, at('2027-01-22')).text.includes('@['), 'nobody who marked themselves inactive');
	assert.equal(latePulse({ ...project, status: 'closed' }, at('2027-01-22')), undefined);
	assert.equal(latePulse(of(save(all, lead, '2027-01-22', '2027-01-21', 'Here', '')), at('2027-01-22')), undefined);
});

test('programs, AISF facilitation and projects with nobody on them have none', () => {
	assert.equal(hasPulse({ ...project, tool: 'aisf' }), false);
	assert.equal(hasPulse({ ...project, tool: 'activity' }), false);
	assert.equal(hasPulse({ ...project, tool: 'applications' }), true);
	assert.equal(hasPulse({ ...project, leadIds: [], contributorIds: [] }), false, 'nobody on it to write one');
});

test('real people and the example accounts keep their own', () => {
	const d = { ...all, projects: all.projects.map(p => (p.id === project.id ? { ...p, pulse: [{ due: '2027-01-21', text: 'Example', by: 'example-lead', at: '2027-01-20T00:00:00Z' }] } : p)) };
	assert.deepEqual(of(world(d, false)).pulse, []);
	const after = save(world(d, false), lead, '2027-01-20', '2027-01-21', 'Real', '');
	assert.deepEqual(of(merge(d, after, false)).pulse.map(p => p.text).sort(), ['Example', 'Real']);
	assert.deepEqual(of(merge(d, world(d, false), false)), of(d), 'an untouched project is stored as it was');
});

test('everyone who sees a project can heart its status, fellows included, and an edit keeps the hearts', () => {
	const due = '2027-01-21';
	const fellow = all.people.find(p => p.role === 'fellow' && !project.leadIds.includes(p.id) && !project.contributorIds.includes(p.id));
	const heart = (d, me, id = project.id, when = due) => ACTIONS.heartPulse({ d, me, uid: ids('n'), now: () => at(due).toISOString() }, id, when);
	const hearts = d => of(d).pulse[0].hearts;
	const d = save(all, lead, '2027-01-20', due, 'Booked the room', '');
	let next = d;
	for (const me of [fellow, outsider, helper, exec]) next = heart(next, me);
	assert.deepEqual(hearts(next), [fellow.id, outsider.id, helper.id, exec.id]);
	assert.deepEqual(hearts(view(next, fellow)), hearts(next));
	assert.deepEqual(hearts(heart(next, outsider)), [fellow.id, helper.id, exec.id], 'pressing again takes it back');
	assert.deepEqual(hearts(save(next, helper, '2027-01-22', due, 'Booked the big room', 'Booked the room')), hearts(next));
	assert.equal(heart(d, fellow, project.id, '2027-02-07'), undefined, 'nothing written for that date');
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

test('an update is about the last half of the month that is over when it is due', async () => {
	const { halfFor, halfName, halfOf } = await import('../src/lib/portal/pulse.ts');
	assert.deepEqual(['2027-01-21', '2027-02-07', '2027-03-07', '2027-01-07'].map(halfFor), ['2027-01-01', '2027-01-16', '2027-02-16', '2026-12-16']);
	assert.deepEqual(['2026-11-15', '2026-11-16', '2026-11-30'].map(halfOf), ['2026-11-01', '2026-11-16', '2026-11-16']);
	const year = new Date().getFullYear(), leap = new Date(Date.UTC(year, 2, 0)).getUTCDate();
	assert.deepEqual([halfName(`${year}-11-01`), halfName(`${year}-11-16`), halfName(`${year}-02-16`)], ['Nov 1–15', 'Nov 16–30', `Feb 16–${leap}`]);
	assert.equal(halfName('2016-12-16'), 'Dec 16–31, 2016');
});

test('logged work can be hearted by whoever reads the logbook, and notes in it cannot', () => {
	const entry = { id: 'work-1', authorId: helper.id, date: '2026-11-20', hours: 1, text: 'Booked a room', at: '2026-11-20T17:00:00.000Z' };
	const note = { ...entry, id: 'note-1', hours: 0, text: 'joined as a contributor', status: 'joined' };
	const d = { ...all, projects: all.projects.map(p => (p.id === project.id ? { ...p, log: [note, entry] } : p)) };
	const fellow = all.people.find(p => p.role === 'fellow');
	const key = id => `log:${project.id}/${id}`;
	const heart = (me, on, from = d) => ACTIONS.heart({ d: from, me, uid: ids('n'), now: () => at('2027-01-21').toISOString() }, on);
	const once = heart(outsider, key('work-1'));
	assert.deepEqual(once.hearts[key('work-1')], [outsider.id]);
	assert.deepEqual(heart(outsider, key('work-1'), once).hearts[key('work-1')], []);
	assert.equal(heart(outsider, key('note-1')), undefined);
	assert.equal(heart(outsider, key('gone')), undefined);
	assert.equal(heart(fellow, key('work-1')), undefined, 'fellows are not sent the logbook');
	assert.equal(view(once, fellow).hearts[key('work-1')], undefined);
	assert.deepEqual(view(once, helper).hearts[key('work-1')], [outsider.id]);
});

test('a term’s recap is hearted like an update, and leaves the dates and the feed alone', async () => {
	const { pulseName } = await import('../src/lib/portal/pulse.ts');
	const recap = { due: '2026-12-22', term: 'Fall 2026', text: 'Ran eight weeks.', by: '', at: '2026-12-22T17:00:00Z' };
	const doc = 'https://docs.google.com/document/d/abcdefghijklmnop/edit';
	const d = { ...all, projects: all.projects.map(p => (p.id === project.id ? { ...p, pulse: [recap], facts: { ...p.facts, doc } } : p)) };
	const ctx = me => ({ d, me, uid: ids('n'), now: () => at('2027-01-20').toISOString() });
	const fellow = all.people.find(p => p.role === 'fellow');
	assert.equal(pulseName(recap), 'Fall 2026');
	assert.equal(pulseNow(of(d), at('2027-01-20')).due, '2027-01-21');
	assert.equal(pulseFeed(d.projects, outsider).length, 0);
	assert.deepEqual(of(ACTIONS.heartPulse(ctx(fellow), project.id, recap.due)).pulse[0].hearts, [fellow.id]);
	assert.equal(of(view(d, outsider)).facts.doc, doc);
	assert.equal(of(view(d, fellow)).facts, undefined, 'the doc goes with the Drive folder');
	assert.equal(of(ACTIONS.setProjectFacts(ctx(lead), project.id, { doc })).facts.doc, doc);
	assert.equal(typeof ACTIONS.setProjectFacts(ctx(lead), project.id, { doc: 'https://example.com/document/d/abcdefghijklmnop' }), 'string');
});

test('an update’s sentences and bullets are kept in its plain text and read back the same', async () => {
	const { bullets, updateParts, updateText } = await import('../src/lib/portal/updateText.ts');
	const parts = { words: 'We ran eight weeks.\n\nMost people stayed.', did: ['Wrote the guides', 'Cut two readings - both long'], next: ['Pick a new week 7'] };
	assert.deepEqual(updateParts(updateText(parts)), parts);
	assert.deepEqual(updateParts('Booked a room.'), { words: 'Booked a room.', did: [], next: [] });
	assert.deepEqual(updateParts("We met.\n\nWhat we did\n- One\n\nWhat's next\n* Two"), { words: 'We met.', did: ['One'], next: ['Two'] }, 'either apostrophe');
	assert.deepEqual(bullets('- one\n\n• two\n three '), ['one', 'two', 'three']);
	const text = updateText(parts);
	assert.equal(of(save(all, lead, '2027-01-20', '2027-01-21', text, '')).pulse[0].text, text, 'saving keeps the lines');
});
