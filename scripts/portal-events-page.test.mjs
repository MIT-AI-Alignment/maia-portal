import assert from 'node:assert/strict';
import test from 'node:test';
import { cohortSessions } from '../src/lib/portal/actions.ts';
import { placeName } from '../src/lib/portal/format.ts';
import { weekRange } from '../src/lib/portal/model.ts';
import { seed } from '../src/lib/portal/seed.ts';

test('a place is shown without its postal address', () => {
	assert.equal(placeName('245 Main St, Cambridge, MA 02142, USA'), '245 Main St');
	assert.equal(placeName('Central Rock Gym - Harvard Square, 20 Brattle St, Cambridge, MA 02138, USA'), 'Central Rock Gym - Harvard Square');
	for (const place of ['MIT, Room 10-250', '32-141', 'CIC Cambridge @ 245 Main', 'Essex Woods Retreat Center, Essex, Massachusetts', '']) assert.equal(placeName(place), place);
	assert.equal(placeName(undefined), '');
});

test('a session is in its own week’s room, or the cohort’s usual one', () => {
	const d = seed();
	const [cohort] = d.cohorts;
	cohort.rooms = { 3: '4-149' };
	const rooms = cohortSessions(d, cohort.id, 4, week => weekRange(week).start).map(session => session.location);
	assert.deepEqual(rooms, [cohort.room, cohort.room, '4-149', cohort.room]);
});
