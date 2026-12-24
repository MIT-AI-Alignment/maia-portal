import assert from 'node:assert/strict';
import test from 'node:test';
import { ROUNDS, answerOf, dayNumberOf, entrants, inRound, placeOf, points, progress, roundBoard, roundsDue, sealed, show, valueAt } from '../src/lib/portal/rounds.ts';
import { LINKS, QUESTIONS, SOURCES } from '../src/lib/portal/rounds/welcome-2027.ts';
import { density, scoreChance, scoreRange, signed } from '../src/lib/portal/scoring.ts';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { dues } from '../src/lib/portal/home.ts';
import { notOpen, postsOpen, withoutLoose } from '../src/lib/portal/opening.ts';
import { FORMULAS } from '../src/lib/portal/formulas.ts';
import { text as typeset } from './formulas.mjs';
import { seed } from '../src/lib/portal/seed.ts';
import { view } from '../src/lib/server/portal/view.ts';

const linear = { kind: 'number', min: 0, max: 100 };
const yes = { id: 'y', round: '2027', outcome: true, resolvedAt: '2027-03-01' };
const number = { id: 'n', round: '2027', ask: linear, answer: 50, resolvedAt: '2027-06-01' };

const places = [[0.1, 0.5, 0.9], [0.3, 0.5, 0.7], [0.2, 0.25, 0.6], [0.4, 0.4, 0.8], [0.02, 0.3, 0.6], [0.6, 0.6, 0.75], [0.3, 0.8, 0.95]];
const every = Array.from({ length: 2001 }, (_, i) => i / 2000);

test('the default earns exactly 0, and a question earns 10 at most', () => {
	assert.equal(points(yes, { p: 0.5 }), 0);
	assert.equal(points(yes, { p: 1 }), 10);
	assert.equal(points({ ...yes, outcome: false }, { p: 1 }), -30);
	for (const x of every) assert.ok(Math.abs(scoreRange(0.1, 0.5, 0.9, x)) < 1e-6, String(x));
	for (const set of [...places, [0.5, 0.5, 0.5], [0, 0, 0], [1, 1, 1], [0, 0.05, 0.05]]) for (const x of every) {
		const s = scoreRange(...set, x);
		assert.ok(s <= 10 && s >= -20 - 1e-9, `${set} at ${x}: ${s}`);
	}
	assert.ok(points(number, { p: 50, low: 40, high: 60 }) > 5);
	assert.ok(points({ ...number, answer: 95 }, { p: 50, low: 40, high: 60 }) < -15);
	assert.deepEqual([3.44, -12, 0, -0.01].map(signed), ['+3.4', '−12.0', '0.0', '0.0']);
});

test('an answer is a smooth bell with 80% of it in the interval, wider on the side where the interval is', () => {
	for (const set of [[0.1, 0.5, 0.9], [0.3, 0.5, 0.7], [0.2, 0.3, 0.6], [0.33, 0.42, 0.55], [0.2, 0.55, 0.75], [0.5, 0.75, 0.9], [0.3, 0.5, 1], [0, 0.1, 0.4]]) {
		const between = (from, to) => every.slice(1).reduce((sum, x) => (x > from + 1e-9 && x <= to + 1e-9 ? sum + density(...set, x - 1 / 4000) / 2000 : sum), 0);
		const [low, median, high] = set;
		assert.ok(Math.abs(between(0, 1) - 1) < 0.001 && Math.abs(between(low, high) - 0.8) < 0.01, `${set}: ${between(low, high)}`);
		assert.ok((between(low, median) - between(median, high)) * (2 * median - low - high) >= -1e-3, String(set));
		for (let i = 1; i < every.length; i++) assert.ok(Math.abs(scoreRange(...set, every[i]) - scoreRange(...set, every[i - 1])) < 0.6, `${set} at ${every[i]}`);
	}
	// Moving a handle never makes the score jump, through an even answer and through one narrower than is scored.
	for (let low = 0; low < 0.499; low += 0.0005) assert.ok(Math.abs(scoreRange(low, 0.5, 0.8, 0.45) - scoreRange(low + 0.0005, 0.5, 0.8, 0.45)) < 0.3, String(low));
	for (let high = 0.501; high < 1; high += 0.0005) assert.ok(Math.abs(scoreRange(0.3, 0.5, high, 0.6) - scoreRange(0.3, 0.5, high + 0.0005, 0.6)) < 0.3, String(high));
});

