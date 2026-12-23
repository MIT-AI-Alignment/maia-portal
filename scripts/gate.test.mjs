// Who may sign in, and that being let in brings no other message (src/lib/server/portal/gate.ts).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const env = (globalThis.gateEnv = {});
registerHooks({ resolve: (name, context, next) => (name === '$env/dynamic/private' ? { url: 'data:text/javascript,export const env = globalThis.gateEnv', shortCircuit: true } : next(name, context)) });
const { emailsStrangers, maySignIn, postsInChannels, reached, reachedEarly } = await import('../src/lib/server/portal/gate.ts');
const set = (only, signin = '') => Object.assign(env, { PORTAL_ONLY: only, PORTAL_SIGNIN: signin });

test('everyone in Community may sign in, and that alone gets them no message', () => {
	set('one', 'two');
	for (const id of ['one', 'two', 'three']) assert.ok(maySignIn({ id }) && maySignIn({ id, unlisted: null }), id);
	assert.deepEqual(['one', 'two', 'three'].map(reached), [true, false, false]);
	assert.deepEqual(['one', 'two', 'three'].map(reachedEarly), [true, true, false]);
	assert.ok(!postsInChannels() && !emailsStrangers());
});

test('someone left off the Community page signs in only when listed', () => {
	set('one', 'two');
	assert.deepEqual(['one', 'two', 'three'].map(id => maySignIn({ id, unlisted: true })), [true, true, false]);
});
