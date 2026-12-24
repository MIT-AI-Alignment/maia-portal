import assert from 'node:assert/strict';
import test from 'node:test';
import { seed } from '../src/lib/portal/seed.ts';
import { coming, dues, posterOf } from '../src/lib/portal/home.ts';
import { QUESTIONS } from '../src/lib/portal/rounds/welcome-2027.ts';
import { ROUNDS } from '../src/lib/portal/rounds.ts';
import { merge, world } from '../src/lib/server/portal/worlds.ts';
import { BIO_READ, PHOTO_ASKED, TOPICS_PICKED, aboutGaps, afterSetup, ending, roundAsked, roundLater, setupRound, setupSteps, roundOpens, setupFilled, stepsLeft, stillNew } from '../src/lib/portal/setup.ts';

const d = seed();
const someone = d.people.find(p => p.role === 'member');
const now = new Date('2027-02-09T15:00:00Z');
const ev = (id, start, extra = {}) => ({ id, title: id, start, audience: 'everyone', source: 'portal', ...extra });

const full = { ...someone, photo: 'https://example.org/me.jpg', year: 'PhD', bio: 'I work on evals.', course: '6-3', dietary: 'None' };

test('the next events are listed in time order with what is due between them', () => {
	const schedule = [ev('past', '2027-02-08T23:00:00Z'), ev('on now', '2027-02-09T14:30:00Z', { end: '2027-02-09T16:00:00Z' }), ev('tonight', '2027-02-10T00:00:00Z'), ev('thursday', '2027-02-12T00:00:00Z'), ev('far', '2027-03-20T00:00:00Z')];
	const dated = [{ at: '2027-02-11T04:59:00Z', text: 'Register', href: '/x', action: 'Go' }];
	const names = stops => stops.map(s => (s.kind === 'event' ? s.event.id : s.due.text));
	assert.deepEqual(names(coming(schedule, dated, now)), ['on now', 'tonight', 'Register', 'thursday', 'far']);
	assert.deepEqual(names(coming(schedule, [], now, 2)), ['on now', 'tonight']);
});

test('a notice with no deadline waits at Now', () => {
	const { now: atNow, dated } = dues(d, someone, [{ kind: 'review', text: 'Review', href: '/y', action: 'Review' }], false, now);
	assert.equal(atNow.length, 1);
	assert.equal(dated.length, 0);
});

test('a calendar is done only once confirmed', () => {
	const cal = [{ key: 'public', name: '[MAIA] Events', addUrl: 'https://calendar.google.com/' }];
	assert.equal(setupSteps(d, { ...someone, dismissed: [] }, cal).find(s => s.key === 'calendar-public').done, false);
	assert.equal(setupSteps(d, { ...someone, dismissed: ['calendar:public'] }, cal).find(s => s.key === 'calendar-public').done, true);
});

test('setup does not ask where invites go: they go to the sign-in address until changed in Account', () => {
	assert.ok(!setupSteps(d, { ...someone, dismissed: [] }, []).some(s => s.key === 'invites'));
});

test('About you is done once all of it is filled in and saved on the setup page', () => {
	const cal = [{ key: 'public', name: '[MAIA] Events', addUrl: 'https://calendar.google.com/' }];
	const about = person => setupSteps(d, { ...full, ...person }, cal).find(s => s.key === 'about').done;
	assert.equal(about({ dismissed: [] }), false);
	assert.equal(about({ dismissed: [BIO_READ] }), true);
	assert.deepEqual(aboutGaps({ ...full, year: '', course: '', dietary: 'peanut allergy', bio: ' ' }), ['year', 'course', 'dietary', 'bio']);
	assert.deepEqual(aboutGaps(full), []);
	for (const year of ['Bachelor\'s', 'MEng']) assert.deepEqual(aboutGaps({ ...full, year }), ['year']);
	for (const year of ['Bachelor\'s 2028', 'PhD', 'PhD 2028', 'Not at MIT']) assert.deepEqual(aboutGaps({ ...full, year }), []);
	for (const gap of [{ year: '' }, { course: '' }, { dietary: undefined }, { bio: '' }]) assert.equal(about({ ...gap, dismissed: [BIO_READ] }), false);
	// Whoever finished when only a bio and a major were asked for is not sent back.
	const held = person => stepsLeft(setupSteps(d, { ...full, ...person }, cal)).some(s => s.key === 'about');
	const earlier = { dietary: undefined, dismissed: [BIO_READ, 'calendar:public'] };
	assert.equal(held(earlier), false);
	assert.equal(about(earlier), false, 'but there is no check mark until all of it is filled in');
	assert.equal(held({ bio: '', dismissed: [BIO_READ, 'calendar:public'] }), true);
	assert.equal(held({ dietary: undefined, dismissed: [BIO_READ] }), true);
	assert.deepEqual(aboutGaps({ ...full, bio: 'Ask me about\nOutside of MAIA, I' }), ['bio'], 'the old template left as it was is not a bio');
});

