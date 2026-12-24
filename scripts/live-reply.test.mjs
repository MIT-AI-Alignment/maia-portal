// How Atlas's reply is shown as it is written (src/lib/server/portal/liveReply.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\.\.?\/.*(?<!\.\w+)$/.test(name) && context.parentURL?.includes('/src/') ? `${name}.ts` : name, context) });
const { liveReply, soFar } = await import('../src/lib/server/portal/liveReply.ts');

const wait = ms => new Promise(done => setTimeout(done, ms));
/** Slack with one channel. `refuse` gives the error for a call, if it is to fail. */
function world(refuse = () => undefined) {
	const messages = new Map(), calls = [];
	let n = 0;
	const slack = async (method, body) => {
		const error = refuse(method, body, calls);
		calls.push(method);
		if (error) return { ok: false, error };
		if (method === 'chat.postMessage') { messages.set(String(++n), { ...body }); return { ok: true, ts: String(n) }; }
		if (method === 'chat.delete') { messages.delete(body.ts); return { ok: true }; }
		messages.set(body.ts, { ...body });
		return { ok: true };
	};
	return { slack, calls, all: () => [...messages.values()].map(m => m.text), messages };
}
const FIRST = 'Four applications need a decision this week. ';
const LONGER = `${FIRST}The oldest has waited since the third of September. `;

test('unfinished words, links and bold are not shown', () => {
	assert.equal(soFar('Four applications nee'), 'Four applications');
	assert.equal(soFar('See <https://example.org|the lo'), 'See');
	assert.equal(soFar('*12 applications need a'), '*12 applications need*');
	assert.equal(soFar('*12 need a decision*, the oldest '), '*12 need a decision*, the oldest');
	assert.equal(soFar('One thing.\n• '), 'One thing.');
	assert.equal(soFar('It closes Friday — '), 'It closes Friday');
	assert.equal(soFar('It closes Friday.\n<https://example.org|Open Form> '), 'It closes Friday.', 'a closing link becomes a button');
});

test('it is posted once a sentence is there, edited, and finished in the same message', async () => {
	const at = world(); let started = 0;
	const live = liveReply(at.slack, { channel: 'C' }, () => started++, 5);
	live.show('Four ');
	await wait(15);
	assert.deepEqual(at.all(), []);
	live.show(FIRST);
	await wait(15);
	assert.deepEqual(at.all(), [FIRST.trim()]);
	live.show(LONGER);
	await wait(15);
	assert.deepEqual(at.all(), [LONGER.trim()]);
	await live.finish('Done.', [{ type: 'section' }]);
	live.show(`${LONGER}And more. `);
	await wait(15);
	assert.deepEqual(at.all(), ['Done.']);
	assert.equal(at.messages.get('1').blocks, '[{"type":"section"}]');
	assert.equal(started, 1);
});

test('a shorter new draft waits until it is as long as what is shown', async () => {
	const at = world(), live = liveReply(at.slack, { channel: 'C' }, undefined, 5);
	live.show(LONGER);
	await wait(15);
	live.show('Three applications need a decision this week. ');
	await wait(15);
	assert.deepEqual(at.all(), [LONGER.trim()]);
});

test('a short reply is sent whole, once', async () => {
	const at = world(), live = liveReply(at.slack, { channel: 'C' }, undefined, 5);
	live.show('Hana ');
	await live.finish('Hana Sato.');
	assert.deepEqual(at.calls, ['chat.postMessage']);
});

test('a reply that turns out not to be wanted is taken away', async () => {
	const at = world(), live = liveReply(at.slack, { channel: 'C' }, undefined, 5);
	live.show(FIRST);
	await wait(15);
	await live.drop();
	assert.deepEqual(at.all(), []);
});

test('finishing while the first words are still on their way makes no second message', async () => {
	const at = world(), live = liveReply(async (...call) => { await wait(20); return at.slack(...call); }, { channel: 'C' }, undefined, 1);
	live.show(FIRST);
	await wait(8);
	await live.finish('Done.');
	assert.deepEqual(at.all(), ['Done.']);
});

test('the whole answer still arrives when Slack refuses edits', async () => {
	const at = world(method => (method === 'chat.update' ? 'ratelimited' : undefined)), live = liveReply(at.slack, { channel: 'C' }, undefined, 5);
	live.show(FIRST);
	await wait(15);
	live.show(LONGER);
	await wait(15);
	assert.equal((await live.finish('Done.')).ok, true);
	assert.deepEqual(at.all(), ['Done.']);
});

test('a refused block is reported, and the reply can be finished without it', async () => {
	const at = world((method, body) => (body.blocks?.includes('image') ? 'invalid_blocks' : undefined)), live = liveReply(at.slack, { channel: 'C' }, undefined, 5);
	live.show(FIRST);
	await wait(15);
	assert.equal((await live.finish('Done.', [{ type: 'image' }])).ok, false);
	assert.equal((await live.finish('Done.', [])).ok, true);
	assert.deepEqual(at.all(), ['Done.']);
});
