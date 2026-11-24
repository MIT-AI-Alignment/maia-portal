import assert from 'node:assert/strict';
import test from 'node:test';
import { brier, leaderboard, median, runningMean, scored } from '../src/lib/portal/brier.ts';

const questions = [
	{ id: 'a', outcome: true, resolvedAt: '2026-10-02' },
	{ id: 'b', outcome: false, resolvedAt: '2026-10-01' },
	{ id: 'open' }
];
const forecasts = [
	{ questionId: 'a', personId: 'x', p: 0.9 },
	{ questionId: 'b', personId: 'x', p: 0.2 },
	{ questionId: 'open', personId: 'x', p: 0.7 },
	{ questionId: 'a', personId: 'y', p: 0.5 },
	{ questionId: 'b', personId: 'y', p: 0.5 }
];

test('Brier score is squared error against the outcome', () => {
	assert.equal(brier(1, true), 0);
	assert.equal(brier(0.5, true), 0.25);
	assert.equal(brier(0.5, false), 0.25);
	assert.equal(brier(1, false), 1);
});

test('only resolved questions are scored, oldest resolution first', () => {
	const items = scored('x', questions, forecasts);
	assert.deepEqual(items.map(item => item.question.id), ['b', 'a']);
	assert.ok(Math.abs(items[0].score - 0.04) < 1e-12);
	assert.ok(Math.abs(items[1].score - 0.01) < 1e-12);
	const running = runningMean(items);
	assert.ok(Math.abs(running[1].value - 0.025) < 1e-12);
});

test('leaderboard ranks lower scores first and applies the minimum', () => {
	assert.deepEqual(leaderboard(['y', 'x'], questions, forecasts, 2).map(row => row.personId), ['x', 'y']);
	assert.deepEqual(leaderboard(['y', 'x'], questions, forecasts, 3), []);
});

test('median handles even, odd and empty lists', () => {
	assert.equal(median([0.2, 0.8, 0.4]), 0.4);
	assert.equal(median([0.2, 0.4]), 0.30000000000000004);
	assert.equal(median([]), undefined);
});

import { currentWeek, termOver, weekRange } from '../src/lib/portal/model.ts';

test('fellowship weeks run Wednesday to Tuesday across the November clock change', () => {
	assert.equal(weekRange(1).start.toISOString().slice(0, 10), '2026-09-30');
	assert.equal(weekRange(6).start.toISOString().slice(0, 10), '2026-11-04');
	assert.equal(weekRange(8).end.toISOString().slice(0, 10), '2026-11-24');
	assert.equal(currentWeek(new Date('2026-11-04T04:30:00Z')), 5); // 11:30 pm Eastern on Nov 3
	assert.equal(currentWeek(new Date('2026-11-04T05:30:00Z')), 6);
	assert.equal(termOver(new Date('2026-11-24T23:00:00-05:00')), false);
	assert.equal(termOver(new Date('2026-11-25T01:00:00-05:00')), true);
});

test('pairing covers everyone once and avoids repeat pairs when it can', async () => {
	const { pairUp, pairFellows } = await import('../src/lib/portal/pairing.ts');
	const ids = ['a', 'b', 'c', 'd', 'e'];
	let seed = 7;
	const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
	for (let run = 0; run < 50; run++) {
		const { pairs, unpaired } = pairUp(ids, [], random);
		assert.equal(pairs.length, 2);
		assert.equal(unpaired.length, 1);
		assert.deepEqual([...pairs.flat(), ...unpaired].sort(), ids);
	}
	for (let run = 0; run < 50; run++) {
		const { pairs } = pairUp(['a', 'b', 'c', 'd'], [['a', 'b'], ['c', 'd']], random);
		assert.ok(pairs.every(pair => pair.slice().sort().join('') !== 'ab' && pair.slice().sort().join('') !== 'cd'));
	}
	assert.deepEqual(
		pairFellows([{ id: 'G', facilitatorIds: ['x', 'y'] }], [{ id: 'f1', cohortId: 'G' }, { id: 'f2', cohortId: 'G' }, { id: 'f3', cohortId: 'G' }, { id: 'z', cohortId: 'U' }]),
		[['x', 'f1'], ['y', 'f2'], ['x', 'f3']]
	);
});

// --- Actions and what each role is sent ------------------------------------------

const { ACTIONS, ids } = await import('../src/lib/portal/actions.ts');
const { view } = await import('../src/lib/server/portal/view.ts');
const { seed } = await import('../src/lib/portal/seed.ts');

