import assert from 'node:assert/strict';
import test from 'node:test';
import { applicantPast, beforeTheirTime, byAddress, UNCONFIRMED } from '../src/lib/portal/applicantPast.ts';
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
	assert.deepEqual(applicantPast(newer, rowsOf(newer), 'SP27'), { past: [{ what: 'AISF', when: "FA'26", note: 'Fellow, 6 sessions' }], flagged: [] });
	assert.deepEqual(applicantPast(older, rowsOf(older), 'SP27').past.map(line => line.when), ["SP'25", "FA'24"]);
	// Even handed every row, a record is given only its own.
	assert.deepEqual(applicantPast(newer, history, 'SP27').past.map(line => line.when), ["FA'26"]);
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
	assert.deepEqual(past, [{ what: 'AISF', when: "FA'26", note: 'Fellow, 6 sessions' }]);
	assert.deepEqual(flagged, [{ what: 'AISF', when: "FA'24", note: 'Fellow, 3 sessions', why: 'Before a class of 2030 undergraduate would have started.' }]);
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
	assert.deepEqual(past.map(line => line.when), ["FA'24"]);
	assert.deepEqual(flagged, [{ what: 'Example retreat workshop', when: "SP'25", note: 'Applied', why: UNCONFIRMED }]);
});

test('exec see each held-back line on Checks, with the applicant and the reason', () => {
	const application = { id: 'example-app', name: 'Sam Example', reviews: [], airtable: { row: 'example-row', pastFlagged: [
		{ what: 'AISF', when: "FA'24", note: 'Fellow, 3 sessions', why: 'Before a class of 2030 undergraduate would have started.' },
		{ what: 'Example retreat workshop', when: "SP'25", note: 'Applied', why: UNCONFIRMED }
	] } };
	const found = checks({ people: [], projects: [], cohorts: [], membership: [application] }, null).filter(check => check.what.startsWith('Sam Example'));
	assert.deepEqual(found.map(check => [check.state, check.what, check.detail]), [
		['bad', 'Sam Example: AISF, Fall 2024 (Fellow, 3 sessions)', 'Before a class of 2030 undergraduate would have started. Left off their application.'],
		['unknown', 'Sam Example: Example retreat workshop, Spring 2025 (Applied)', `${UNCONFIRMED} Left off their application.`]
	]);
});
