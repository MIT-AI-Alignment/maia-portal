import assert from 'node:assert/strict';
import test from 'node:test';
import { demo } from '../src/lib/portal/demo.ts';
import { seed } from '../src/lib/portal/seed.ts';
import { checkedKey, notices, unchecked } from '../src/lib/portal/notices.ts';
import { ranIn, semesters } from '../src/lib/portal/history.ts';
import { ACTIONS } from '../src/lib/portal/actions.ts';

test('the demo has no made-up posts, polls or forecasts, and keeps what was written in it', () => {
	for (const d of [demo(), demo(seed())]) {
		for (const name of ['posts', 'comments', 'annotations', 'polls', 'forecasts']) assert.equal(d[name].length, 0, name);
		assert.ok(d.questions.length && d.questions.every(q => q.round), 'the rounds stay');
		assert.ok(d.projects.length && d.people.length);
	}
	const saved = seed();
	const post = { ...saved.posts[0], id: 'mine' }, forecast = { questionId: saved.questions.find(q => q.round).id, personId: 'praman', p: 0.123, at: '2026-12-23' };
	const back = demo({ ...saved, posts: [post, ...saved.posts], forecasts: [...saved.forecasts, forecast] });
	assert.deepEqual(back.posts, [post]);
	assert.deepEqual(back.forecasts, [forecast]);
});

test('checking a notice takes its bubble away and leaves it listed, until it says something new', () => {
	const now = new Date('2026-12-22T12:00:00Z');
	const d = seed();
	const me = d.people.find(p => p.role === 'exec' && notices(d, p, now).length);
	const list = notices(d, me, now);
	assert.equal(new Set(list.map(checkedKey)).size, list.length);
	assert.ok(list.every(item => unchecked(me, item)));
	const after = ACTIONS.checkNotice({ d, me, now: now.toISOString() }, checkedKey(list[0]));
	const then = after.people.find(p => p.id === me.id);
	assert.equal(unchecked(then, list[0]), false);
	assert.equal(notices(after, then, now).length, list.length);
	assert.ok(unchecked(then, { ...list[0], text: list[0].text + ' again' }));
	assert.equal(ACTIONS.checkNotice({ d, me, now: now.toISOString() }, 'guide:home'), undefined);
	// Checking many never pushes out what else is kept there.
	const full = { ...me, dismissed: ['guide:home', ...Array.from({ length: 80 }, (_, i) => `seen:${i}-a`)] };
	const kept = ACTIONS.checkNotice({ d: { ...d, people: [full] }, me: full, now: now.toISOString() }, checkedKey(list[0])).people[0].dismissed;
	assert.equal(kept.length, 81);
	assert.ok(kept.includes('guide:home'));
});

test('an archived project says which semesters it ran in, as typed or from its logged work', () => {
	const entry = (date, hours, more = {}) => ({ id: date, authorId: 'x', date, hours, text: '', at: date, ...more });
	const project = { ...seed().projects[0], createdAt: '2026-12-01', facts: undefined, pulse: [], log: [entry('2026-03-02', 2), entry('2025-10-01', 1), entry('2026-11-01', 0, { status: 'left' })] };
	assert.equal(ranIn(project), "FA25, SP26");
	assert.equal(ranIn({ ...project, log: [] }), '');
	const d = { ...seed(), projects: [project] }, me = d.people.find(p => p.role === 'exec'), ctx = { d, me, now: '2026-12-22T12:00:00Z' };
	const set = ACTIONS.setProjectFacts(ctx, project.id, { ran: "SP25" });
	assert.equal(ranIn(set.projects[0]), "SP25");
	const kept = ACTIONS.setProjectFacts({ ...ctx, d: set }, project.id, {});
	assert.equal(kept === undefined ? "SP25" : ranIn(kept.projects[0]), "SP25", 'saving the rest leaves it');
	assert.equal(semesters({ ...project, facts: { ran: 'Fall 2026, SP27' }, status: 'active' }), 'FA26, SP27');
	assert.equal(semesters({ ...project, status: 'active' }), '', 'an active project says only what its leads typed');
});
