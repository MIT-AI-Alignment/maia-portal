// Atlas's reminders and what people tell it about themselves: times, who is mentioned, and who may see what.
import assert from 'node:assert/strict';
import test from 'node:test';
import { due, listed, moment, reminderText, spoken, theirs, zoneOf } from '../src/lib/portal/atlasReminders.ts';
import { sharedLines, toKeep, usable } from '../src/lib/portal/atlasMemory.ts';

const NY = 'America/New_York';
const now = new Date('2026-12-22T19:00:00Z'); // 2 pm Eastern
const secs = iso => Date.parse(iso) / 1000;

test('a time is read on the asker\'s own clock, across clock changes', () => {
	assert.equal(moment('2026-12-25 17:00', NY), secs('2026-12-25T22:00:00Z'));
	assert.equal(moment('2026-12-25 17:00', 'America/Los_Angeles'), secs('2026-12-26T01:00:00Z'));
	assert.equal(moment('2027-03-14 17:00', NY), secs('2027-03-14T21:00:00Z'), 'the day the clocks go forward');
	assert.equal(moment('2027-03-14 01:30', NY), secs('2027-03-14T06:30:00Z'));
	assert.equal(moment('2027-02-30 09:00', NY), undefined);
	assert.equal(moment('Friday', NY), undefined);
	assert.equal(zoneOf('Not/AZone'), NY);
	assert.equal(zoneOf(undefined), NY);
	assert.equal(spoken(secs('2026-12-22T22:00:00Z'), NY, now), 'today at 5:00 PM EST');
	assert.equal(spoken(secs('2026-12-23T14:00:00Z'), NY, now), 'tomorrow at 9:00 AM EST');
	assert.equal(spoken(secs('2026-12-25T22:00:00Z'), NY, now), 'Fri, Dec 25 at 5:00 PM EST');
});

test('minutes count from the message, and a time that cannot be used sets nothing', () => {
	const asked = now.getTime() / 1000 - 8;
	assert.equal(due({ in_minutes: 10 }, NY, asked, now), asked + 600);
	assert.equal(due({ in_minutes: 0.1 }, NY, asked, now), now.getTime() / 1000 + 10, 'never in the past');
	for (const wrong of [{}, { at: '2026-12-22 13:00' }, { at: 'soon' }, { in_minutes: -5 }, { at: '2027-06-01 09:00' }]) assert.match(String(due(wrong, NY, asked, now)), /^Nothing is set/);
});

test('a reminder mentions whoever asked and nobody else', () => {
	assert.equal(reminderText('U1', 'send the <!channel> form & <@U2> <https://a.example/x|it>'), '<@U1> Reminder: send the form &amp; https://a.example/x');
	assert.equal(reminderText('U1', '<<!here>!here>').match(/<[@!]/g).length, 1);
	assert.equal(reminderText('U1'), '<@U1> You asked me to ping you now.');
});

test('people see only their own reminders, and in a channel only that channel\'s', () => {
	const all = [
		{ id: 'Q1', channel_id: 'D1', post_at: secs('2026-12-23T14:00:00Z'), text: reminderText('U1', 'a private thing') },
		{ id: 'Q2', channel_id: 'C1', post_at: secs('2026-12-22T22:00:00Z'), text: reminderText('U1', 'a shared thing') },
		{ id: 'Q3', channel_id: 'C1', post_at: secs('2026-12-22T22:00:00Z'), text: reminderText('U2', 'about <@U1>') }
	];
	assert.deepEqual(theirs(all, 'U1', 'D1', true).map(r => r.id), ['Q2', 'Q1']);
	assert.deepEqual(theirs(all, 'U1', 'C1', false).map(r => r.id), ['Q2']);
	assert.equal(listed(theirs(all, 'U1', 'C1', false), 'C1', NY, now), 'Q2: today at 5:00 PM EST, in this conversation, "a shared thing"');
});

test('what someone said in private stays out of channels, and what has ended is not used', () => {
	const notes = [
		{ id: 'n1', kind: 'fact', text: 'Traveling', place: 'dm', until: '2027-01-05' },
		{ id: 'n2', kind: 'preference', text: 'Short answers', place: 'dm' },
		{ id: 'n3', kind: 'fact', text: 'Runs socials', place: 'C1' },
		{ id: 'n4', kind: 'fact', text: 'Away', place: 'C1', until: '2026-12-21' }
	];
	const ids = (place, day) => usable(notes, place, day).map(n => n.id);
	assert.deepEqual(ids('dm', '2027-01-05'), ['n1', 'n2', 'n3'], 'the last day counts');
	assert.deepEqual(ids('dm', '2027-01-06'), ['n2', 'n3']);
	assert.deepEqual(ids('C1', '2026-12-22'), ['n2', 'n3']);
	assert.deepEqual(ids('C2', '2026-12-22'), ['n2']);
});

test('exec are told only what someone asked to share, while it holds', () => {
	const note = more => ({ id: 'n', kind: 'fact', place: 'dm', name: 'Ada', text: 'Away', ...more });
	assert.equal(sharedLines([note({ shared: true, until: '2027-01-05' }), note({ text: 'Private' }), note({ text: 'Private too', shared: false }), note({ shared: true, until: '2026-12-21' })], '2026-12-22'), 'Ada: Away (until 2027-01-05)');
	assert.equal(toKeep({ text: 'Away', kind: 'fact', share: true }, 'dm', '2026-12-22').shared, true);
	assert.equal(toKeep({ text: 'Away', kind: 'fact' }, 'dm', '2026-12-22').shared, false, 'private unless they ask');
	assert.equal(toKeep({ text: 'Short answers', kind: 'preference', share: true }, 'dm', '2026-12-22').shared, false);
});

test('a note is checked before it is kept', () => {
	assert.deepEqual(toKeep({ text: ' Away\nuntil then ', kind: 'fact', until: '2027-01-05' }, 'dm', '2026-12-22'), { text: 'Away until then', kind: 'fact', place: 'dm', until: '2027-01-05', shared: false });
	for (const wrong of [{ text: ' ' }, { text: 'x'.repeat(301) }, { text: 'Away', until: 'Jan 5' }, { text: 'Away', until: '2026-12-01' }]) assert.match(toKeep(wrong, 'dm', '2026-12-22'), /^Nothing is saved/);
});
