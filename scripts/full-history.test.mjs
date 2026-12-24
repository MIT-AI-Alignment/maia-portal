import assert from 'node:assert/strict';
import test from 'node:test';
import { fullHistory, fullLines } from '../src/lib/portal/fullHistory.ts';

const none = { people: [], register: [], forms: [], projects: [], events: [], checkins: {} };
const rows = [
	{ kind: 'Withdrew', program: 'Workshop: Spring 2026 Workshops', term: 'SP26' },
	{ kind: 'Organized', program: 'Organizing', term: 'SP26', detail: 'Organizer' },
	{ kind: 'Role', program: 'AISF', term: 'FA26', detail: 'Facilitator' },
	{ kind: 'Role', program: 'Organizing', term: 'FA26', detail: 'Organizer, Website: AISF pages, AISF co-lead' },
	{ kind: 'Role', program: 'AISF', term: 'FA25', detail: 'Fellow, 7 sessions' },
	{ kind: 'Role', program: 'Organizing', term: 'SP27', date: '2026-12-01', detail: 'Exec' },
	{ kind: 'Confirmed', program: 'Workshop: Fall 2026 Workshop 2 (Nov 13-15)', term: 'FA26', date: '2026-10-24' },
	{ kind: 'Attended', program: 'Organizer Organizer meeting', term: 'FA26', date: '2026-09-24' },
	{ kind: 'Attended', program: 'Organizer Coworking', term: 'FA26', date: '2026-09-28' },
	{ kind: 'Other', program: 'Compute request', term: 'SP26', date: '2026-04-28', detail: 'Affiliation: MAIA; decision: none recorded' },
	{ kind: 'RSVP', program: 'Event: Safety Team Talk', term: 'SP26', date: '2026-01-13' },
	{ kind: 'Accepted', program: 'Membership', term: 'FA25', date: '2025-12-15' },
	{ kind: 'Other', program: 'Office access', term: 'FA25', date: '2025-12-15', detail: 'CIC office access application; decision Yes' }
];

test('terms are newest first, a dated row is in the term of its day, and roles come before programs, events and requests', () => {
	const terms = fullHistory(none, 'x', rows).map(term => [term.when, term.lines.map(line => [line.what, line.note, line.more].filter(Boolean).join(' | '))]);
	assert.deepEqual(terms, [
		['FA26', ['Organizing | Organizer, exec | Website: AISF pages, AISF co-lead', 'AISF | Facilitator', 'Workshop 2 (Nov 13-15) | Confirmed', 'Organizer Coworking | Attended', 'Fall Organizer Kickoff | Attended']],
		['SP26', ['Organizing | Organizer', 'Workshops | Withdrew', 'Compute Request | No decision recorded']],
		['IAP26', ['Safety Team Talk | RSVP']],
		['FA25', ['AISF | Fellow, 7 sessions', 'Membership | Accepted', 'Office Access | Approved']]
	]);
});

test('each thing is said once: coming replaces the RSVP, a decision the application', () => {
	const lines = fullLines([
		{ kind: 'RSVP', program: 'Event: Hackathon', term: 'FA26' }, { kind: 'Attended', program: 'Event: Hackathon', term: 'FA26' },
		{ kind: 'Applied', program: 'Membership', term: 'SP26', date: '2026-05-13' }, { kind: 'Not accepted', program: 'Membership', term: 'SP26', date: '2026-05-18' }
	]);
	assert.deepEqual(lines.map(line => [line.what, line.when, line.note]), [['Membership', 'SP26', 'Not accepted'], ['Hackathon', 'FA26', 'Attended']]);
});

test('requests and role changes read plainly, with nobody named', () => {
	const one = (kind, program, detail) => { const [line] = fullLines([{ kind, program, term: 'FA26', detail }]); return [line.note, line.more]; };
	assert.deepEqual(one('Other', 'Book request', 'requested book: A Book'), ['Requested', 'A Book']);
	assert.deepEqual(one('Other', 'Office access', 'CIC card access: Yes'), ['Approved', undefined]);
	assert.deepEqual(one('Other', 'Office access', 'CBAI April 2026 roles list; no summer access'), ['On the access list', 'No summer access']);
	assert.deepEqual(one('Role', 'Organizing', 'Organizer, was Member, changed by Someone (M00001)'), ['Organizer', undefined]);
	assert.deepEqual(one('Role', 'Hermes', 'Mentor sign-up'), ['Mentor sign-up', undefined]);
	assert.deepEqual(one('Accepted', 'AISF', 'Did not take part'), ['Accepted, did not take part', undefined]);
	assert.deepEqual(one('Other', 'Event: Raffle', 'Raffle winner'), ['', 'Raffle winner']);
});

test('projects are listed by term, with their hours from Spring 2027 on', () => {
	const log = [['2026-10-01', 3], ['2027-02-10', 4], ['2027-03-01', 1.5]].map(([date, hours]) => ({ id: date, authorId: 'x', date, at: date, hours, text: 'Work' }));
	const d = { ...none, people: [{ id: 'x', name: 'Ana Example', role: 'organizer' }], projects: [{ id: 'p', name: 'Website', status: 'active', createdAt: '2026-09-01', inactiveIds: [], leadIds: ['x'], contributorIds: [], log }] };
	assert.deepEqual(fullHistory(d, 'x', []).flatMap(term => term.lines.map(line => [term.when, line.what, line.note])), [['SP27', 'Website', 'Lead, 5.5 h'], ['FA26', 'Website', 'Lead']]);
});
