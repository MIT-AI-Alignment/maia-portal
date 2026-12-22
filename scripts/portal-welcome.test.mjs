import assert from 'node:assert/strict';
import test from 'node:test';
import { seed } from '../src/lib/portal/seed.ts';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { guideKey, guideOf, guided, spaceFor } from '../src/lib/portal/welcome.ts';

const d = seed();
const person = id => d.people.find(p => p.id === id);
const at = path => new URL('http://portal.test' + path);

test('a project welcome lists its channel, folder, notes links, pages and the handbook', () => {
	const space = spaceFor(d, person('tlindq'), at('/portal/projects/p-speakers/'));
	assert.equal(space?.name, 'Speaker events');
	const titles = space.places.map(p => p.title);
	assert.deepEqual(titles.slice(0, 2), ['Slack', 'Drive']);
	assert.equal(space.places[0].detail, '#team-speakers');
	assert.ok(titles.includes('Speaker wishlist'));
	assert.equal(titles.at(-1), 'Handbook');
	assert.equal(new Set(space.places.map(p => p.href)).size, space.places.length);
});

test('a lead is told they lead it', () => {
	assert.equal(spaceFor(d, person('tlindq'), at('/portal/projects/p-curriculum/'))?.role, 'You lead this project');
});

test('a project page opened inside the project, or another page, has no welcome', () => {
	assert.equal(spaceFor(d, person('tlindq'), at('/portal/projects/p-speakers/?page=pg-wishlist')), null);
	assert.equal(spaceFor(d, person('tlindq'), at('/portal/people/')), null);
});

test('a fellow gets the AISF welcome with their cohort', () => {
	const space = spaceFor(d, person('swhit'), at('/portal/aisf/'));
	assert.equal(space?.id, 'aisf');
	assert.match(space.role, /^Cohort /);
});

test('the welcome lists who is on the project, leads first, and the notes without the description again', () => {
	const space = spaceFor(d, person('tlindq'), at('/portal/projects/p-speakers/'));
	assert.deepEqual(space.people.map(p => [p.id, p.part]), [['kmensah', 'Lead'], ['lferrei', 'Contributor']]);
	assert.ok(!space.notes.startsWith(d.projects.find(p => p.id === 'p-speakers').summary));
});

test('the guide done on one project counts for every project, but not for AISF', () => {
	const lead = person('tlindq');
	const one = spaceFor(d, lead, at('/portal/projects/p-speakers/'));
	const other = spaceFor(d, lead, at('/portal/projects/p-curriculum/'));
	const after = ACTIONS.dismissNotice({ d, me: lead }, guideKey(guideOf(one))).people.find(p => p.id === lead.id);
	assert.equal(guided(lead, guideOf(other)), false);
	assert.equal(guided(after, guideOf(other)), true);
	assert.equal(guided(after, guideOf(spaceFor(d, person('swhit'), at('/portal/aisf/')))), false);
});
