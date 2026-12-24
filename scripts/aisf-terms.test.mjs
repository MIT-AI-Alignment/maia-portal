// What someone sees of their own AISF attendance, term by term (history.ts, used by the AISF page).
import assert from 'node:assert/strict';
import test from 'node:test';
import { aisfTerms } from '../src/lib/portal/history.ts';
import { TERM } from '../src/lib/portal/model.ts';
import { seed } from '../src/lib/portal/seed.ts';

const base = seed();
const fellow = base.people.find(p => p.cohortId);
const after = new Date('2027-01-10T12:00:00Z');
const world = register => ({ ...base, forms: [], switches: [], register: register.map(([week, status]) => ({ personId: fellow.id, week, status })) });

test('the term on the roster is session by session, and make-ups count', () => {
	const [term] = aisfTerms(world([[1, 'present'], [2, 'absent'], [3, 'makeup']]), { ...fellow, history: undefined }, after);
	assert.deepEqual([term.term, term.came, term.weeks, term.rows.length], [TERM.label, 2, [1, 3], TERM.weeks]);
	assert.ok(term.rows.every(row => row.status !== 'upcoming'));
	assert.equal(term.held, TERM.weeks);
});

test('earlier terms come after it, newest first, and the same term is not listed twice', () => {
	const history = [{ what: 'AISF fellow', when: 'Spring 2025', cohort: 'Tue', sessions: 5, weeks: [1, 2, 4, 5, 8] }, { what: 'AISF fellow', when: TERM.label }, { what: 'AISF fellow', when: 'Spring 2026' }, { what: 'Member', when: 'Spring 2026' }];
	const terms = aisfTerms(world([]), { ...fellow, history }, after);
	assert.deepEqual(terms.map(term => term.term), [TERM.label, 'Spring 2026', 'Spring 2025']);
	assert.deepEqual([terms[1].came, terms[2].came, terms[2].weeks], [undefined, 5, [1, 2, 4, 5, 8]]);
	const past = aisfTerms(world([]), { ...fellow, cohortId: undefined, history }, after);
	assert.ok(past.every(term => !term.rows) && past.length === 3);
});
