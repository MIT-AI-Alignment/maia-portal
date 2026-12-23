// What exec turn on and off for the whole portal (src/lib/portal/features.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { featureOn } from '../src/lib/portal/features.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { merge, world } from '../src/lib/server/portal/worlds.ts';
import { view } from '../src/lib/server/portal/view.ts';

const d = seed();
const set = (me, id, on, from = d) => ACTIONS.setFeature({ d: from, me, uid: ids('abcdefgh'), now: () => new Date().toISOString() }, id, on);
const exec = d.people.find(p => p.role === 'exec');
const example = { ...exec, id: 'example-exec' };

test('a feature is off until exec turn it on, and can be turned off again', () => {
	assert.equal(featureOn(d, 'topics'), false);
	assert.equal(featureOn({}, 'topics'), false, 'before the table is there');
	const on = set(exec, 'topics', true);
	assert.equal(featureOn(on, 'topics'), true);
	assert.equal(set(exec, 'topics', true, on), undefined);
	assert.deepEqual(set(exec, 'topics', false, on).features, [{ id: 'topics', on: false }]);
});

test('nobody else can change one, nor one that does not exist', () => {
	for (const me of d.people.filter(p => p.role !== 'exec')) assert.equal(set(me, 'topics', true), undefined);
	assert.equal(set(exec, 'other', true), undefined);
	assert.equal(set(exec, 'topics', 'yes'), undefined);
	assert.equal(typeof set(example, 'topics', true), 'string');
});

test('everyone is sent what is on, example accounts too, and theirs changes nothing', () => {
	const on = set(exec, 'topics', true);
	for (const me of on.people) assert.ok(featureOn(view(on, me), 'topics'));
	assert.ok(featureOn(world(on, true), 'topics'));
	assert.ok(featureOn(merge(on, { ...world(on, true), features: [] }, true), 'topics'));
	assert.ok(featureOn(merge(d, set(exec, 'topics', true, world(d, false)), false), 'topics'));
});
