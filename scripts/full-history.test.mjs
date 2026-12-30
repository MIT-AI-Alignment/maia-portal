import assert from 'node:assert/strict';
import test from 'node:test';
import { aisfPart } from '../src/lib/portal/history.ts';
import { PARTS, fullHistory, fullLines } from '../src/lib/portal/fullHistory.ts';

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

test('terms are newest first, a dated row is in the term of its day and a role in its own, and programs come before events and applications', () => {
	const terms = fullHistory(none, 'x', rows).map(term => [term.when, term.lines.map(line => [PARTS[line.group], line.what, line.note, line.more].filter(Boolean).join(' | '))]);
	assert.deepEqual(terms, [
		['SP27', ['Projects | Organizing | Exec']],
		['FA26', ['Programs | AISF | Facilitator', 'Projects | AISF | Co-lead', 'Projects | Organizing | Organizer | Website: AISF pages', 'Events | Workshop 2 (Nov 13-15) | Confirmed', 'Events | Organizer Coworking | Attended', 'Events | Fall Organizer Kickoff | Attended']],
		['SP26', ['Projects | Organizing | Organizer', 'Applications | Workshops | Withdrew', 'Applications | Compute Request | No decision recorded']],
		['IAP26', ['Events | Safety Team Talk | RSVP']],
		['FA25', ['Programs | AISF | Fellow, 7 sessions', 'Applications | Membership | Accepted', 'Applications | Office Access | Approved']]
	]);
});

test('a role the portal shows beside the term is not listed again, only its teams', () => {
	const d = { ...none, cohorts: [], people: [{ id: 'x', name: 'Ana Example', role: 'exec', terms: { exec: ['Spring 2027'], organizer: ['Fall 2026', 'Spring 2026'] } }] };
	const lines = fullHistory(d, 'x', rows).flatMap(term => term.lines.filter(line => line.what === 'Organizing').map(line => [term.when, line.note, line.more]));
	assert.deepEqual(lines, [['FA26', 'Website: AISF pages', undefined]]);
});

test('an RSVP sent in the summer goes with the fall event it was for, and gives way to having come', () => {
	const summer = { kind: 'RSVP', program: 'Organizer Retreat', term: 'SU26', date: '2026-06-23' }, came = { kind: 'Attended', program: 'Organizer Retreat', term: 'FA26', date: '2026-09-18' };
	assert.deepEqual(fullLines([summer, came]).map(line => [line.when, line.note]), [['FA26', 'Attended']]);
	assert.deepEqual(fullLines([summer]).map(line => [line.when, line.note]), [['FA26', 'RSVP']]);
	assert.deepEqual(fullLines([{ ...summer, program: 'Event: Something Else' }]).map(line => line.when), ['SU26']);
});

test('a summer someone facilitated, which only the portal has, is listed once', () => {
	const d = { ...none, cohorts: [], people: [{ id: 'x', name: 'Ana Example', role: 'organizer', history: [{ what: 'AISF facilitator', when: 'Summer 2026' }, { what: 'AISF facilitator', when: 'Fall 2026' }] }] };
	assert.deepEqual(fullHistory(d, 'x', rows).flatMap(term => term.lines.filter(line => line.what === 'AISF' && !line.group).map(line => [term.when, line.note])), [['FA26', 'Facilitator'], ['SU26', 'Facilitator'], ['FA25', 'Fellow, 7 sessions']]);
});

test('each thing is said once: coming replaces the RSVP, a decision the application', () => {
	const lines = fullLines([
		{ kind: 'RSVP', program: 'Event: Hackathon', term: 'FA26' }, { kind: 'Attended', program: 'Event: Hackathon', term: 'FA26' },
		{ kind: 'Applied', program: 'Membership', term: 'SP26', date: '2026-05-13' }, { kind: 'Not accepted', program: 'Membership', term: 'SP26', date: '2026-05-18' }
	]);
	assert.deepEqual(lines.map(line => [line.what, line.when, line.note]), [['Hackathon', 'FA26', 'Attended'], ['Membership', 'SP26', 'Not accepted']]);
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
	const d = { ...none, people: [{ id: 'x', name: 'Ana Example', role: 'organizer' }], cohorts: [], projects: [{ id: 'p', name: 'Website', status: 'active', createdAt: '2026-09-01', inactiveIds: [], leadIds: ['x'], contributorIds: [], log }] };
	assert.deepEqual(fullHistory(d, 'x', []).flatMap(term => term.lines.map(line => [term.when, line.what, line.note])), [['SP27', 'Website', 'Lead, 5.5 h'], ['FA26', 'Website', 'Lead']]);
});

test('facilitating AISF is under Programs, and leading it or its curriculum once under Projects', () => {
	const on = (id, name, leadIds, more = {}) => ({ id, name, status: 'active', createdAt: '2026-09-01', inactiveIds: [], leadIds, contributorIds: ['x'], log: [], ...more });
	const d = { ...none, cohorts: [], people: [{ id: 'x', name: 'Ana Example', role: 'organizer', terms: { organizer: ['Fall 2026'] } }], projects: [
		on('aisf', 'AISF', ['x'], { tool: 'aisf', parts: [{ id: 'c', name: 'Curriculum', personIds: ['x'] }] }), on('campus', 'Campus Engagement', [])
	] };
	const listed = (data, given) => fullHistory(data, 'x', given).flatMap(term => term.lines.map(line => [term.when, PARTS[line.group], line.what, line.note].join(' | ')));
	const held = [{ kind: 'Role', program: 'AISF', term: 'FA26', detail: 'Facilitator' }, { kind: 'Role', program: 'Organizing', term: 'FA26', detail: 'Organizer, AISF co-lead' }];
	const campus = 'FA26 | Projects | Campus Engagement | Contributor';
	assert.deepEqual(listed(d, held), ['FA26 | Programs | AISF | Facilitator', 'FA26 | Projects | AISF | Lead', campus]);
	const as = (names, contributorIds = ['x']) => ({ ...d, projects: [{ ...d.projects[0], leadIds: [], contributorIds, parts: names.map(name => ({ id: name, name, personIds: ['x'] })) }] });
	assert.deepEqual(listed(as(['Facilitator', 'Curriculum']), held.slice(0, 1)), ['FA26 | Programs | AISF | Facilitator', 'FA26 | Projects | AISF | Curriculum']);
	assert.deepEqual(listed(as(['Facilitator']), held.slice(0, 1)), ['FA26 | Programs | AISF | Facilitator']);
	assert.deepEqual(listed(as([]), held.slice(0, 1)), ['FA26 | Programs | AISF | Facilitator']);
	assert.equal(aisfPart(['Contributor']), 'Contributor');
});
