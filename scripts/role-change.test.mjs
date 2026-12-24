// Edit roles in Community, with the server code as it is and MAIA People made up (atlas-check/world.mjs).
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';

register('./atlas-check/hooks.mjs', import.meta.url);
const { airtable } = await import('./atlas-check/world.mjs');
const { people } = await import('./atlas-check/db.mjs');
const { recordRoleChange } = await import('../src/lib/server/portal/roleChanges.ts');
const { rolesHeld } = await import('../src/lib/portal/roleRows.ts');

const exec = people().find(p => p.role === 'exec'), member = people().find(p => p.role === 'member');
const onFile = person => airtable.People.find(row => row.fields['MIT Email'] === person.email);
const rowsOf = person => airtable.History.filter(row => row.fields.Person?.includes(onFile(person).id));

test('a role change adds one row, replaces the old role and leaves everything else as it was', async () => {
	const accepted = { id: 'recAccepted', createdTime: '2026-09-21T00:00:00.000Z', fields: { Person: [onFile(member).id], Kind: 'Accepted', Program: 'Membership', Term: 'FA26', Role: 'Member' } };
	airtable.History.push(accepted);
	const before = structuredClone(airtable.History), [old] = rowsOf(member);
	await recordRoleChange(exec.id, [member.id, 'organizer']);
	assert.equal(airtable.History.length, before.length + 1);
	const added = airtable.History.at(-1);
	assert.deepEqual([added.fields.Role, added.fields.Kind, added.fields.Replaces, added.fields['Recorded By']], ['Organizer', 'Role', [old.id], [onFile(exec).id]]);
	assert.match(added.fields['Source Key'], /^portal\/setRole\/M\d{5}\/organizer\/2026-/);
	for (const was of before) {
		const { 'Replaced By': by, ...now } = airtable.History.find(row => row.id === was.id).fields;
		assert.deepEqual(now, was.fields);
		assert.deepEqual(by, was.id === old.id ? [added.id] : undefined);
	}
	assert.deepEqual(rolesHeld(rowsOf(member)).map(row => row.Role).sort(), ['Member', 'Organizer']);
});

test('a step down to fellow is kept in words and claims no place in AISF', async () => {
	const before = airtable.History.length;
	await recordRoleChange(exec.id, [member.id, 'fellow']);
	const added = airtable.History.at(-1).fields;
	assert.equal(airtable.History.length, before + 1);
	assert.deepEqual([added.Role, added.Replaces, added.Detail.split(',')[0]], [undefined, undefined, 'Fellow']);
});
