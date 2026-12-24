import assert from 'node:assert/strict';
import test from 'node:test';
import { idsByAddress, planPerson } from '../src/lib/portal/personColumn.ts';

const records = [
	{ id: 'recA', fields: { 'MAIA ID': 'M90001', Kerberos: 'ana', 'Personal Email': 'Ana@home.example', 'Other Emails': 'ana@work.example, shared@example.org' } },
	{ id: 'recB', fields: { 'MAIA ID': 'M90002', 'MIT Email': 'bo@mit.edu', 'Other Emails': 'shared@example.org' } },
	{ id: 'recC', fields: { 'MAIA ID': 'M90003', 'Personal Email': 'bo@old.example', 'Merged Into': ['recB'] } }
];
const ids = idsByAddress(records);
const NOW = Date.parse('2026-12-24T12:00:00Z');
const row = (id, emails, person = '', created = '2026-12-24T10:00:00Z') => ({ id, created, person, emails: [emails].flat(), name: 'Example Person' });
const plan = (rows, adds = false) => planPerson({ where: 'Example', adds }, rows, ids, NOW);

test('an address leads to one person, through a merge, and a shared one to nobody', () => {
	assert.equal(ids.get('ana@mit.edu'), 'M90001');
	assert.equal(ids.get('ana@home.example'), 'M90001');
	assert.equal(ids.get('bo@old.example'), 'M90002');
	assert.equal(ids.get('shared@example.org'), null);
});

test('empty cells are filled by address and filled ones are never changed', () => {
	const { fill, findings } = plan([row('r1', ' ANA@mit.edu '), row('r2', 'ana@mit.edu', 'M90002'), row('r3', 'new@example.org', 'M90001'), row('r4', ['typo', 'bo@old.example']), row('r5', 'visitor@example.org', 'Guest')]);
	assert.deepEqual(fill, [{ id: 'r1', person: 'M90001' }, { id: 'r4', person: 'M90002' }]);
	assert.deepEqual(findings.map(f => f.detail), ['1 row where Person and the address are different people.']);
});

test('addresses of nobody or of several people are reported, not guessed', () => {
	const { fill, add, findings } = plan([row('r1', 'new@example.org'), row('r2', 'shared@example.org'), row('r3', ['ana@mit.edu', 'bo@mit.edu']), row('r4', ''), row('r5', 'ana@mit.edu', 'M99999')]);
	assert.deepEqual([fill, add], [[], []]);
	assert.deepEqual(findings.map(f => f.detail), ["1 row with an address nobody in MAIA People has.", '2 rows with addresses that lead to more than one person.', "1 row with a MAIA ID that isn't in MAIA People."]);
});

test('an application from someone new adds them, once it is ten minutes old', () => {
	const { add, findings } = plan([row('r1', 'new@example.org'), row('r2', 'newer@example.org', '', '2026-12-24T11:55:00Z'), row('r3', 'not an address')], true);
	assert.deepEqual([add.map(r => r.id), findings], [['r1'], []]);
});
