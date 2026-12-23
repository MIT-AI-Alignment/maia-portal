import assert from 'node:assert/strict';
import test from 'node:test';
import { correctedHistory, ownerOf, planForms, weekList } from '../src/lib/portal/attendanceSync.ts';
import { attendanceChecks } from '../src/lib/portal/checks.ts';

const people = [
	{ id: 'ana', name: 'Ana Example', email: 'ana@example.edu', cohortId: 'U01' }, { id: 'kim1', name: 'Kim Example', email: 'kim1@example.edu', cohortId: 'U01' },
	{ id: 'kim2', name: 'Kim Example', email: 'kim2@example.edu' }, { id: 'bo', name: 'Bo Example', email: 'bo@example.edu', cohortId: 'U02' }
];
const addresses = new Map([...people.map(p => [p.email, p.id]), ['ana@home.example', 'ana'], ['guest@example.org', null]]);
const cohorts = { recA: 'U01', recB: 'U02' };
const row = (id, email, name, week, cohort = 'recA', sent = '2026-10-10T00:00:00Z') => ({ id, fields: { 'Fellow email': email, 'Fellow name': name, Week: `Week ${week}`, Cohort: [cohort], 'Submitted at': sent, 'Session enjoyment': 6, Readings: 5, 'Discussion quality': 9 } });
const plan = (rows, held = []) => planForms(rows, held, addresses, people, cohorts);

test('a form goes by its address, and a shared name never decides', () => {
	const whose = (email, name, cohortId) => ownerOf({ email, name, cohortId }, addresses, people).id;
	assert.equal(whose('ANA@home.example ', 'Someone Else', 'U02'), 'ana');
	assert.equal(whose('kim2@example.edu', 'Kim Example', 'U01'), 'kim2');
	assert.equal(whose('typo@example.edu', 'Kim Example', 'U01'), undefined);
	assert.equal(whose('typo@example.edu', 'ana example', 'U01'), 'ana');
	assert.equal(whose('typo@example.edu', 'Ana Example', 'U02'), undefined);
	assert.equal(whose('guest@example.org', 'Ana Example', 'U01'), undefined);
});

test('a form filed under a namesake moves, and running again changes nothing', () => {
	const rows = [row('r1', 'kim2@example.edu', 'Kim Example', 3), row('r2', 'bo@example.edu', 'Bo', 1, 'recB')];
	const { put } = plan(rows);
	const wrong = put.map(form => (form.id === 'r1' ? { ...form, personId: 'kim1' } : form));
	assert.deepEqual(plan(rows, wrong).put.map(form => [form.id, form.personId]), [['r1', 'kim2']]);
	const again = plan(rows, put);
	assert.deepEqual([again.put, again.drop, again.unsettled], [[], [], []]);
	assert.deepEqual([put[0].facilitation, put[0].cohortId], [7, 'U01']);
});

test('the last form for a session counts, once', () => {
	const rows = [row('r1', 'ana@example.edu', 'Ana', 2), row('r2', 'ana@home.example', 'Ana', 2, 'recA', '2026-10-12T00:00:00Z')];
	const first = plan(rows.slice(0, 1)).put;
	const next = plan(rows, first);
	assert.deepEqual([next.put.map(f => f.id), next.drop.map(f => f.id)], [['r2'], ['r1']]);
	assert.deepEqual(plan([row('r9', 'ana@example.edu', 'Ana', 12)]).put, []);
});

test('a form nobody can be found for is listed, and one already held stays where it is', () => {
	const rows = [row('r1', 'typo@example.edu', 'Kim Example', 1)];
	assert.match(plan(rows).unsettled[0].detail, /Not counted for anyone/);
	const held = [{ ...plan([row('r1', 'kim1@example.edu', 'Kim Example', 1)]).put[0] }];
	const { put, drop, unsettled } = plan(rows, held);
	assert.deepEqual([put, drop], [[], []]);
	assert.match(unsettled[0].detail, /Counted for Kim Example/);
});

test("earlier terms take MAIA People's sessions, and lines it says nothing about stay", () => {
	const history = [{ what: 'AISF fellow', when: 'Summer 2026', cohort: 'Tue', sessions: 7, weeks: [1, 2, 3, 4] }, { what: 'AISF facilitator', when: 'Fall 2025' }];
	const fixed = correctedHistory(history, [{ term: 'SU26', weeks: [1, 2, 3, 4, 5, 6, 7], sessions: 7 }, { term: 'FA25', weeks: [1], sessions: 1 }]);
	assert.deepEqual(fixed, [{ ...history[0], weeks: [1, 2, 3, 4, 5, 6, 7] }, history[1]]);
	assert.equal(correctedHistory(fixed, [{ term: 'SU26', weeks: [1, 2, 3, 4, 5, 6, 7], sessions: 7 }]), null);
	assert.equal(correctedHistory(history, [{ term: 'SU26', weeks: [], sessions: undefined }]), null);
	assert.deepEqual(weekList('3, 1, 1, x'), [1, 3]);
});

test('Checks says when the daily run stopped', () => {
	const now = new Date('2026-12-23T12:00:00Z');
	const states = last => attendanceChecks(last, now).map(check => check.state);
	assert.deepEqual(states(null), ['unknown']);
	assert.deepEqual(states({ at: '2026-12-23T10:00:00Z', findings: [] }), ['ok']);
	assert.deepEqual(states({ at: '2026-12-01T10:00:00Z', findings: [] }), ['bad']);
	assert.deepEqual(states({ at: '2026-12-23T10:00:00Z', findings: [{ what: 'a', detail: 'b' }] }), ['bad']);
});
