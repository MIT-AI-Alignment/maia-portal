import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approvedIn, splitForSignOff } from '../src/lib/portal/roleSignOff.ts';

test('a role found to differ waits until that person is named', () => {
	const diff = { role: 'member', terms: { member: ['Spring 2027'] }, active: null, dietary: 'Vegan' };
	assert.deepEqual(splitForSignOff('ann', diff, approvedIn(['--write'])), { write: { dietary: 'Vegan' }, waiting: { role: 'member', terms: { member: ['Spring 2027'] }, active: null } });
	assert.deepEqual(splitForSignOff('Ann', diff, approvedIn(['--write', '--approve', 'ann,ben'])), { write: diff, waiting: {} });
	assert.deepEqual(splitForSignOff('cal', { role: 'exec' }, approvedIn(['--approve=ann', '--approve', 'ben'])).waiting, { role: 'exec' });
});

test('nobody can be approved without being named', () => {
	assert.throws(() => approvedIn(['--approve', 'all']));
	assert.equal(approvedIn(['--approve', '--write']).size, 0);
	assert.equal(approvedIn(['--approve']).size, 0);
});

test('no server code writes a role, standing or term to a person outside an exec\'s own action', () => {
	for (const file of ['attendanceSync', 'maiaPeople', 'photos', 'atlas', 'applications', 'sync'].map(name => `src/lib/server/portal/${name}.ts`)) {
		let code; try { code = readFileSync(file, 'utf8'); } catch { continue; }
		for (const [, set] of code.matchAll(/update portal\.people set ([^`]*?) where/g)) assert.doesNotMatch(set, /\b(role|active|alum|terms|since|roleSince)\b/, file);
	}
});
