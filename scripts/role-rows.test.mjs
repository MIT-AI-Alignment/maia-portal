import assert from 'node:assert/strict';
import test from 'node:test';
import { replacing, rolesHeld, termOver, termStart } from '../src/lib/portal/roleRows.ts';
import { applicantHistory } from '../src/lib/portal/applicantHistory.ts';
import { whichSessions } from '../src/lib/portal/applicantPast.ts';
import { fullLines } from '../src/lib/portal/fullHistory.ts';
import { forThem } from '../src/lib/portal/ownPast.ts';

const row = (id, fields, createdTime = '2026-12-24T02:00:00.000Z') => ({ id, createdTime, fields: { Person: ['recP'], ...fields } });

test('a role is read from the row that holds now, dated when it was first recorded', () => {
	const rows = [
		row('rec1', { Role: 'Member', Program: 'Membership', Term: 'FA26', 'Replaced By': ['rec2'] }),
		row('rec2', { Role: 'Organizer', Program: 'Organizing', Term: 'FA26', Started: '2026-10-01', Recorded: '2026-10-01T09:00:00.000Z' }),
		row('rec3', { Role: 'Fellow', Program: 'AISF', Term: 'IAP25', 'Sessions Attended': 2, 'Weeks Attended': '1, 3' }),
		row('rec4', { Kind: 'Accepted', Program: 'Membership', Term: 'SP27' })
	];
	assert.deepEqual(rolesHeld(rows).map(held => [held.Role, held.Program, held.Term, held['Term Start'], held.Started, held.createdTime]), [
		['Organizer', undefined, 'FA26', '2026-09-01', '2026-10-01', '2026-10-01T09:00:00.000Z'],
		['Fellow', 'AISF', 'IAP25', '2025-01-01', undefined, '2026-12-24T02:00:00.000Z']
	]);
	assert.equal(termStart(undefined), '');
});

test('a correction is a whole new row that names the old one, which it never changes', () => {
	const old = row('rec1', { Role: 'Fellow', Program: 'AISF', Term: 'FA26', Detail: 'Fellow, 5 sessions', 'Sessions Attended': 5, Recorded: '2026-12-03T00:00:00.000Z', 'Replaced By': [], 'Recorded By': ['recX'], Replaces: ['rec0'] });
	const before = structuredClone(old);
	assert.deepEqual(replacing(old, { Detail: 'Fellow, 6 sessions', 'Sessions Attended': 6 }, '2026-12-24T00:00:00.000Z'), {
		Person: ['recP'], Role: 'Fellow', Program: 'AISF', Term: 'FA26', Detail: 'Fellow, 6 sessions', 'Sessions Attended': 6, Recorded: '2026-12-24T00:00:00.000Z', Replaces: ['rec1']
	});
	assert.deepEqual(old, before);
});

test('a term is over the day after it ends', () => {
	assert.deepEqual([termOver('FA26', '2026-12-14'), termOver('FA26', '2026-12-15'), termOver('SP27', '2026-12-24'), termOver('', '2026-12-24')], [false, true, false, false]);
});

test('the summary counts the sessions, and the list under it says which ones', () => {
	const [line] = fullLines([{ kind: 'Role', program: 'AISF', term: 'FA25', detail: 'Fellow, 3 sessions', weeks: '1, 2, 5' }]);
	assert.deepEqual([line.note, line.more], ['Fellow, 3 sessions', 'Sessions 1, 2, 5']);
	assert.equal(whichSessions('1, 2', 'Fellow, 3 sessions'), undefined, 'a list that disagrees with the count is not shown');
	assert.equal(whichSessions('4', 'Fellow, 1 session'), 'Session 4');
});

test("this term's sessions come from the portal", () => {
	const d = { people: [{ id: 'example-a', cohortId: 'C1' }], register: [{ personId: 'example-a', week: 3, status: 'present' }, { personId: 'example-a', week: 2, status: 'absent' }], forms: [{ personId: 'example-a', week: 1, cohortId: 'C2' }], projects: [], events: [], checkins: {} };
	const [{ lines: [line] }] = applicantHistory(d, 'example-a', [{ what: 'AISF', when: 'FA26', note: 'Fellow, 1 session', more: 'Session 3' }]);
	assert.deepEqual([line.note, line.more], ['Fellow, 2 sessions', 'Sessions 1, 3']);
});

test('a decision that says Member is still never sent to the person', () => {
	const lines = [{ what: 'Membership', when: 'SP27', note: 'Accepted' }, { what: 'Membership', when: 'SP27', note: 'Member' }, { what: 'Hackathon', when: 'FA26', note: 'Attended' }];
	assert.deepEqual(forThem({ lines, days: [] }).lines.map(line => line.what), ['Hackathon']);
});