const world = seed();
const as = role => world.people.find(p => p.role === role);
const ctx = (me, d = world) => ({ d, me, uid: ids('testtest'), now: () => '2026-11-24T12:00:00.000Z' });

test('actions refuse people without the permission', () => {
	const fellow = as('fellow');
	const member = as('member');
	const organizer = world.people.find(p => p.role === 'organizer');
	assert.equal(ACTIONS.setRole(ctx(organizer), fellow.id, 'exec'), undefined);
	assert.equal(ACTIONS.setRole(ctx(fellow), fellow.id, 'exec'), undefined);
	assert.equal(ACTIONS.setCard(ctx(organizer), organizer.id, 'active'), undefined);
	assert.equal(ACTIONS.setDecision(ctx(organizer), world.applications[0].id, 'Accept'), undefined);
	assert.equal(ACTIONS.setRegister(ctx(member), fellow.id, 1, 'present'), undefined);
	assert.equal(ACTIONS.runPairing(ctx(organizer), 'members'), undefined);
	assert.equal(ACTIONS.addPost(ctx(fellow), 'Title', 'Body'), undefined);
	assert.equal(ACTIONS.addJob(ctx(member), { title: 'Job', description: '', area: 'Events', leadIds: [member.id], contactId: member.id }), undefined);
	assert.equal(ACTIONS.resolveQuestion(ctx(member), world.questions.at(-1).id, true), undefined);
	// The same calls go through for someone allowed to make them.
	assert.equal(ACTIONS.setRole(ctx(as('exec')), member.id, 'organizer').people.find(p => p.id === member.id).role, 'organizer');
});

test('actions reject malformed input instead of storing it', () => {
	const member = as('member');
	const comment = world.comments[0];
	assert.equal(ACTIONS.vote(ctx(member), comment.id, 50), undefined);
	assert.equal(ACTIONS.react(ctx(member), comment.id, '__proto__'), undefined);
	assert.equal(ACTIONS.setRole(ctx(as('exec')), member.id, 'owner'), undefined);
	assert.equal(ACTIONS.addComment(ctx(member), 'no-such-post', 'Hello'), undefined);
	const posted = ACTIONS.addPost(ctx(member), 'Title', 'Body', 'javascript:alert(1)');
	assert.equal(posted.posts[0].source, undefined);
	// A weekly form is always filed under the fellow's own cohort.
	const fellow = as('fellow');
	const filed = ACTIONS.submitWeeklyForm(ctx(fellow), { week: 8, cohortId: 'someone-elses', session: 5, readings: 5, facilitation: 5, takeaway: 'x', improve: '' });
	assert.equal(filed.forms.at(-1).cohortId, fellow.cohortId);
	assert.equal(ACTIONS.submitWeeklyForm(ctx(fellow), { week: 8, session: 99, readings: 5, facilitation: 5, takeaway: '', improve: '' }), undefined);
});

test('a fellow is not sent what only organizers and execs may see', () => {
	const fellow = as('fellow');
	const seen = view(world, fellow);
	assert.equal(seen.applications.length, 0);
	assert.equal(seen.jobs.length, 0);
	assert.ok(seen.forms.every(f => f.personId === fellow.id));
	assert.ok(seen.register.every(r => r.personId === fellow.id));
	assert.ok(seen.switches.every(s => s.personId === fellow.id));
	assert.ok(seen.meetings.every(m => m.a === fellow.id || m.b === fellow.id));
	assert.ok(seen.events.every(e => e.audience !== 'members' && e.audience !== 'organizers'));
	assert.ok(seen.people.every(p => p.id === fellow.id || p.card === undefined));
	const facilitators = world.cohorts.find(c => c.id === fellow.cohortId).facilitatorIds;
	assert.ok(seen.people.every(p => p.id === fellow.id || facilitators.includes(p.id) || p.email === ''));
});

test('organizers get ratings but not what fellows wrote; execs get everything', () => {
	const organizer = world.people.find(p => p.role === 'organizer');
	const seen = view(world, organizer);
	assert.equal(seen.forms.length, world.forms.length);
	assert.ok(seen.forms.every(f => f.personId === organizer.id || (f.takeaway === '' && f.improve === '')));
	assert.equal(seen.applications.length, 0);
	assert.ok(seen.people.every(p => p.id === organizer.id || p.card === undefined));
	assert.deepEqual(view(world, as('exec')).applications, world.applications);
});
