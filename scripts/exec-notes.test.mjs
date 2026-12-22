// #exec-atlas: who a name could mean, and how someone's past is shown (src/lib/portal/execNotes.ts). Every name is made up.
import assert from 'node:assert/strict';
import test from 'node:test';
import { about, answered, card, choose, lastActive, misquoted, pastLines, possible, savedNote, short, together, wroteIn } from '../src/lib/portal/execNotes.ts';

const people = ['Michael Okafor', 'Mina Okafor', 'Sam Lindqvist', 'José Alvarez Ruiz', 'Sam Tan'].map((name, i) => ({ name, record: `rec${i}`, maiaId: `M9000${i}`, emails: [] }));
const names = asked => possible(people, asked).map(p => p.name);

test('a name offers the people it could mean', () => {
	assert.deepEqual(names('Sam Tan'), ['Sam Tan']);
	assert.deepEqual(names('sam'), ['Sam Lindqvist', 'Sam Tan']);
	assert.deepEqual(names('Jose Ruiz'), ['José Alvarez Ruiz'], 'accents and middle names do not matter');
	assert.deepEqual(names('Mike Okafor'), ['Michael Okafor', 'Mina Okafor'], 'a short first name falls back on the last name and initial');
	assert.deepEqual(names('Priya Tan'), [], 'a shared last name alone is not enough');
	assert.deepEqual(names('  '), []);
});

test('past involvement is one line for each program and term, newest first', () => {
	const rows = [
		{ kind: 'Applied', program: 'AISF', term: 'SP26' }, { kind: 'Attended', program: 'AISF', term: 'SP26' }, { kind: 'Attended', program: 'AISF', term: 'SP26' },
		{ kind: 'Accepted', program: 'AISF', term: 'SP26' }, { kind: 'Applied', program: 'Membership', term: 'FA26' }, { kind: 'Membership decision email', program: 'Membership', term: 'FA26' }
	];
	assert.deepEqual(pastLines(rows, [{ role: 'Fellow', term: 'SP26' }, { role: 'Fellow', term: 'FA26' }]), ["Fellow, FA'26, SP'26", "Membership FA'26: applied", "AISF SP'26: applied, accepted, attended 2"]);
	assert.equal(pastLines(Array.from({ length: 9 }, (_, i) => ({ kind: 'RSVP', program: `Event ${i}` })), []).at(-1), '3 more');
});

test('a card shows notes safely, and a question can only be answered by whoever wrote the note', () => {
	const person = { ...people[0], classYear: 2029, major: '6-3' };
	assert.equal(about(person), 'Class of 2029, 6-3');
	const text = JSON.stringify(card(person, [], [{ id: 'recN', name: 'x', note: '<!channel> keen', by: 'Ada', date: '2026-11-03' }], [{ label: 'Open Profile', url: 'https://portal.example/' }]));
	assert.ok(text.includes('&lt;!channel&gt; keen') && !text.includes('<!channel>'));
	assert.match(text, /Ada, Nov 3, 2026/);
	const [, actions] = choose('recN', 'Sam', people.slice(0, 2), 'U1');
	assert.deepEqual(actions.elements.map(e => e.text.text), ['Michael Okafor', 'Mina Okafor', 'Someone New', 'Drop Note']);
	assert.ok(actions.elements.every(e => JSON.parse(e.value).u === 'U1' && JSON.parse(e.value).note === 'recN'));
	assert.equal(new Set(actions.elements.map(e => e.action_id)).size, 4, 'Slack refuses two buttons with one id');
});

test('in the channel a person is a few lines and one button', () => {
	const note = (n, date) => ({ id: `rec${n}`, name: 'x', note: `Note ${n} <!here>`, by: 'Ada', date });
	const block = short({ ...people[0], classYear: 2029 }, ["Fellow, FA'26", "AISF FA'26: applied", 'older'], [note(3, '2026-11-05'), note(2, '2026-11-04'), note(1, '2026-11-03')], [{ label: 'Open Profile', url: 'https://portal.example/' }, { label: 'Open in Airtable', url: 'https://airtable.example/' }]);
	assert.equal(block.text.text, "*Michael Okafor*, Class of 2029\nFellow, FA'26. AISF FA'26: applied\nEarlier note by Ada, Nov 5, 2026: Note 3 &lt;!here&gt;\nEarlier note by Ada, Nov 4, 2026: Note 2 &lt;!here&gt;\n1 more note");
	assert.equal(block.accessory.text.text, 'Open Profile');
	assert.match(short(people[0], [], [], []).text.text, /Nothing on file with MAIA yet$/);
});

const shownAs = (i, words = people[i].name) => ({ record: people[i].record, name: people[i].name, blocks: [{ type: 'section', text: words }] });
const words = blocks => blocks.map(block => block.text ?? block.type);

