import assert from 'node:assert/strict';
import test from 'node:test';
import { sharedCoworking, sharedPast, together } from '../src/lib/portal/together.ts';
import { pastLines } from '../src/lib/portal/applicantPast.ts';

const now = new Date('2026-12-23T12:00:00Z');
const person = (id, more = {}) => ({ id: `example-${id}`, name: `${id[0].toUpperCase()}${id.slice(1)} Example`, role: 'fellow', ...more });
const form = (id, week, cohortId) => ({ id: `${id}${week}`, personId: `example-${id}`, week, cohortId });
const base = (more = {}) => ({
	people: [person('ana', { cohortId: 'A' }), person('ben', { cohortId: 'A' }), person('cho', { cohortId: 'B' }), person('dee'), person('eli')],
	cohorts: [
		{ id: 'A', day: 1, time: '19:00', room: '1', facilitatorIds: ['example-dee'], away: [{ week: 2, personId: 'example-dee' }], covers: [{ week: 2, personId: 'example-eli' }] },
		{ id: 'B', day: 2, time: '19:00', room: '1', facilitatorIds: ['example-eli'] }
	],
	// Ana came to weeks 1 to 3, Ben to 1 and 3, and Cho made up week 3 with cohort A.
	forms: [form('ana', 1, 'A'), form('ana', 2, 'A'), form('ana', 3, 'A'), form('ben', 1, 'A'), form('ben', 3, 'A'), form('cho', 1, 'B'), form('cho', 3, 'A')],
	register: [], events: [], checkins: {}, projects: [], ...more
});
const weeks = line => line.items.map(item => Number(item.text.match(/Week (\d+)/)[1]));
const of = (d, a, b, ...rest) => together(d, `example-${a}`, `example-${b}`, ...(rest.length ? rest : [[], [], now]));

test('two fellows share the sessions both came to, make-ups included', () => {
	const [line, ...rest] = of(base(), 'ana', 'ben');
	assert.equal(rest.length, 0);
	assert.deepEqual([line.when, line.what, line.note, weeks(line)], ['FA26', 'AISF cohort A', 'Both fellows', [3, 1]]);
	const [visit] = of(base(), 'cho', 'ana');
	assert.deepEqual([visit.what, weeks(visit)], ['AISF cohort A', [3]]);
});

test('a fellow and a facilitator share the sessions the facilitator ran, covers included and weeks away left out', () => {
	const [line] = of(base(), 'ana', 'dee');
	assert.deepEqual([line.note, weeks(line)], ['Dee facilitated', [3, 1]]);
	assert.equal(of(base(), 'dee', 'ana')[0].note, 'You facilitated');
	const [cover] = of(base(), 'eli', 'ana');
	assert.deepEqual([cover.what, cover.note, weeks(cover)], ['AISF cohort A', 'You facilitated', [2]]);
});

test('sessions still to come are not shared, and with no attendance a shared cohort has no sessions listed', () => {
	const early = of(base(), 'ana', 'dee', [], [], new Date('2026-10-01T12:00:00Z'));
	assert.deepEqual(early.map(line => [line.what, line.items]), [['AISF cohort A', []]]);
	assert.deepEqual(of(base(), 'cho', 'ben').map(weeks), [[3]]);
	assert.deepEqual(of(base({ forms: [] }), 'cho', 'ben'), []);
});

test('events count only when both were checked in, and projects both are on are there', () => {
	const event = (id, start, more = {}) => ({ id, title: `Talk ${id}`, start, source: 'portal', audience: 'everyone', ...more });
	const both = ['example-dee', 'example-cho'];
	const d = base({
		forms: [],
		events: [event('e1', '2026-11-05T22:00:00Z'), event('e2', '2026-11-06T22:00:00Z'), event('m1', '2026-11-07T22:00:00Z', { kind: 'meeting' }), event('later', '2027-02-01T22:00:00Z'), event('p1', '2026-11-08T22:00:00Z', { projectId: 'p', invite: true }), event('r1', '2026-11-09T22:00:00Z', { projectId: 'r' })],
		checkins: { e1: both, e2: ['example-dee'], 'absent:e2': both, m1: both, later: both, cal: both, p1: both, r1: both },
		projects: [
			{ id: 'p', name: 'Website', log: [], inactiveIds: [], status: 'active', leadIds: ['example-cho'], contributorIds: ['example-dee'] },
			{ id: 'r', name: 'Reading group', log: [], inactiveIds: [], tool: 'activity', status: 'active', leadIds: ['example-cho'], contributorIds: ['example-dee'] },
			{ id: 'f', name: 'AISF facilitation', log: [], inactiveIds: [], tool: 'aisf', status: 'active', leadIds: both, contributorIds: [] },
			{ id: 'q', name: 'Proposal', log: [], inactiveIds: [], status: 'proposed', leadIds: both, contributorIds: [] }
		]
	});
	const found = of(d, 'dee', 'cho', [event('cal', '2026-09-20', { source: 'calendar' })], [], now);
	assert.deepEqual(found.map(line => [line.what, line.note, line.items.map(item => item.text)]), [
		['Reading group', 'Cho led', ['Talk r1']], ['Events', undefined, ['Talk p1', 'Talk e1', 'Talk cal']], ['Member meetings', undefined, ['Talk m1']], ['Website', 'Cho led', []]
	]);
});

