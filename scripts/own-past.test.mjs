import assert from 'node:assert/strict';
import test from 'node:test';
import { forThem, longTerm, ownPast, standsAlone } from '../src/lib/portal/ownPast.ts';
import { pastLines } from '../src/lib/portal/applicantPast.ts';
import { rank } from '../src/lib/portal/history.ts';

const row = (Kind, Program, Term, Detail) => ({ Kind, Program, Term, Detail });
const past = (rows, days = []) => ({ lines: pastLines(rows, ''), days });

test('only what someone came to or ran is listed, with their role where one is on record', () => {
	const found = ownPast(past([
		row('Attended', 'Workshop: Fall 2026 Workshop 1 (Oct 2-4)', 'FA26'), row('Confirmed', 'Workshop: Fall 2026 Workshop 2 (Nov 13-15)', 'FA26'),
		row('Organized', 'Workshop: Spring 2026 Workshop 1 (Feb 20-22)', 'SP26'), row('Facilitated', 'Event: Panel', 'SP26', 'Speaker'),
		row('Role', 'Reading group', 'FA25', 'Fellow, 5 of 8 sessions'), row('Applied', 'Hackathon', 'FA25')
	]));
	assert.deepEqual(found.map(line => [line.what, line.term, line.role, line.came]).sort(), [
		['Panel', 'Spring 2026', 'Speaker', ''], ['Reading group', 'Fall 2025', 'Fellow', '5 of 8 sessions'],
		['Workshop 1 (Feb 20-22)', 'Spring 2026', 'Organizer', ''], ['Workshop 1 (Oct 2-4)', 'Fall 2026', '', '']
	]);
});

test('AISF, membership and roles are told elsewhere, and so is what the portal has itself', () => {
	const lines = past([row('Role', 'AISF', 'FA25', 'Fellow, 7 sessions'), row('Role', 'Membership', 'FA25', 'Member'), row('Role', 'Organizing', 'FA25', 'Organizer'), row('Attended', 'Event: Movie Night', 'FA26')]);
	assert.deepEqual(ownPast(lines).map(line => line.what), ['Movie Night']);
	assert.deepEqual(ownPast(lines, new Set(['fall 2026|movie night'])), []);
});

test('days come from attendance, newest first and once each', () => {
	const at = day => ({ what: 'Organizer coworking', when: 'FA26', day });
	const [line] = ownPast(past([row('Attended', 'Organizer Coworking', 'FA26')], [at('2026-09-21'), at('2026-09-28'), at('2026-09-21')]));
	assert.deepEqual(line.days, ['2026-09-28', '2026-09-21']);
});

test('workshops, retreats and anything they ran stand alone; a talk or social goes under the term’s events', () => {
	const line = (what, more = {}) => ({ what, term: 'Fall 2026', role: '', came: '', days: [], ...more });
	assert.deepEqual([line('Workshop 1 (Oct 2-4)'), line('Organizer Retreat'), line('Movie Night', { role: 'Organizer' }), line('Movie Night')].map(standsAlone), [true, true, true, false]);
});

test('terms are named and ordered as on the page', () => {
	assert.deepEqual(['IAP26', 'SP26', 'SU26', 'FA26', ''].map(longTerm), ['Winter 2026', 'Spring 2026', 'Summer 2026', 'Fall 2026', '']);
	assert.ok(rank('Winter 2026') < rank('Spring 2026') && rank('Fall 2025') < rank('Winter 2026'));
});

test('no application or decision is sent to the person, and the page lists the same without it', () => {
	const past = { whole: true, days: [], lines: [
		{ what: 'Membership', when: 'SP27', note: 'Accepted' },
		{ what: 'Membership', when: 'FA26', note: 'Not accepted' },
		{ what: 'Membership', when: 'FA26', note: 'Member' },
		{ what: 'Technical workshop', when: 'FA26', note: 'Accepted' },
		{ what: 'Technical workshop', when: 'SP26', note: 'Attended' }
	] };
	const sent = forThem(past);
	assert.deepEqual(sent.lines, [{ what: 'Technical workshop', when: 'SP26', note: 'Attended' }]);
	assert.equal(sent.whole, true);
	assert.deepEqual(ownPast(sent), ownPast(past));
});