test('every answer gives a curve with one peak, at the median', () => {
	const steps = Array.from({ length: 26 }, (_, i) => i / 25), fine = every.filter((_, i) => i % 5 === 0);
	for (const m of steps) for (const l of steps.filter(x => x <= m)) for (const h of steps.filter(x => x >= m)) {
		let last = 0, falling = false;
		const peak = density(l, m, h, m);
		for (const x of fine) {
			const f = density(l, m, h, x);
			assert.ok(Number.isFinite(f) && f >= 0.01 - 1e-12, `${[l, m, h]} at ${x}: ${f}`);
			assert.ok(f <= peak + 1e-9, `${[l, m, h]} is higher at ${x} than at the median`);
			if (f < last - 1e-9) falling = true;
			else assert.ok(!falling || f <= last + 1e-9, `${[l, m, h]} turns up again at ${x}`);
			last = f;
		}
	}
});

test('stating what you believe scores best on average', () => {
	const belief = [0.3, 0.45, 0.7];
	const average = said => every.reduce((sum, x) => sum + density(...belief, x) * scoreRange(...said, x), 0) / every.length;
	const honest = average(belief);
	assert.ok(honest > 0);
	for (const said of [[0.4, 0.45, 0.5], [0.1, 0.45, 0.9], [0.3, 0.6, 0.7], [0.2, 0.35, 0.6], [0.1, 0.5, 0.9]]) assert.ok(average(said) < honest, String(said));
	const chance = p => 0.7 * scoreChance(p, true) + 0.3 * scoreChance(p, false);
	for (const p of [0.5, 0.6, 0.8, 0.99]) assert.ok(chance(p) < chance(0.7));
});

test('answers past the end of a scale count as the end, and scales read back', () => {
	assert.equal(points({ ...number, answer: 400 }, { p: 100, low: 100, high: 100 }), points({ ...number, answer: 100 }, { p: 100, low: 100, high: 100 }));
	assert.ok(points({ ...number, answer: 400 }, { p: 100, low: 100, high: 100 }) > 6);
	for (const q of QUESTIONS.filter(q => q.ask)) {
		assert.ok(q.ask.min < q.ask.max && (!q.ask.log || q.ask.min > 0), q.id);
		assert.equal(valueAt(q.ask, 0), q.ask.min);
		assert.equal(valueAt(q.ask, 1), q.ask.max);
		const middle = valueAt(q.ask, 0.5);
		assert.ok(Math.abs(placeOf(q.ask, middle) - 0.5) < 0.13, q.id);
	}
	const ipo = { ask: { kind: 'date', min: dayNumberOf('2027-01-08'), max: dayNumberOf('2028-01-01'), over: 'Not in 2027' } };
	assert.equal(show(ipo.ask, dayNumberOf('2027-04-12')), 'Apr 12');
	assert.equal(show(ipo.ask, ipo.ask.max), 'Not in 2027');
	assert.equal(answerOf({ ...ipo, answer: dayNumberOf('2027-04-12') }), 'Apr 12');
	assert.equal(QUESTIONS.length, 10);
	assert.ok(QUESTIONS.every(q => q.settles === '2027-03-31' && q.closes === ROUNDS[0].closes && q.round === ROUNDS[0].id));
	assert.equal(new Set(QUESTIONS.map(q => q.id)).size, QUESTIONS.length);
	assert.deepEqual(inRound([...QUESTIONS].reverse(), ROUNDS[0].id).map(q => q.id), QUESTIONS.map(q => q.id), 'the order of the file, whatever the database gives');
	assert.ok(QUESTIONS.every(q => SOURCES[q.id]?.length && SOURCES[q.id].every(([name, url]) => name && url.startsWith('https://')) && !('sources' in q) && !('links' in q)));
	for (const q of QUESTIONS) for (const [words, url] of LINKS[q.id]) assert.ok(`${q.detail}\n${q.today}`.includes(words) && url.startsWith('https://'), `${q.id}: ${words}`);
});

