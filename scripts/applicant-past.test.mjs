import assert from 'node:assert/strict';
import test from 'node:test';
import { applicantPast, beforeTheirTime, byAddress, pastLines, UNCONFIRMED } from '../src/lib/portal/applicantPast.ts';
import { applicantHistory } from '../src/lib/portal/applicantHistory.ts';
import { checks } from '../src/lib/portal/checks.ts';

// Two invented people with one name: a first-year, and someone who took AISF two years before she arrived.
const people = [
	{ id: 'example-rec-new', fields: { 'MAIA ID': 'example-M1', 'Full Name': 'Sam Example', 'MIT Email': 'example-sam@mit.edu', 'Degree Type': 'Bachelors', 'Expected Grad Year': 2030 } },
	{ id: 'example-rec-old', fields: { 'MAIA ID': 'example-M2', 'Full Name': 'Sam Example', 'MIT Email': 'example-sam-old@mit.edu', Kerberos: 'example-sam-old' } }
];
const history = [
	{ Person: ['example-rec-new'], Kind: 'Role', Program: 'AISF', Term: 'FA26', Detail: 'Fellow, cohort Example, 6 sessions', 'Source Key': 'example-key-1' },
	{ Person: ['example-rec-old'], Kind: 'Role', Program: 'AISF', Term: 'FA24', Detail: 'Fellow, cohort Example, 3 sessions', 'Source Key': 'example-key-2' },
	{ Person: ['example-rec-old'], Kind: 'Applied', Program: 'Workshop: Example retreat', Term: 'SP25', 'Source Key': 'example-key-3' }
];
const rowsOf = record => history.filter(row => row.Person.includes(record.id));

test('two different people with the same name never share history', () => {
	const found = byAddress(people);
	const newer = found.get('example-sam@mit.edu'), older = found.get('example-sam-old@mit.edu');
	assert.equal(newer.id, 'example-rec-new');
	assert.equal(found.get('example-sam-old@mit.edu').id, 'example-rec-old', 'a Kerberos leads to its own record');
	assert.deepEqual(applicantPast(newer, rowsOf(newer), 'SP27'), { past: [{ what: 'AISF', when: "FA26", note: 'Fellow, 6 sessions' }], flagged: [] });
	assert.deepEqual(applicantPast(older, rowsOf(older), 'SP27').past.map(line => line.when), ["SP25", "FA24"]);
	// Even handed every row, a record is given only its own.
	assert.deepEqual(applicantPast(newer, history, 'SP27').past.map(line => line.when), ["FA26"]);
	// No record for the address, no history: a matching name is not looked for.
	assert.deepEqual(applicantPast(found.get('example-nobody@mit.edu'), history, 'SP27'), { past: [], flagged: [] });
});

test('an address two records hold leads to neither', () => {
	const found = byAddress([...people, { id: 'example-rec-copy', fields: { 'Other Emails': 'example-sam@mit.edu' } }]);
	assert.equal(found.get('example-sam@mit.edu'), null);
});

test('a line before an undergraduate could have arrived is flagged and not shown', () => {
	const [newer] = people;
	// The wrong link this guards against: the older Sam's Fall 2024 term on the class of 2030 record.
	const rows = [...rowsOf(newer), { ...history[1], Person: ['example-rec-new'] }];
	const { past, flagged } = applicantPast(newer, rows, 'SP27');
	assert.deepEqual(past, [{ what: 'AISF', when: "FA26", note: 'Fellow, 6 sessions' }]);
	assert.deepEqual(flagged, [{ what: 'AISF', when: "FA24", note: 'Fellow, 3 sessions', why: 'Before a class of 2030 undergraduate would have started.' }]);
	// The summer before they arrive is the first term that can be theirs.
	assert.equal(beforeTheirTime(newer.fields, 'SP26'), 'Before a class of 2030 undergraduate would have started.');
	assert.equal(beforeTheirTime(newer.fields, 'SU26'), undefined);
	// Only undergraduates with a class year are judged this way.
	assert.equal(beforeTheirTime({ 'Degree Type': 'PhD', 'Expected Grad Year': 2030 }, 'FA20'), undefined);
	assert.equal(beforeTheirTime({ 'Degree Type': 'Bachelors' }, 'FA20'), undefined);
});

test('a line still waiting in Match review is flagged and not shown', () => {
	const [, older] = people;
	const { past, flagged } = applicantPast(older, rowsOf(older), 'SP27', new Set(['example-key-3']));
	assert.deepEqual(past.map(line => line.when), ["FA24"]);
	assert.deepEqual(flagged, [{ what: 'Example Retreat Workshop', when: "SP25", note: 'Applied', why: UNCONFIRMED }]);
});

