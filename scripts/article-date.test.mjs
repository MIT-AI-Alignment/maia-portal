// The day an article was published (src/lib/portal/articleDate.ts), and that a post keeps it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, ids } from '../src/lib/portal/actions.ts';
import { articleDate, publishedDay } from '../src/lib/portal/articleDate.ts';
import { seed } from '../src/lib/portal/seed.ts';

const now = new Date('2026-12-22T12:00:00Z');
test('read from the page, the surest place first', () => {
	assert.equal(articleDate(`<time datetime="2026-01-01"></time><meta content='2026-11-22T21:00:00-08:00' property='article:published_time'>`, '', now), '2026-11-22');
	assert.equal(articleDate('<meta name="citation_date" content="2017/06/12">', '', now), '2017-06-12');
	assert.equal(articleDate('<script type="application/ld+json">{"datePublished": "2025-03-04T10:00:00Z"}</script>', '', now), '2025-03-04');
	assert.equal(articleDate('<time class="x" datetime="2024-02-29">Feb 29</time>', '', now), '2024-02-29');
	const others = '<time datetime="2026-12-21"></time><time datetime="2026-12-18"></time>';
	assert.equal(articleDate(`<p>November 22, 2026</p><h1>Title</h1>${'<p>Words</p>'.repeat(400)}${others}`, '', now), '2026-11-22', 'not the dates of other articles');
	assert.equal(articleDate(others, '', now), undefined);
	assert.equal(articleDate('<p>Hello</p>', 'https://a.com/2026/12/05/title', now), '2026-12-05');
	assert.equal(articleDate('<p>Hello</p>', 'https://a.com/title', now), undefined);
});
test('only a real day that has come', () => {
	assert.equal(publishedDay('November 22, 2026', now), '2026-11-22');
	for (const bad of ['2026-02-31', '2027-03-01', 'soon', '', undefined, 20261122, '<b>']) assert.equal(publishedDay(bad, now), undefined);
});
test('a post keeps the date with its link, and only a date', () => {
	const d = seed(), me = d.people.find(p => p.role === 'organizer');
	const post = (...args) => ACTIONS.addPost({ d, me, uid: ids('n'), now: () => now.toISOString() }, 'T', 'Words', ...args).posts[0];
	assert.equal(post('https://a.com/x', '2026-11-22').source.date, '2026-11-22');
	assert.ok(!('date' in post('https://a.com/x', 'soon').source));
	assert.equal(post(null, '2026-11-22').source, undefined);
});