test('a photo is required, wherever the portal can look for one', () => {
	const step = (person, slack = true) => setupSteps(d, { ...full, dismissed: [BIO_READ], ...person }, [], undefined, false, undefined, slack).find(s => s.key === 'photo');
	assert.deepEqual(stepsLeft([step({ photo: undefined })]).map(s => s.key), ['photo']);
	assert.equal(step({ photo: 'https://example.org/me.jpg' }), undefined);
	// Whoever was asked for one keeps the step, ticked, so the count never goes down.
	assert.equal(step({ photo: 'https://example.org/me.jpg', dismissed: [BIO_READ, PHOTO_ASKED] }).done, true);
	// The prototype has no Slack, nor does an example account without a stand-in.
	assert.deepEqual(stepsLeft([step({ photo: undefined }, false)]), []);
	assert.deepEqual(stepsLeft([step({ id: 'example-fellow', photo: undefined })]), []);
	assert.equal(stepsLeft([step({ id: 'example-newcomer', photo: undefined })]).length, 1);
	// Missing only a photo, someone who had finished is not asked for the forecasts too.
	assert.equal(stillNew(setupSteps(d, { ...full, photo: undefined, dismissed: [BIO_READ] }, [])), false);
});

test('whoever has a photo is not asked for one, unless they have just added it', () => {
	const step = keep => setupSteps(d, { ...someone, photo: 'https://example.org/me.jpg', dismissed: [] }, [], undefined, keep).find(s => s.key === 'photo');
	assert.equal(step(false), undefined);
	assert.equal(step(true).done, true);
});

test('topics are not asked for while they are off', () => {
	assert.ok(!setupSteps(d, { ...someone, dismissed: [] }, []).some(s => s.key === 'topics'));
});

test('once topics are on, everyone is asked for them once, and may pick none', () => {
	assert.ok(setupSteps({ ...d, features: [{ id: 'topics', on: true }] }, { ...someone, dismissed: [] }, []).some(s => s.key === 'topics'));
	assert.ok(!setupSteps({ ...d, features: [{ id: 'topics', on: false }] }, { ...someone, dismissed: [] }, []).some(s => s.key === 'topics'));
	const topics = person => setupSteps(d, { ...someone, ...person }, [], true).find(s => s.key === 'topics').done;
	assert.equal(topics({ interests: ['control'], dismissed: [] }), false);
	assert.equal(topics({ interests: [], dismissed: [TOPICS_PICKED] }), true);
});

test('the phone number is asked for but holds nobody on the setup page', () => {
	const ready = { ...full, phone: undefined, dismissed: [BIO_READ] };
	const steps = setupSteps(d, ready, []);
	assert.equal(steps.find(s => s.key === 'phone').done, false);
	assert.deepEqual(stepsLeft(steps), []);
	assert.deepEqual(stepsLeft(setupSteps(d, { ...ready, bio: '' }, [])).map(s => s.key), ['about']);
});

test('whoever is still setting up answers the open forecasting round too, until it closes', () => {
	const open = new Date(Date.parse(ROUNDS[0].closes) - 864e5), closed = new Date(Date.parse(ROUNDS[0].closes) + 1);
	const ready = { ...full, dismissed: [BIO_READ] };
	const answers = QUESTIONS.map(q => ({ questionId: q.id, personId: someone.id, p: 0.5, at: '' }));
	const step = (person, forecasts = [], now = open) => setupSteps({ questions: QUESTIONS, forecasts }, person, [], undefined, false, now).find(s => s.key === 'forecasts');
	const asked = { ...ready, dismissed: [...ready.dismissed, roundAsked(ROUNDS[0])] };
	// Finished before it was asked for: not sent back.
	assert.equal(step(ready), undefined);
	assert.equal(step({ ...ready, bio: '' }).done, false);
	// Nor when only topics, turned on later, are left.
	assert.deepEqual(stepsLeft(setupSteps({ questions: QUESTIONS, forecasts: [] }, ready, [], true, false, open)).map(s => s.key), ['topics']);
	// With the rest done it still holds them, until every question has an answer.
	assert.equal(step(asked).done, false);
	assert.equal(step(asked, answers.slice(1)).done, false);
	assert.equal(step(asked, answers).done, true);
	assert.equal(step(asked, answers.map(f => ({ ...f, personId: 'another' }))).done, false);
	assert.equal(step(asked, [], closed), undefined);
	// Whoever says they will finish later is let in, and can still go on with it here.
	const putOff = { ...asked, dismissed: [...asked.dismissed, roundLater(ROUNDS[0])] };
	assert.deepEqual(stepsLeft(setupSteps({ questions: QUESTIONS, forecasts: [] }, asked, [], false, false, open)).map(s => s.key), ['forecasts']);
	assert.deepEqual(stepsLeft(setupSteps({ questions: QUESTIONS, forecasts: [] }, putOff, [], false, false, open)), []);
	assert.equal(step(putOff).done, false);
	// It opens last, once nothing else is left.
	const opens = person => roundOpens(setupSteps({ questions: QUESTIONS, forecasts: [] }, person, [], false, false, open));
	assert.equal(opens(asked), true);
	assert.equal(opens({ ...asked, photo: undefined }), false);
	assert.equal(opens({ ...asked, bio: '' }), false);
	// The bar fills with each answer and each field, never goes back, and is full only when nothing holds them.
	const bar = (person, forecasts = [], parts) => setupFilled(setupSteps({ questions: QUESTIONS, forecasts }, person, [], false, false, open), parts);
	assert.equal(bar(asked), 0.5);
	assert.equal(bar(asked, answers.slice(5), { forecasts: 0.5 }), 0.75);
	assert.equal(bar({ ...asked, bio: '' }, [], { about: 0.5 }), 0.25);
	assert.equal(bar(putOff), 1);
	assert.equal(bar(putOff, answers), 1);
	assert.match(roundLater(ROUNDS[0]), /^[a-z]+:[\w-]{1,80}$/i);
	assert.equal(setupRound({ questions: QUESTIONS, forecasts: [] }, someone, closed), undefined);
	assert.match(roundAsked(ROUNDS[0]), /^[a-z]+:[\w-]{1,80}$/i);
});