test('exec see each held-back line on Checks, with the applicant and the reason', () => {
	const application = { id: 'example-app', name: 'Sam Example', reviews: [], airtable: { row: 'example-row', pastFlagged: [
		{ what: 'AISF', when: "FA24", note: 'Fellow, 3 sessions', why: 'Before a class of 2030 undergraduate would have started.' },
		{ what: 'Example Retreat Workshop', when: "SP25", note: 'Applied', why: UNCONFIRMED }
	] } };
	const found = checks({ people: [], projects: [], cohorts: [], membership: [application] }, null).filter(check => check.what.startsWith('Sam Example'));
	assert.deepEqual(found.map(check => [check.state, check.what, check.detail]), [
		['bad', 'Sam Example: AISF, Fall 2024 (Fellow, 3 sessions)', 'Before a class of 2030 undergraduate would have started. Left off their application.'],
		['unknown', 'Sam Example: Example Retreat Workshop, Spring 2025 (Applied)', `${UNCONFIRMED} Left off their application.`]
	]);
});

test('attendance is given where a count was kept, and nothing is said where none was', () => {
	const row = (Kind, Program, Term, Detail) => ({ Kind, Program, Term, Detail });
	const notes = pastLines([
		row('Attended', 'AISST Policy Fellowship', 'FA26', '7 sessions'), row('Attended', 'AISST Fellowship', 'FA26', '6 sessions'),
		row('Role', 'Intro Fellowship (with AIST)', 'SU23', 'Fellow, 6 of 8 sessions'), row('Attended', 'HAIST Policy Fellowship', 'FA23', 'present 5 of 8'),
		row('Role', 'AISF', 'SP25', 'Fellow, 1 session'), row('Role', 'AISF', 'SP24', 'Fellow, 40 sessions'), row('Accepted', 'Example Reading Group', 'SP26', undefined)
	], '').map(line => [line.what, line.note]);
	assert.deepEqual(notes, [
		['AIST Policy Fellowship', 'Attended 7 sessions'], ['Example Reading Group', 'Accepted'], ['AISF', 'Fellow, 1 session'],
		['AISF', 'Fellow'], ['HAIST Policy Fellowship', 'Attended 5 of 8 sessions'], ['Intro Fellowship (with AIST)', 'Fellow, 6 of 8 sessions']
	]);
});

test('an applicant’s panel adds this term’s attendance as the portal has it', () => {
	const event = (id, start, more = {}) => ({ id, title: id, start, source: 'portal', audience: 'members', ...more });
	const d = {
		people: [{ id: 'example-a', cohortId: 'Example' }, { id: 'example-b' }],
		register: [{ personId: 'example-a', week: 1, status: 'present' }, { personId: 'example-a', week: 2, status: 'absent' }],
		forms: [{ personId: 'example-a', week: 3, cohortId: 'Other' }],
		projects: [{ id: 'reading', name: 'Example reading group', tool: 'activity' }],
		events: [event('r1', '2026-10-01', { projectId: 'reading' }), event('r2', '2026-10-08', { projectId: 'reading' }), event('r3', '2026-10-15', { projectId: 'reading' }), event('Talk', '2026-10-09')],
		checkins: { r1: ['example-a'], r2: ['example-b'], Talk: ['example-a'] }
	};
	const past = [{ what: 'AISF', when: "FA'26", note: 'Fellow, 1 session' }, { what: 'Example reading group', when: 'FA26', note: 'Accepted' }, { what: 'AISF', when: "SP'25", note: 'Not accepted' }];
	const now = new Date('2026-12-01');
	assert.deepEqual(applicantHistory(d, 'example-a', past, now), [
		{ when: 'FA26', lines: [
			{ what: 'AISF', when: 'FA26', note: 'Fellow, 2 sessions', more: 'Sessions 1, 3' },
			// Two sessions took attendance; the third did not, so it is not counted against them.
			{ what: 'Example reading group', when: 'FA26', note: 'Attended 1 of 2 sessions' },
			{ what: 'Talk', when: 'FA26', note: 'Attended' }
		] },
		{ when: 'SP25', lines: [{ what: 'AISF', when: 'SP25', note: 'Not accepted' }] }
	]);
	// With no account and no attendance, being accepted is all that is said.
	assert.deepEqual(applicantHistory(d, undefined, [past[1]], now), [{ when: 'FA26', lines: [past[1]] }]);
});
