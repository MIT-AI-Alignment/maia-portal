// Run after build, and by Vercel on every deploy: the portal is there and the public website is not.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const output = '.vercel/output';
const { routes } = JSON.parse(readFileSync(`${output}/config.json`, 'utf8'));
assert.ok(routes.length, 'No routes in the Vercel output');
assert.ok(existsSync(`${output}/static/images/brand/maia-horizontal-size-5-dark-transparent.svg`), 'Missing logo');

const { manifest } = await import('../.svelte-kit/output/server/manifest.js');
const ids = manifest._.routes.map(route => route.id);
assert.ok(ids.includes('/portal') && ids.includes('/portal/login'), 'Missing portal pages');
// The public website is its own repository; the portal links to it (src/lib/portal/site.ts).
assert.deepEqual(ids.filter(id => !/^\/portal(\/|$)/.test(id)), [], 'Pages outside /portal/');
for (const page of ['index.html', 'about/index.html', 'aisf/index.html']) assert.ok(!existsSync(`${output}/static/${page}`), `Website page in the portal: ${page}`);
console.log(`Verified ${ids.length} portal routes.`);