test('example accounts have the round’s questions and nobody’s answers but their own', () => {
	const all = { ...d, questions: [...QUESTIONS, { ...QUESTIONS[0], id: 'asked', round: undefined, authorId: 'someone' }], forecasts: [{ questionId: QUESTIONS[0].id, personId: 'someone', p: 0.4, at: '' }] };
	const seen = world(all, true);
	assert.deepEqual(seen.questions.map(q => q.id), QUESTIONS.map(q => q.id));
	assert.deepEqual(seen.forecasts, []);
	const mine = { questionId: QUESTIONS[0].id, personId: 'example-newcomer', p: 0.6, at: '' };
	const after = merge(all, { ...seen, questions: [], forecasts: [mine] }, true);
	assert.deepEqual(after.questions, all.questions);
	assert.deepEqual(after.forecasts, [...all.forecasts, mine]);
});

test('only a new member is told they are confirmed, and everyone else is welcomed back', () => {
	const now = new Date('2026-12-23T17:00:00Z');
	const told = (person, at = now) => ending({ ...someone, confirmed: true, role: 'member', active: true, alum: undefined, history: undefined, terms: { member: ['Spring 2027'] }, ...person }, at);
	const back = { kind: 'back', soon: false };
	assert.deepEqual(told({}), { kind: 'new', soon: true });
	assert.deepEqual(told({}, new Date('2027-02-01T17:00:00Z')), { kind: 'new', soon: false });
	assert.deepEqual(told({}, new Date('2027-10-01T17:00:00Z')), back);
	// Members from before, and organizers who are members again.
	for (const terms of [undefined, { member: ['Fall 2026'] }, { member: ['Spring 2027', 'Fall 2026'] }, { member: ['Spring 2027'], organizer: ['Spring 2026'] }]) assert.deepEqual(told({ terms }), { kind: 'back', soon: true });
	for (const role of ['fellow', 'organizer', 'exec']) assert.deepEqual(told({ role }), back);
	assert.deepEqual(told({ active: false }), back);
	assert.deepEqual(told({ alum: true }), back);
	// Nor while an application of theirs is waiting or was only declined (view.ts).
	assert.deepEqual(told({ confirmed: undefined }), back);
	// A fellow is welcomed for the first time only in the term they join in.
	const fellow = { role: 'fellow', terms: undefined, joined: '2027-02-10' };
	assert.equal(told(fellow, new Date('2027-02-15T17:00:00Z')).kind, 'first');
	assert.equal(told({ ...fellow, history: [{ what: 'AISF fellow', when: 'Summer 2026' }] }, new Date('2027-02-15T17:00:00Z')).kind, 'back');
	assert.equal(told({ ...fellow, joined: '2026-09-28' }).kind, 'back');
});

test('everyone who has not finished is held, whatever their role, and a bio from old records is read over first', () => {
	for (const role of ['fellow', 'member', 'organizer', 'exec']) for (const active of [true, false])
		assert.deepEqual(stepsLeft(setupSteps(d, { ...full, role, active, dismissed: [] }, [])).map(s => s.key).slice(0, 1), ['about']);
});

test('setup goes on to the portal page someone was after, and nowhere else', () => {
	assert.equal(afterSetup('/portal/events/?tab=past'), '/portal/events/?tab=past');
	for (const next of [null, '', '/portal/setup/', 'https://example.com/portal/', '//example.com']) assert.equal(afterSetup(next), '/portal/');
});

test('the ticket puts the topic large and the kind of event small', () => {
	const event = (title, extra = {}) => ({ id: 'x', title, start: '2026-12-23', source: 'portal', ...extra });
	assert.deepEqual(posterOf(event('Member meeting: Scalable oversight')), { label: 'Member meeting', title: 'Scalable oversight' });
	assert.deepEqual(posterOf(event('Winter dinner', { kind: 'social' })), { label: 'Social', title: 'Winter dinner' });
	assert.deepEqual(posterOf(event('Fall social', { kind: 'social' })), { label: '', title: 'Fall social' });
});
