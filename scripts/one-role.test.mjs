import test from 'node:test';
import assert from 'node:assert/strict';
import { involvementTerm, oneRoleATerm, termName, withRole } from '../src/lib/portal/involvement.ts';
import { roleTerms, rolesByTerm, roleTermsShown } from '../src/lib/portal/history.ts';
import { memberTerm } from '../src/lib/portal/reviewCycle.ts';
import { leadRow, settledRows } from '../src/lib/portal/roleSync.ts';
import { ACTIONS } from '../src/lib/portal/actions.ts';

test('a term counts once, for the highest role held in it', () => {
	assert.deepEqual(oneRoleATerm({ member: ['Fall 2026', 'Spring 2026', 'Fall 2025'], organizer: ['Fall 2026', 'Spring 2026'], exec: ['Fall 2026'] }),
		{ exec: ['Fall 2026'], organizer: ['Spring 2026'], member: ['Fall 2025'] });
	assert.deepEqual(roleTerms({ id: 'x', role: 'exec', terms: { exec: ['Spring 2027'], organizer: ['Fall 2026'], member: ['Fall 2026', 'Spring 2026'] }, history: [{ what: 'Exec', when: 'Spring 2025' }, { what: 'Organizer', when: 'Spring 2025' }] }),
		[{ what: 'Exec', when: 'SP27, SP25' }, { what: 'Organizer', when: 'FA26' }, { what: 'Member', when: 'SP26' }]);
});
test('whoever is accepted at the end of FA26 is a member from SP27; earlier and later days are in their own term', () => {
	assert.deepEqual(memberTerm('2026-12-23'), { term: 'SP27', start: '2027-02-01', year: '2026–27' });
	assert.equal(memberTerm('2027-01-05').term, 'SP27');
	assert.equal(memberTerm('2026-12-08').term, 'FA26');
	assert.equal(memberTerm('2026-09-21').term, 'FA26');
	assert.equal(memberTerm('2027-09-20').term, 'FA27');
	assert.equal(involvementTerm('2026-12-23').term, 'FA26');
	assert.equal(termName('SP27'), 'Spring 2027');
});
test('being given a role in a term takes the term off the others', () => {
	assert.deepEqual(withRole({ member: ['Fall 2026', 'Spring 2026'] }, 'organizer', 'Fall 2026'), { organizer: ['Fall 2026'], member: ['Spring 2026'] });
	assert.deepEqual(withRole({ exec: ['Fall 2026'] }, 'organizer', 'Fall 2026'), { organizer: ['Fall 2026'] });
	assert.equal(withRole({ member: ['Fall 2026'] }, 'fellow', 'Fall 2026'), undefined);
});
test('exec recorded from next term already have the role, and keep it when that term comes', () => {
	const rows = [{ Role: 'Organizer', Term: 'FA26' }, { Role: 'Exec', Term: 'SP27' }];
	for (const term of ['FA26', 'IAP27', 'SP27']) assert.equal(leadRow(rows, term)?.Role, 'Exec');
	assert.equal(leadRow(rows, 'FA27'), undefined);
});
test('a role changed in Community is the one role of its term', () => {
	const row = (Role, Term, createdTime = '2026-12-03T00:00:00.000Z') => ({ Role, Term, createdTime });
	const rows = [row('Exec', 'FA26'), row('Organizer', 'FA26'), row('Fellow', 'FA26'), row('Exec', 'SP25')];
	const change = { role: 'organizer', at: '2026-12-21T12:00:00.000Z', date: '2026-12-21', term: 'FA26' };
	assert.deepEqual(settledRows(rows, [change]).map(r => `${r.Role} ${r.Term}`), ['Organizer FA26', 'Fellow FA26', 'Exec SP25']);
	assert.equal(settledRows(rows, []).length, 4);
});
test('accepting an application changes nobody\'s role, and whoever is made a member in December is one from spring', () => {
	const me = { id: 'boss', role: 'exec' };
	const d = { people: [me, { id: 'new', role: 'fellow' }], membership: [{ id: 'm', personId: 'new', status: 'pending' }], cohorts: [] };
	const ctx = { d, me, now: () => '2026-12-23T17:00:00.000Z', uid: () => 'u' };
	const accepted = ACTIONS.reviewMembership(ctx, 'm', true);
	assert.equal(accepted.membership[0].status, 'approved');
	assert.deepEqual(accepted.people, d.people);
	assert.deepEqual(ACTIONS.setRole(ctx, 'new', 'member').people[1].terms, { member: ['Spring 2027'] });
	assert.deepEqual(ACTIONS.setRole(ctx, 'new', 'organizer').people[1].terms, { organizer: ['Fall 2026'] });
});

test('a term to come is listed for its role to an organizer or exec, and not to someone just accepted as a member', () => {
	const roles = terms => rolesByTerm({ cohorts: [] }, { id: 'x', name: 'X', role: 'fellow', terms, history: [{ what: 'AISF fellow', when: 'Fall 2025' }] });
	const exec = roles({ exec: ['Spring 2027'], organizer: ['Fall 2026', 'Spring 2026'] });
	assert.deepEqual(exec, { SP27: 'Exec', FA26: 'Organizer', SP26: 'Organizer', FA25: 'Fellow' });
	assert.deepEqual(roleTermsShown(exec), ['SP27', 'FA26', 'SP26', 'FA25']);
	assert.deepEqual(roleTermsShown(roles({ member: ['Spring 2027'] })), ['FA25']);
});
