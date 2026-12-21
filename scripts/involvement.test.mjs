import assert from 'node:assert/strict';
import test from 'node:test';
import { involvement } from '../src/lib/portal/history.ts';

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

test('each role is listed once per term, IAP is IAP and never a role term, and Alum is left to the tag', () => {
	assert.deepEqual(involvement(d, person), [
		{ what: 'Exec', when: "SP'25" },
		{ what: 'Organizer', when: "FA'25" },
		{ what: 'Member', when: "FA'25, SP'25, FA'24" },
		{ what: 'AISF facilitator', when: "FA'25" },
		{ what: 'AISF fellow', when: "FA'24" },
		{ what: 'ARENA', when: "IAP'25" }
	]);
});
