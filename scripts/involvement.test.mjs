import assert from 'node:assert/strict';
import test from 'node:test';
import { involvement, roleLine } from '../src/lib/portal/history.ts';

const d = { cohorts: [] };
// Shaped like a past exec's record: roles in terms and in history, IAP organizing, a facilitator's own roster row.
const person = {
	id: 'x', name: 'X', role: 'member', alum: true,
	terms: { exec: ['Spring 2025'], member: ['Fall 2025', 'Spring 2025', 'Fall 2024'], organizer: ['Fall 2025'] },
	history: [
		{ what: 'Alum' }, { what: 'AISF facilitator', when: 'Fall 2025' }, { what: 'Exec', when: 'Spring 2025' },
		{ what: 'AISF fellow', when: 'Fall 2025' }, { what: 'Organizer', when: 'Fall 2025' }, { what: 'ARENA', when: 'Winter 2025' },
		{ what: 'Organizer', when: 'Winter 2025' }, { what: 'AISF fellow', when: 'Fall 2024' }
	]
};

test('each term is listed once, under the highest role held in it, IAP is IAP and never a role term, and Alum is left to the tag', () => {
	assert.deepEqual(involvement(d, person), [
		{ what: 'Exec', when: "SP25" },
		{ what: 'Organizer', when: "FA25" },
		{ what: 'Member', when: "FA24" },
		{ what: 'AISF facilitator', when: "FA25" },
		{ what: 'AISF fellow', when: "FA24" },
		{ what: 'ARENA', when: "IAP25" }
	]);
});

test('the profile line calls an AISF fellow a fellow, and leaves out facilitating and titles', () => {
	assert.deepEqual(roleLine(d, { ...person, titles: ['Operations'] }), [
		{ what: 'Exec', when: 'SP25' }, { what: 'Organizer', when: 'FA25' }, { what: 'Member', when: 'FA24' },
		{ what: 'Fellow', when: 'FA24' }, { what: 'ARENA', when: 'IAP25' }
	]);
});