test('the board ranks only people who answered everything, once every answer is in, and nobody is sent what others said', () => {
	const f = (personId, questionId, p, low = p, high = p) => ({ personId, questionId, p, low, high, at: '2026-12-23' });
	const forecasts = [f('a', 'y', 0.9), f('a', 'n', 0), f('b', 'y', 0.6), f('b', 'n', 50), f('easy', 'y', 0.99)];
	const questions = [yes, number], part = [yes, { ...number, answer: undefined, resolvedAt: undefined }];
	assert.deepEqual(entrants('2027', questions, forecasts), ['a', 'b']);
	const board = roundBoard('2027', questions, forecasts);
	assert.deepEqual(board.map(row => [row.personId, row.rank]), [['b', 1], ['a', 2]]);
	assert.deepEqual(roundBoard('2027', part, forecasts), [], 'no totals to work an answer out from');
	for (const me of ['a', 'b', 'easy', 'reader', '']) {
		const sent = sealed(questions, forecasts, me);
		assert.deepEqual(roundBoard('2027', questions, sent), board, `the same board for ${me}`);
		assert.deepEqual(sent.filter(one => one.personId === me), forecasts.filter(one => one.personId === me));
		for (const list of [sent, sealed(part, forecasts, me), sealed([{ ...yes, round: undefined }], forecasts, me)])
			for (const one of list.filter(one => one.personId !== me)) assert.deepEqual([one.p, one.low, one.high, one.at, one.sealed], [0, undefined, undefined, '', true]);
		assert.ok(sealed(part, forecasts, me).every(one => one.total === undefined));
	}
});

test('answering, hiding others until the answer is known, and settling', () => {
	const d = seed(), member = d.people.find(p => p.role === 'member'), exec = d.people.find(p => p.role === 'exec');
	const at = now => (me, data = d) => ({ d: data, me, uid: () => 'x', now: () => now });
	const open = at('2026-12-23T12:00:00.000Z'), late = at('2027-01-17T12:00:00.000Z');
	const q = d.questions.find(one => one.id === 'w27-metr');
	assert.equal(ACTIONS.placeForecast(open(member), q.id, 400), undefined);
	const placed = ACTIONS.placeForecast(open(member), q.id, 5000, 300, 200).forecasts.at(-1);
	assert.deepEqual([placed.low, placed.p, placed.high], [300, 640, 640]);
	assert.equal(typeof ACTIONS.placeForecast(late(member), q.id, 400, 300, 500), 'string');
	assert.equal(ACTIONS.placeForecast(at('2027-01-14T12:00:00.000Z')(member, { ...d, forecasts: [...d.forecasts, placed] }), q.id, 50, 40, 60).forecasts.at(-1).p, 50, 'changed later');

	const hidden = sealed(d.questions, d.forecasts, member.id).filter(f => f.questionId === q.id);
	assert.ok(hidden.some(f => f.sealed) && hidden.every(f => f.personId === member.id || (f.p === 0 && f.low === undefined && f.high === undefined)));
	assert.equal(view(d, member).forecasts.length, d.forecasts.length);

	assert.equal(ACTIONS.resolveQuestion(late(member), q.id, 380), undefined);
	assert.equal(ACTIONS.resolveQuestion(late(exec), q.id, true), undefined);
	const done = ACTIONS.resolveQuestion(late(exec), q.id, 380);
	assert.equal(done.questions.find(one => one.id === q.id).answer, 380);
	assert.ok(sealed(done.questions, d.forecasts, member.id).every(f => f.personId === member.id || f.sealed), 'hidden after it has its answer too');
	assert.ok(view(d, exec).forecasts.every(f => f.personId === exec.id || f.sealed), 'hidden from exec');
	const real = { ...member, id: 'someone' }, own = { questionId: q.id, personId: 'someone', p: 60, low: 40, high: 90, at: '2026-12-23' };
	assert.ok(view({ ...d, people: [...d.people, real], forecasts: [...d.forecasts, own] }, real, true).forecasts.every(f => f.sealed), 'hidden from someone looking through their account');
	assert.equal(ACTIONS.placeForecast(open(member, done), q.id, 400, 300, 500), undefined);
	const back = ACTIONS.resolveQuestion(late(exec, done), q.id, null).questions.find(one => one.id === q.id);
	assert.equal(back.answer, undefined);
	assert.equal(back.resolvedAt, undefined);

	const round = ROUNDS[0];
	assert.equal(progress(d, exec, round, new Date('2027-01-17')), undefined);
	assert.deepEqual(roundsDue(d, exec, new Date('2027-01-14')).map(due => [due.at, due.note]), [['', 'Closes sometime in January (TBA)']]);
	assert.equal(roundsDue({ ...d, forecasts: [] }, exec, new Date('2027-01-17')).length, 0);
});