test('an earlier term is shared by cohort, with whose weeks are on record', () => {
	const was = (what, when, cohort, weeks) => ({ what, when, cohort, ...(weeks ? { weeks } : {}) });
	const people = [
		person('ana', { history: [was('AISF fellow', 'Summer 2026', 'Dee — Tue 18:00–20:00', [1, 2, 4]), was('AISF fellow', 'Fall 2025', 'Dee', [1, 3])] }),
		person('ben', { history: [was('AISF fellow', 'Summer 2026', 'Dee — Tue 18:00–20:00', [2, 4, 5]), was('AISF fellow', 'Fall 2024', 'Dee', [1])] }),
		person('dee', { history: [was('AISF facilitator', 'Summer 2026', 'Tue 18:00–20:00'), was('AISF facilitator', 'Fall 2025', 'dee ')] })
	];
	const d = base({ people, cohorts: [], forms: [] });
	assert.deepEqual(of(d, 'ana', 'ben').map(line => [line.when, line.note, line.weeks]), [['SU26', 'Both fellows', 'Both came to weeks 2 and 4']]);
	assert.deepEqual(of(d, 'ana', 'dee').map(line => [line.when, line.what, line.note, line.weeks]), [
		['SU26', 'AISF cohort Tue 18:00–20:00', 'Dee facilitated', 'You came to weeks 1, 2 and 4'], ['FA25', 'AISF cohort Dee', 'Dee facilitated', 'You came to weeks 1 and 3']]);
	assert.equal(of(d, 'dee', 'ana')[1].weeks, 'Ana came to weeks 1 and 3');
});

test('past events and programs are shared only when both took part in the same one', () => {
	const line = (what, note, when = 'FA26') => ({ what, when, note });
	const mine = [line('Workshop 3', 'Attended'), line('Workshop 2', 'Attended'), line('Sunset Cruise', 'Attended'), line('AISF Hackathon', 'Attended'), line('AISF', 'Fellow, 6 sessions'), line('Membership', 'Member'),
		line('Organizer Coworking', 'Attended'), line('Organizer meeting', 'Attended'), line('1-1 (tabling follow-up)', 'Attended'), line('Hermes', 'Took part'), line('Retreat', 'Attended', 'SP25'), line('ARENA', 'Fellow', 'IAP25'), line('AIST Policy Fellowship', 'Attended 7 sessions')];
	const theirs = [...mine.filter(one => !['Workshop 3', 'Workshop 2', 'AISF', 'Retreat'].includes(one.what)), line('Workshop 3', 'Organizer'), line('Workshop 2', 'Accepted'), line('AISF', 'Facilitator'), line('Retreat', 'Attended', 'SP24')];
	assert.deepEqual(sharedPast(mine, theirs, { name: 'Ben Example' }).map(one => [one.when, one.what, one.note, one.items.map(item => item.text)]), [
		['FA26', 'Workshop 3', 'Ben ran', []], ['FA26', 'Events', undefined, ['Sunset Cruise', 'AISF Hackathon', 'Organizer meeting']],
		['IAP25', 'ARENA', 'Both fellows', []], ['FA26', 'AIST Policy Fellowship', 'Both took part', []]
	]);
});

test('someone who spoke at a workshop is not said to have run it', () => {
	const at = note => [{ what: 'Workshop 1', when: 'FA26', note }];
	const note = (mine, theirs) => sharedPast(at(mine), at(theirs), { name: 'Ben Example' })[0]?.note;
	assert.equal(note('Attended', 'Speaker'), 'Ben spoke');
	assert.equal(note('Organizer', 'Speaker'), 'You ran, Ben spoke');
	assert.equal(note('Speaker', 'Speaker'), 'You both spoke');
	assert.equal(note('Confirmed', 'Organizer'), undefined);
	const [line] = pastLines([{ Kind: 'Facilitated', Program: 'Workshop: Fall 2026 Workshop 1 (Nov 6-8)', Term: 'FA26', Detail: 'Guest speaker' }], '');
	assert.equal(line.note, 'Speaker');
});

test('an event checked in here and listed in MAIA People is given once, with its date', () => {
	const both = ['example-dee', 'example-cho'];
	const d = base({ forms: [], events: [{ id: 'e', title: 'Sunset cruise', start: '2026-10-05T22:00:00Z', source: 'portal', audience: 'everyone' }], checkins: { e: both } });
	assert.deepEqual(of(d, 'dee', 'cho', [], [{ when: 'FA26', what: 'Events', items: [{ text: 'Sunset Cruise' }] }], now).map(line => line.items), [[{ text: 'Sunset cruise', at: '2026-10-05T22:00:00Z' }]]);
});

test('organizer coworking is shared only on the days both came', () => {
	assert.deepEqual(sharedCoworking(['2026-09-28', '2026-10-05', '2026-10-07', '2026-02-02'], ['2026-10-07', '2026-10-05', '2026-02-02', '2026-09-30']).map(line => [line.when, line.what, line.items.map(item => item.at)]), [
		['FA26', 'Organizer coworking', ['2026-10-05', '2026-10-07']], ['SP26', 'Organizer coworking', ['2026-02-02']]
	]);
	assert.deepEqual(sharedCoworking(['2026-09-28'], ['2026-09-30']), []);
});

test('nobody shares anything with themselves or with someone who is not there', () => {
	assert.deepEqual(of(base(), 'ana', 'ana'), []);
	assert.deepEqual(of(base(), 'ana', 'nobody'), []);
});

test('a project is shared in the terms both worked on it', () => {
	const log = (authorId, date) => ({ id: authorId + date, authorId, date, at: date, hours: 2, text: 'Work' });
	const d = base({ forms: [], projects: [{ id: 'p', name: 'Website', status: 'closed', createdAt: '2026-01-05', inactiveIds: [], leadIds: ['example-cho'], contributorIds: [], log: [log('example-cho', '2026-03-01'), log('example-dee', '2026-03-09'), log('example-dee', '2026-10-01')] }] });
	assert.deepEqual(of(d, 'dee', 'cho').map(line => [line.when, line.what, line.note]), [['SP26', 'Website', 'Cho led']]);
});
