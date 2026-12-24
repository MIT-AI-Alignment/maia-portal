import assert from 'node:assert/strict';
import test from 'node:test';
import { noteLine } from '../src/lib/portal/execNotes.ts';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { dayKey } from '../src/lib/portal/format.ts';

test('a note on someone’s own profile drops its writer, who is named after it, and their last name', () => {
	assert.equal(noteLine('Maya said Ada Okoro "runs great aisf sessions"', 'Maya Lin', 'Ada Okoro'), 'Ada "runs great AISF sessions"');
	assert.equal(noteLine('Maya Lin said that Ada Okoro "runs a tight meeting".', 'Maya Lin', 'Ada Okoro'), 'Ada "runs a tight meeting"');
	assert.equal(noteLine('Leo said Ada Okoro "is keen"', 'Maya Lin', 'Ada Okoro'), 'Leo said Ada Okoro "is keen"');
	assert.equal(noteLine('met at the retreat', '', 'Ada Okoro'), 'Met at the retreat');
});

test('a bio is dated the day its words change, and not when the rest of the profile is saved', () => {
	const me = { id: 'example-ada', name: 'Ada Okoro', role: 'member', year: 'Bachelor’s 2028', course: '18', bio: 'I like proofs.', bioAt: '2026-09-14' };
	const save = patch => ACTIONS.updateProfile({ d: { people: [me] }, me }, { name: me.name, year: me.year, course: me.course, ...patch }).people[0];
	assert.equal(save({ bio: 'I like proofs.' }).bioAt, '2026-09-14');
	assert.equal(save({ bio: '' }).bioAt, '2026-09-14');
	assert.equal(save({}).bioAt, '2026-09-14');
	assert.equal(save({ bio: 'I like proofs and evals.' }).bioAt, dayKey(new Date()));
});
