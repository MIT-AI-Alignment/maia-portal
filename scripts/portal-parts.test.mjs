import assert from 'node:assert/strict';
import test from 'node:test';
import { seed } from '../src/lib/portal/seed.ts';
import { joinApplications, joinMembership, split } from '../src/lib/portal/parts.ts';
import { heldTags, newer, opening } from '../src/lib/server/portal/reply.ts';

const plain = value => JSON.parse(JSON.stringify(value));
const state = () => {
	const d = plain(seed());
	d.applications[0].detail = { university: 'MIT', answers: [{ label: 'Why', text: 'A long answer' }], ai: [{ by: 'Reader', note: 'A note' }], notes: 'Notes' };
	d.membership[0].answers = [{ label: 'Why', text: 'Another long answer' }];
	return d;
};

test('the long texts come off and go back on without loss', () => {
	const d = state(), before = plain(d);
	const { texts, ...rest } = split(d, 'nobody');
	assert.deepEqual(d, before);
	assert.ok(!JSON.stringify(rest).includes('ong answer'));
	assert.deepEqual(plain({ ...rest, applications: joinApplications(rest.applications, texts), membership: joinMembership(rest.membership, texts) }), before);
});

test('a person’s own membership application stays whole', () => {
	const d = state();
	d.membership[0].personId = 'me';
	const parts = split(d, 'me');
	assert.deepEqual(parts.membership[0], d.membership[0]);
	assert.ok(!(d.membership[0].id in parts.texts.membership));
});

test('a page opens without the texts, then is sent only what differs', async () => {
	const d = state();
	const page = await opening(d, 'nobody');
	assert.ok(!JSON.stringify(page).includes('ong answer') && !page.tags.texts);
	const fill = JSON.parse(await newer(d, 'nobody', page.tags));
	assert.deepEqual(Object.keys(fill.parts), ['texts']);
	assert.equal(await newer(d, 'nobody', fill.tags), null);
	// A decision changes the row and not its text.
	d.membership[0].status = 'approved';
	assert.deepEqual(Object.keys(JSON.parse(await newer(d, 'nobody', fill.tags)).parts), ['membership']);
	// A part the tab changed itself has no tag, so the server's own copy comes back even when nothing was saved.
	const { membership: _changed, ...held } = JSON.parse(await newer(d, 'nobody', fill.tags)).tags;
	assert.deepEqual(Object.keys(JSON.parse(await newer(d, 'nobody', held)).parts), ['membership']);
});

test('nobody waits for texts when there are none, and a tab from before gets everything', async () => {
	const d = state();
	for (const a of d.applications) delete a.detail;
	for (const m of d.membership) m.answers = [];
	assert.ok((await opening(d, 'nobody')).tags.texts);
	assert.equal(heldTags(null), null);
	assert.equal(heldTags(undefined), null);
	assert.deepEqual(heldTags('{}'), {});
});