test('a person found twice is shown once', () => {
	assert.deepEqual(words(together([{ people: [shownAs(0, 'first')] }, { people: [shownAs(0, 'again')] }])), ['again']);
	assert.deepEqual(words(together([{ people: [shownAs(0)] }, { people: [shownAs(4)] }])), ['Michael Okafor', 'divider', 'Sam Tan'], 'two people asked about are both shown, apart');
});

test('candidates for a name go once it is known who was meant', () => {
	const sams = { asked: 'Sam', people: [shownAs(2), shownAs(4)] };
	assert.deepEqual(words(together([sams])), ['Sam Lindqvist', 'divider', 'Sam Tan']);
	assert.deepEqual(words(together([sams, { people: [shownAs(4)] }])), ['Sam Tan']);
	assert.deepEqual(words(together([{ people: [shownAs(4)] }, sams])), ['Sam Tan'], 'in either order');
	assert.deepEqual(words(together([{ ...sams, people: [shownAs(2)] }, { people: [shownAs(4)] }])), ['Sam Tan'], 'also when they were not among those shown');
	assert.deepEqual(words(together([sams, { asked: 'Sam', people: [shownAs(4)] }])), ['Sam Tan'], 'a second look-up that rules some out replaces the first');
	assert.deepEqual(words(together([sams, { people: [shownAs(0)] }])), ['Sam Lindqvist', 'divider', 'Sam Tan', 'divider', 'Michael Okafor'], 'someone of another name settles nothing');
	assert.deepEqual(words(together([sams, { name: 'Sam', question: [{ type: 'section', text: 'Which Sam?' }] }])), ['Which Sam?']);
});

test('an acceptance and a rejection for one term are never both shown', () => {
	const both = more => pastLines([{ kind: 'Accepted', program: 'AISF', term: 'FA26' }, { kind: 'Not accepted', program: 'AISF', term: 'FA26', date: '2026-09-28' }, { kind: 'Applied', program: 'AISF', term: 'FA26', date: '2026-09-25' }, { kind: 'Interest form', program: 'AISF', term: 'FA26', date: '2026-09-09' }, ...more], []);
	assert.deepEqual(both([]), ["AISF FA'26: applied, not accepted"], 'the dated decision stands');
	assert.deepEqual(both([{ kind: 'Accepted', program: 'AISF', term: 'FA26', date: '2026-10-02' }]), ["AISF FA'26: applied, accepted"], 'the newest one does');
	assert.deepEqual(both([{ kind: 'Attended', program: 'AISF', term: 'FA26' }]), ["AISF FA'26: applied, accepted, attended"], 'whoever came was let in');
	assert.deepEqual(pastLines([{ kind: 'Accepted', program: 'AISF', term: 'FA26' }, { kind: 'Not accepted', program: 'AISF', term: 'FA26' }], []), ["AISF FA'26: decision unclear"]);
});

test('newest first, for a person and between people', () => {
	assert.deepEqual(pastLines([{ kind: 'Applied', program: 'AISF', term: 'SP25' }, { kind: 'Applied', program: 'Membership', term: 'FA26' }], [{ role: 'Fellow', term: 'SP25' }, { role: 'Member', term: 'FA26' }]),
		["Member, FA'26", "Membership FA'26: applied", "Fellow, SP'25", "AISF SP'25: applied"]);
	assert.equal(lastActive([{ kind: 'Applied', term: 'SP26' }, { kind: 'Attended', term: 'FA25', date: '2025-10-02' }]), '2026-02-01');
	assert.equal(lastActive([{ kind: 'Applied', date: '2024-02-01' }, { kind: 'Other', date: '2026-12-03' }]), '2024-02-01', 'being mailed is not activity');
	assert.equal(lastActive([]), '');
});

test('an AISF term is one line: fellow or facilitator when they were in it, else how the application ended', () => {
	const row = (kind, term, detail, date) => ({ kind, program: 'AISF', term, detail, date });
	assert.deepEqual(pastLines([row('Role', 'FA26', 'Fellow, 6 sessions'), row('Applied', 'FA26', undefined, '2026-09-20'), row('Role', 'SP26', 'Facilitator'), row('Accepted', 'FA25', 'Did not take part'), row('Waitlisted', 'SU25', 'Offered a place in a later term')],
		[{ role: 'Fellow', term: 'FA26', program: 'AISF' }, { role: 'Organizer', term: 'SP26', program: 'AISF' }]),
	["AISF FA'26: fellow, 6 sessions", "Organizer, SP'26", "AISF SP'26: facilitator", "AISF FA'25: accepted, did not take part", "AISF SU'25: waitlisted, offered a place in a later term"]);
	assert.deepEqual(pastLines([row('Role', 'FA26', 'Fellow, 1 session')], [{ role: 'Fellow', term: 'FA26', program: 'Hermes' }]), ["Fellow, FA'26", "AISF FA'26: fellow, 1 session"]);
	assert.equal(lastActive([row('Role', 'FA25', 'Fellow')], '2026-12-22'), '2025-12-14');
	assert.equal(lastActive([row('Role', 'FA26', 'Fellow')], '2026-10-01'), '2026-10-01', 'a term still running counts to today');
});

