import assert from 'node:assert/strict';
import test from 'node:test';
import { coverSvg, pagePicture } from '../src/lib/portal/readingCover.ts';
import { lumaBody, lumaChanges, runLuma } from '../src/lib/portal/luma.ts';

const NOW = '2027-02-01T00:00:00.000Z';
const meeting = (extra = {}) => ({ id: 'm1', title: 'Export controls', start: '2027-02-10T00:00:00.000Z', end: '2027-02-10T01:30:00.000Z', source: 'portal', kind: 'meeting', audience: 'members',
	sections: [{ id: 's', name: 'Office', place: 'office' }], readings: [{ title: 'Chip rules', url: 'https://example.com/chips' }], topics: ['geopolitics'], ...extra });
const types = (before, after) => lumaChanges({ events: before }, { events: after }, NOW).map(change => change.type);

/** A stand-in for Luma and the database. */
function standIn(event, { fail, during, noCover } = {}) {
	const seen = { calls: [], covers: [], event, claimed: false };
	return [seen, {
		async call(method, path, body) {
			seen.calls.push([path.split('?')[0], body]);
			if (path === fail) throw new Error('refused');
			if (path === '/v1/events/create') { during?.(seen); return { id: 'evt-1' }; }
			if (path.startsWith('/v1/events/get')) return { url: 'https://luma.com/abc' };
			return path.endsWith('/request') ? { cancellation_token: 'token' } : {};
		},
		cover: async event => { seen.covers.push(event.readings[0].title); return noCover ? undefined : 'https://images.lumacdn.com/c.png'; },
		claim: async () => !seen.claimed && (seen.claimed = true),
		release: async () => { seen.claimed = false; },
		current: async () => seen.event,
		store: async (_id, lumaId, url) => (seen.event && !seen.event.url ? (seen.event = { ...seen.event, lumaId, url }) : undefined)
	}];
}
const paths = seen => seen.calls.map(([path]) => path.replace('/v1/events/', ''));

test('luma: which changes to the schedule reach it', () => {
	const linked = meeting({ lumaId: 'evt-1', url: 'https://luma.com/abc' });
	assert.deepEqual(types([], [meeting()]), ['create']);
	assert.deepEqual(types([], [meeting({ url: 'https://partiful.com/e/x' })]), []);
	assert.deepEqual(types([], [meeting({ kind: 'social' })]), []);
	assert.deepEqual(types([], [meeting({ start: '2027-01-01T00:00:00.000Z', end: undefined })]), []);
	assert.deepEqual(types([], [meeting({ id: 'example-m' })]), []);
	assert.deepEqual(types([linked], [{ ...linked, title: 'Chips' }]), ['update']);
	assert.deepEqual(types([linked], [{ ...linked, signups: [] }]), [], 'nothing Luma shows has changed');
	assert.deepEqual(types([linked], []), ['cancel']);
	assert.deepEqual(types([meeting()], []), []);
});

test('luma: a meeting is private there, with its reading and its seats', () => {
	const body = lumaBody(meeting());
	assert.deepEqual([body.visibility, body.location_visibility, body.max_capacity, body.geo_address_json.address], ['private', 'public', null, 'MAIA office (CIC), 245 Main St, Cambridge, MA 02142']);
	assert.match(body.description_md, /\[Chip rules\]\(https:\/\/example\.com\/chips\)/);
	assert.equal(lumaBody(meeting({ sections: [{ id: 'a', name: 'A', place: 'office', capacity: 10 }, { id: 'b', name: 'B', place: 'campus', room: '4-149', capacity: 5 }] })).max_capacity, 15);
	assert.equal(lumaBody(meeting({ sections: [{ id: 'a', name: 'A', place: 'office', capacity: 10 }, { id: 'b', name: 'B', place: 'campus' }] })).max_capacity, null);
});

test('luma: the event is made once and linked', async () => {
	const [seen, tools] = standIn(meeting());
	await Promise.all([runLuma({ type: 'create', event: meeting() }, tools), runLuma({ type: 'create', event: meeting() }, tools)]);
	assert.deepEqual(paths(seen), ['create', 'get']);
	assert.deepEqual([seen.event.lumaId, seen.event.url], ['evt-1', 'https://luma.com/abc']);
	await runLuma({ type: 'cancel', event: seen.event }, tools);
	assert.deepEqual(seen.calls.at(-1), ['/v1/events/cancel', { event_id: 'evt-1', cancellation_token: 'token' }]);
});

test('luma: a change, a deletion or a failure while the event is being made', async () => {
	const [changed, a] = standIn(meeting(), { during: seen => { seen.event = { ...seen.event, title: 'Chips' }; } });
	await runLuma({ type: 'create', event: meeting() }, a);
	assert.deepEqual(changed.calls.at(-1)[1].name, 'Chips');
	const [deleted, b] = standIn(meeting(), { during: seen => { seen.event = undefined; } });
	await runLuma({ type: 'create', event: meeting() }, b);
	assert.deepEqual(paths(deleted), ['create', 'get', 'cancel/request', 'cancel']);
	const [refused, c] = standIn(meeting(), { fail: '/v1/events/create' });
	await assert.rejects(runLuma({ type: 'create', event: meeting() }, c));
	assert.equal(refused.claimed, false, 'the next change tries again');
});

test('luma: the place is the one on the portal', () => {
	const at = sections => lumaBody(meeting({ sections })).geo_address_json.address;
	assert.equal(at([{ id: 'a', name: 'A', place: 'campus', room: '4-149' }]), '4-149');
	assert.equal(at([{ id: 'a', name: 'A', place: 'office' }, { id: 'b', name: 'B', place: 'campus', room: '4-149' }]), 'MAIA office (CIC), 245 Main St, Cambridge, MA 02142 or 4-149');
});

test('luma: the cover is the first reading, drawn again only when that changes', async () => {
	const [seen, tools] = standIn(meeting());
	await runLuma({ type: 'create', event: meeting() }, tools);
	assert.equal(seen.calls[0][1].cover_url, 'https://images.lumacdn.com/c.png');
	const linked = seen.event;
	const save = async event => {
		seen.event = event;
		for (const change of lumaChanges({ events: [linked] }, { events: [event] }, NOW)) await runLuma(change, tools);
		return seen.calls.at(-1)[1];
	};
	assert.ok(!('cover_url' in (await save({ ...linked, title: 'Chips' }))));
	assert.ok('cover_url' in (await save({ ...linked, readings: [{ title: 'Distillation' }] })));
	assert.deepEqual(seen.covers, ['Chip rules', 'Distillation']);
	const [bare, without] = standIn(meeting(), { noCover: true });
	await runLuma({ type: 'create', event: meeting() }, without);
	assert.ok(!('cover_url' in bare.calls[0][1]) && bare.event.lumaId, 'made without one');
});

test('luma: finding a page’s picture and drawing the cover', () => {
	const page = new URL('https://example.com/a/b');
	assert.equal(pagePicture('<meta content="/c.png?a=1&amp;b=2" property="og:image">', page)?.href, 'https://example.com/c.png?a=1&b=2');
	assert.equal(pagePicture('<p>None</p>', page), undefined);
	assert.equal(pagePicture('<meta property="og:image" content="https://arxiv.org/logo.png">', new URL('https://arxiv.org/abs/1')), undefined);
	assert.match(coverSvg('Labs & <compute>'), /Labs &amp; &lt;compute&gt;/);
});