test('everyone has the rounds, and posts and polls are open to exec alone', () => {
	const one = role => seed().people.find(p => p.role === role);
	for (const role of ['fellow', 'member'].map(one)) {
		assert.ok(!notOpen(role, '/portal/forum/') && !notOpen(role, '/portal/forum'));
		for (const path of ['/portal/forum/some-post/', '/portal/people/', '/portal/meet/']) assert.ok(notOpen(role, path), `${role.role} ${path}`);
	}
	for (const role of ['organizer', 'exec'].map(one)) assert.ok(!notOpen(role, '/portal/forum/') && !notOpen(role, '/portal/people/'));
	assert.ok(notOpen(one('organizer'), '/portal/forum/some-post/') && !notOpen(one('exec'), '/portal/forum/some-post/'));
	assert.deepEqual(['fellow', 'member', 'organizer', 'exec'].map(role => postsOpen(one(role))), [false, false, false, true]);
	assert.ok(withoutLoose(seed()).questions.every(q => q.round));
	const d = { ...seed(), forecasts: [] };
	const now = new Date(Date.parse(ROUNDS[0].closes) - 864e5);
	const person = d.people.find(p => p.role === 'fellow');
	const { now: undated, dated } = dues(d, person, [], false, now);
	assert.deepEqual([...undated, ...dated].map(item => item.action), ['Forecast']);
});

test('everyone can heart a set and each of its questions, and everyone sees who did', () => {
	const d = { ...seed(), hearts: {} };
	const [fellow, exec] = ['fellow', 'exec'].map(role => d.people.find(p => p.role === role));
	for (const key of [`round:${ROUNDS[0].id}`, `question:${QUESTIONS[0].id}`]) {
		const once = ACTIONS.heart({ d, me: fellow }, key);
		assert.deepEqual(view(once, exec).hearts[key], [fellow.id]);
		assert.deepEqual(view(ACTIONS.heart({ d, me: exec }, key), fellow).hearts[key], [exec.id]);
		assert.deepEqual(ACTIONS.heart({ d: once, me: fellow }, key).hearts[key], []);
	}
	assert.equal(ACTIONS.heart({ d, me: exec }, 'round:nope'), undefined);
});

test('the formulas on the page are the ones in the script', () => assert.ok(typeset.endsWith(`export const FORMULAS = ${JSON.stringify(FORMULAS, null, '\t')};\n`)));

test('the name of whoever curated a set opens their profile, for everyone who can sign in', () => {
	const d = seed(), { id } = ROUNDS[0].by;
	const david = { id, name: 'Curator', role: 'exec', bio: 'A bio', phone: '1', email: 'x@mit.edu', year: '', course: '', joined: '2025-01-01' };
	const all = { ...d, people: [...d.people, david] };
	const seen = (me, looking) => view({ ...all, people: [...all.people, me] }, me, looking).people.find(p => p.id === id);
	const base = d.people.find(p => p.role === 'member');
	for (const role of ['fellow', 'member', 'organizer']) for (const active of [true, false]) {
		const real = seen({ ...base, id: `real-${role}`, role, active });
		assert.deepEqual([real.bio, real.unlisted], ['A bio', undefined], role);
		const example = { ...base, id: 'example-x', role, active };
		assert.deepEqual([seen(example, true).bio, seen(example, true).unlisted], ['A bio', true], 'through View as');
		assert.equal(seen(example, false), undefined, 'not with the shared example password');
	}
	assert.equal(seen({ ...base, id: 'example-x' }, true).phone, undefined);
});