test('other programs read the same: one line for the part they had', () => {
	const row = (kind, program, detail) => ({ kind, program, term: 'FA26', detail });
	assert.deepEqual(pastLines([row('Role', 'Hermes', 'Fellow'), row('Role', 'ARENA', 'Mentor sign-up'), row('Role', 'Membership', 'Member'), row('Role', 'Organizing', 'Organizer, Website: Lead'), row('Confirmed', 'Retreat')],
		[{ role: 'Fellow', term: 'FA26', program: 'Hermes' }, { role: 'Member', term: 'FA26', program: 'Membership' }]),
	["Member, FA'26", "Hermes FA'26: fellow", "ARENA FA'26: mentor sign-up", "Retreat FA'26: confirmed"]);
});

test('a saved note is quoted before the person, also when they were looked up as well', () => {
	const note = savedNote("she'd be <great>\nat outreach", 'https://portal.example/', 'Saved in MAIA People.');
	assert.equal(note[0].text.text, "> she'd be &lt;great&gt;\n> at outreach");
	assert.equal(note[0].accessory.text.text, 'See Note');
	const saved = [{ type: 'section', text: 'note' }];
	assert.deepEqual(words(together([{ saved, people: [shownAs(4)] }, { people: [shownAs(4, 'again')] }])), ['note', 'again']);
	assert.deepEqual(words(together([{ saved, people: [shownAs(4)] }, { saved: [{ type: 'section', text: 'second' }], people: [shownAs(4)] }])), ['note', 'second', 'Sam Tan']);
	assert.deepEqual(words(together([{ saved, name: 'Priya', question: [{ type: 'section', text: 'Which Priya?' }] }])), ['note', 'Which Priya?']);
	assert.deepEqual(words(together([{ saved, name: 'Priya' }])), ['note']);
});

test('one person of a name is a yes or no question', () => {
	const [asked, actions] = choose('recN', 'Sam Tan', [people[4]], 'U1');
	assert.equal(asked.text.text, 'Is it this person? Sam Tan');
	assert.deepEqual(actions.elements.map(e => e.text.text), ['Yes', 'Someone New', 'Drop Note']);
});

test('a note quotes what was written, with anything else in brackets', () => {
	const wrote = ["ada okoro! can you make a note that she’d be a great fit for leading AISF? she's kind"];
	const wrong = note => misquoted(note, wrote);
	assert.equal(wrong('Sam said Ada Okoro "would be a great fit for leading AISF"'), undefined);
	assert.equal(wrong('Sam said Ada “[would] be a great fit for leading [the fellowship]”.'), undefined);
	assert.equal(wrong('Sam said Ada "would be a great fit for leading AISF" and "is kind"'), undefined);
	assert.match(wrong('Sam said Ada would be great'), /no quote/);
	assert.match(wrong('Sam said Ada "would be perfect for leading AISF"'), /did not write/);
	assert.match(wrong('Sam said Ada "would be a great leading AISF"'), /did not write/, 'words left out are marked');
	assert.match(wrong('Sam said she "would be a great fit for leading AISF"'), /he or she/);
});

test('only what the writer wrote can be quoted as theirs', () => {
	const turns = ['[Sam Tan, Dec 1, 6:10 PM]\nmet Ada\nat a social\n\n[Mina Okafor, Dec 1, 6:11 PM]\nshe is sharp', '<shown>\n[x]\n</shown>\n\nThe new message, the only one to act on.\n[Sam Tan, Dec 1, 6:12 PM]\nshe wants to facilitate'];
	assert.deepEqual(wroteIn(turns, 'Sam Tan'), ['met Ada\nat a social', 'she wants to facilitate']);
});

test('once a question is answered, the words above the note no longer ask it', () => {
	assert.equal(answered("Saved your note, but it isn't linked to anyone yet. Pick the right Sam Tan with the buttons below.", false), '');
	assert.equal(answered('Saved for *Sam Tan*. Use the buttons to say which one it is.', false), 'Saved for *Sam Tan*.');
	assert.equal(answered('Saved for Sam Tan.\nYour next event is on Friday.', true), 'Your next event is on Friday.');
	assert.equal(answered('Saved for Sam Tan. The Friday meeting is in the right room.', false), 'Saved for Sam Tan. The Friday meeting is in the right room.');
});
