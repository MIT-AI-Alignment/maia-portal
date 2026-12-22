// #exec-radar: who a name could mean, and how someone's past is shown (src/lib/portal/radar.ts). Every name is made up.
import assert from 'node:assert/strict';
import test from 'node:test';
import { about, card, choose, pastLines, possible } from '../src/lib/portal/radar.ts';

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
