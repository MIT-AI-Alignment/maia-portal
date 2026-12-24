// The page asks for its data before its code has loaded (src/app.html), at the address SvelteKit will use. If a
// SvelteKit update or a new layout changed that address, every page would silently ask for its data twice.
//   node --experimental-strip-types --test scripts/early-data.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const page = readFileSync('src/app.html', 'utf8');
const early = page.slice(page.indexOf('// The data is asked for now'), page.indexOf('</script>', page.indexOf('// The data is asked for now')));
const asked = [...early.matchAll(/query\.append\('([^']+)', '([^']+)'\)/g)].map(match => match.slice(1));

test('the early request names the parameters SvelteKit adds, in its order', () => {
	const shared = readFileSync('node_modules/@sveltejs/kit/src/runtime/shared.js', 'utf8');
	const named = name => shared.match(new RegExp(`${name} = '([^']+)'`))?.[1];
	assert.deepEqual(asked.map(([name]) => name), [named('TRAILING_SLASH_PARAM'), named('INVALIDATED_PARAM')]);
	const client = readFileSync('node_modules/@sveltejs/kit/src/runtime/client/client.js', 'utf8');
	const load = client.slice(client.indexOf('async function load_data('));
	assert.ok(load.indexOf('TRAILING_SLASH_PARAM') < load.indexOf('INVALIDATED_PARAM'));
	assert.match(load, /const fetcher = DEV \? dev_fetch : window\.fetch;\s+const res = await fetcher\(data_url\.href/);
});

test('only the portal layout has data on the server, as the early request says (root, portal, page)', () => {
	assert.equal(asked[1][1], '010');
	const files = readdirSync('src/routes', { recursive: true }).filter(file => /\+(layout|page)(\.server)?\.(ts|js|svelte)$/.test(file));
	assert.deepEqual(files.filter(file => /\.server\./.test(file)), ['portal/+layout.server.ts']);
	assert.deepEqual(files.filter(file => /\+layout\.svelte$/.test(file)).sort(), ['+layout.svelte', 'portal/+layout.svelte']);
	assert.ok(existsSync('src/routes/portal/+page.svelte'));
});

test('the answer is given once, to that address only, and any other request goes out as usual', async () => {
	const sent = [];
	const usual = async address => (sent.push(address), `answer to ${address}`);
	const window = { fetch: usual };
	const run = new Function('window', 'location', early.slice(early.indexOf('if (location'), early.lastIndexOf('}')));
	run(window, { origin: 'https://p.org', pathname: '/portal/people/', search: '?person=a%20b' });
	const address = 'https://p.org/portal/people/__data.json?person=a+b&x-sveltekit-trailing-slash=1&x-sveltekit-invalidated=010';
	// As SvelteKit writes it.
	const own = new URL('https://p.org/portal/people/?person=a%20b');
	own.pathname += '__data.json';
	for (const [name, value] of asked) own.searchParams.append(name, value);
	assert.equal(own.href, address);
	assert.deepEqual(sent, [address]);
	await window.fetch('/portal/api/state');
	assert.equal(await window.fetch(address, {}), `answer to ${address}`);
	assert.deepEqual(sent, [address, '/portal/api/state']);
	assert.equal(window.fetch, usual);
});
