import assert from 'node:assert/strict';
import test from 'node:test';
import { ROUNDS, answerOf, dayNumberOf, entrants, placeOf, points, progress, roundBoard, roundsDue, sealed, show, valueAt } from '../src/lib/portal/rounds.ts';
import { QUESTIONS_2027 } from '../src/lib/portal/rounds/2027.ts';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { dues } from '../src/lib/portal/home.ts';
import { notOpen } from '../src/lib/portal/opening.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { view } from '../src/lib/server/portal/view.ts';

const linear = { kind: 'number', min: 0, max: 100 };
const yes = { id: 'y', round: '2027', outcome: true, resolvedAt: '2027-03-01' };
const number = { id: 'n', round: '2027', ask: linear, answer: 50, resolvedAt: '2027-06-01' };

test('a question is worth 0 to 100 whatever its kind, and knowing nothing averages 75', () => {
	assert.equal(points(yes, { p: 0.5 }), 75);
	assert.equal(Math.round(points(yes, { p: 0.9 })), 99);
	assert.equal(Math.round(points({ ...yes, outcome: false }, { p: 0.9 })), 19);
	assert.equal(points(number, { p: 50, low: 50, high: 50 }), 100);
	let total = 0;
	for (let answer = 0; answer <= 100; answer++) total += points({ ...number, answer }, { p: 50, low: 10, high: 90 });
	assert.ok(Math.abs(total / 101 - 75) < 1, String(total / 101));
	assert.equal(points({ ...number, answer: 100 }, { p: 0, low: 0, high: 0 }), 0);
});

test('stating the range you believe scores best', () => {
	// The truth is even over 20 to 80, so the honest range is 26 to 74.
	const average = (low, p, high) => { let sum = 0; for (let i = 0; i <= 600; i++) sum += points({ ...number, answer: 20 + i / 10 }, { p, low, high }); return sum / 601; };
	const honest = average(26, 50, 74);
	for (const [low, p, high] of [[45, 50, 55], [0, 50, 100], [26, 40, 74], [26, 50, 60]]) assert.ok(average(low, p, high) < honest);
});

test('answers past the end of a scale count as the end, and scales read back', () => {
	assert.equal(points({ ...number, answer: 400 }, { p: 100, low: 100, high: 100 }), 100);
	for (const q of QUESTIONS_2027.filter(q => q.ask)) {
		assert.ok(q.ask.min < q.ask.max && (!q.ask.log || q.ask.min > 0), q.id);
		assert.equal(valueAt(q.ask, 0), q.ask.min);
		assert.equal(valueAt(q.ask, 1), q.ask.max);
		const middle = valueAt(q.ask, 0.5);
		assert.ok(Math.abs(placeOf(q.ask, middle) - 0.5) < 0.13, q.id);
	}
	const ipo = QUESTIONS_2027.find(q => q.id === '2027-openai-ipo');
	assert.equal(show(ipo.ask, dayNumberOf('2027-04-12')), 'Apr 12');
	assert.equal(show(ipo.ask, ipo.ask.max), 'Not in 2027');
	assert.equal(answerOf({ ...ipo, answer: dayNumberOf('2027-04-12') }), 'Apr 12');
	assert.equal(new Set(QUESTIONS_2027.map(q => q.id)).size, QUESTIONS_2027.length);
});

test('the board ranks only people who answered everything, and remembers where they stood', () => {
	const f = (personId, questionId, p, low = p, high = p) => ({ personId, questionId, p, low, high });
	const forecasts = [f('a', 'y', 0.9), f('a', 'n', 0), f('b', 'y', 0.6), f('b', 'n', 50), f('easy', 'y', 0.99)];
	assert.deepEqual(entrants('2027', [yes, number], forecasts), ['a', 'b']);
	const board = roundBoard('2027', [yes, number], forecasts);
	assert.deepEqual(board.map(row => [row.personId, row.rank, row.before.rank]), [['b', 1, 2], ['a', 2, 1]]);
	assert.deepEqual(roundBoard('2027', [yes, { ...number, answer: undefined, resolvedAt: undefined }], forecasts)[0].each[1], undefined);
});

test('answering, hiding others until it closes, and settling', () => {
	const d = seed(), member = d.people.find(p => p.role === 'member'), exec = d.people.find(p => p.role === 'exec');
	const at = now => (me, data = d) => ({ d: data, me, uid: () => 'x', now: () => now });
	const open = at('2026-12-23T12:00:00.000Z'), late = at('2027-01-09T12:00:00.000Z');
	const q = d.questions.find(one => one.id === '2027-aisf');
	assert.equal(ACTIONS.placeForecast(open(member), q.id, 400), undefined);
	const placed = ACTIONS.placeForecast(open(member), q.id, 5000, 300, 200).forecasts.at(-1);
	assert.deepEqual([placed.low, placed.p, placed.high], [300, 1200, 1200]);
	assert.equal(typeof ACTIONS.placeForecast(late(member), q.id, 400, 300, 500), 'string');

	const hidden = sealed(d.questions, d.forecasts, member.id, Date.parse('2026-12-23')).filter(f => f.questionId === q.id);
	assert.ok(hidden.some(f => f.sealed) && hidden.every(f => f.personId === member.id || (f.p === 0 && f.low === undefined && f.high === undefined)));
	assert.ok(sealed(d.questions, d.forecasts, member.id, Date.parse('2027-01-09')).every(f => !f.sealed));
	assert.equal(view(d, member).forecasts.length, d.forecasts.length);

	assert.equal(ACTIONS.resolveQuestion(late(member), q.id, 380), undefined);
	assert.equal(ACTIONS.resolveQuestion(late(exec), q.id, true), undefined);
	const done = ACTIONS.resolveQuestion(late(exec), q.id, 380);
	assert.equal(done.questions.find(one => one.id === q.id).answer, 380);
	assert.equal(ACTIONS.placeForecast(open(member, done), q.id, 400, 300, 500), undefined);
	const back = ACTIONS.resolveQuestion(late(exec, done), q.id, null).questions.find(one => one.id === q.id);
	assert.equal(back.answer, undefined);
	assert.equal(back.resolvedAt, undefined);

	const round = { id: '2027', name: '2027', closes: q.closes };
	assert.equal(progress(d, exec, round, new Date('2027-01-09')), undefined);
	assert.equal(roundsDue(d, exec, new Date('2026-12-23')).length, 1);
	assert.equal(roundsDue({ ...d, forecasts: [] }, exec, new Date('2027-01-09')).length, 0);
});

test('fellows and members have the rounds, and the rest of the forum stays closed to them', () => {
	const one = role => seed().people.find(p => p.role === role);
	for (const role of ['fellow', 'member'].map(one)) {
		assert.ok(!notOpen(role, '/portal/forum/') && !notOpen(role, '/portal/forum'));
		for (const path of ['/portal/forum/some-post/', '/portal/people/', '/portal/meet/']) assert.ok(notOpen(role, path), `${role.role} ${path}`);
	}
	for (const path of ['/portal/forum/some-post/', '/portal/people/']) assert.ok(!notOpen(one('organizer'), path));
	const d = { ...seed(), forecasts: [] };
	const now = new Date(Date.parse(ROUNDS[0].closes) - 864e5);
	const person = d.people.find(p => p.role === 'fellow');
	const { now: undated, dated } = dues(d, person, [], false, now);
	assert.deepEqual([...undated, ...dated].map(item => item.action), ['Forecast']);
});
