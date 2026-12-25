import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const compiled = await build({ entryPoints: [fileURLToPath(new URL('../src/lib/portal/pastEvents.ts', import.meta.url))], bundle: true, write: false, format: 'esm', platform: 'node' });
const { PAST_EVENTS, datesOf, entryDetail, entryOf, partOf, photoLinks, shotFiles, withUnlisted } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'));

test('a name finds its event only on its days or in its term', () => {
	assert.equal(entryOf('Organizer Retreat', { term: 'Spring 2026' }).id, 'retreat-sp26');
	assert.equal(entryOf('Organizer Retreat', { term: 'Fall 2026' }).id, 'retreat-fa26');
	assert.equal(entryOf('Organizer Retreat', { term: 'Fall 2025' }), undefined);
	assert.equal(entryOf('Workshop 2 (Nov 13-15)', { term: 'Fall 2026' }).id, 'workshop-2-fa26');
	assert.equal(entryOf('Workshop 1 (Nov 7-9)', { term: 'Fall 2025' }).id, 'workshops-fa25');
	assert.equal(entryOf('Nick Bostrom and Max Tegmark: Fireside Chat', { term: 'Spring 2026' }).id, 'bostrom-2026');
	assert.equal(entryOf('Max Tegmark: Member Discussion on AI Safety', { term: 'Spring 2026' }), undefined);
	assert.equal(entryOf('End-of-year Rooftop Social', { day: '2026-05-08' }), undefined);
	assert.equal(entryOf('Sunset Cruise Ride', { day: '2026-09-07' }).id, 'cruise-2026');
});

test('each entry has its own id, and what it was part of exists', () => {
	assert.equal(new Set(PAST_EVENTS.map(entry => entry.id)).size, PAST_EVENTS.length);
	for (const entry of PAST_EVENTS) {
		assert.ok(!entry.part || partOf(entry), entry.id);
		assert.ok(!entry.to || entry.to > entry.from, entry.id);
	}
	assert.match(datesOf(entryOf('Organizer Retreat', { term: 'Fall 2026' })), /^Sep 18 – 20$/);
	assert.ok(entryDetail(entryOf('Rock Climbing', { day: '2026-09-05' })).about);
});

test('photos are linked only from a folder of that name inside MAIA Photos, and only when there is one', () => {
	const year = { id: 'y', name: 'MAIA Photos 2026-27', parent: 'top' }, orientation = { id: 'o', name: 'Orientation 2026', parent: 'y' };
	const links = photoLinks([{ id: 'top', name: 'Photos' }, year, orientation, { id: 'c', name: 'Climbing  9/5', parent: 'o' }, { id: 'x', name: 'Sunset Cruise 9/7', parent: 'elsewhere' },
		{ id: 'm1', name: 'Midway 9/4', parent: 'o' }, { id: 'm2', name: 'Midway 9/4', parent: 'y' }]);
	assert.deepEqual(links, { 'orientation-2026': 'https://drive.google.com/drive/folders/o', 'climbing-2026': 'https://drive.google.com/drive/folders/c' });
});

test('an event no calendar has is added to past events, once', () => {
	const retreats = events => withUnlisted(events).map(event => event.id).filter(id => /retreat|^a$/.test(id));
	assert.deepEqual(retreats([]), ['past:retreat-sp26', 'past:retreat-fa26']);
	assert.deepEqual(retreats([{ id: 'a', title: 'MAIA Retreat', start: '2026-02-06' }]), ['a', 'past:retreat-fa26']);
	assert.deepEqual(withUnlisted([]).filter(event => event.audience === 'organizers').length, 3);
});

test('events whose photos share a folder are both linked to it', () => {
	const links = photoLinks([{ id: 'y', name: 'MAIA Photos 2025-26' }, { id: 'c', name: 'CPW 2026', parent: 'y' }]);
	assert.equal(links['cpw-midway-2026'], 'https://drive.google.com/drive/folders/c');
	assert.equal(links['cpw-bagels-2026'], links['cpw-midway-2026']);
});

test('photos come from the folder of their own event, or one inside it, in the order given', () => {
	const folders = [{ id: 'y', name: 'MAIA Photos 2026-27' }, { id: 'r', name: 'Organizer Retreat 2026', parent: 'y' }, { id: 'in', name: 'Saturday', parent: 'r' }, { id: 'other', name: 'Something else', parent: 'y' }];
	const [first, second, third] = PAST_EVENTS.find(entry => entry.id === 'retreat-fa26').shots;
	const file = (id, name, parent) => ({ id, name, parents: [parent] });
	const found = shotFiles(folders, [file('2', second, 'in'), file('wrong', third, 'other'), file('1', first, 'r'), file('stranger', 'IMG_0000.JPG', 'r')]);
	assert.deepEqual(Object.entries(found).map(([id, files]) => [id, files.map(one => one.id)]), [['retreat-fa26', ['1', '2']]]);
});
