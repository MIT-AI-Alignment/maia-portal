import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS } from '../src/lib/portal/actions.ts';
import { articleKey, originalPost } from '../src/lib/portal/sameArticle.ts';
import { seed } from '../src/lib/portal/seed.ts';

test('links to one article match, and links to different ones do not', () => {
	const same = (a, b) => assert.equal(articleKey(a), articleKey(b));
	same('https://www.a.com/x/?utm_source=slack#part', 'http://a.com/x');
	same('https://arxiv.org/abs/2401.01234', 'https://arxiv.org/pdf/2401.01234v2.pdf');
	same('https://arxiv.org/html/2401.01234v1', 'https://www.arxiv.org/abs/2401.01234');
	assert.notEqual(articleKey('https://a.com/x'), articleKey('https://a.com/y'));
	assert.notEqual(articleKey('https://a.com/?id=1'), articleKey('https://a.com/?id=2'));
	for (const bad of [undefined, '', 'words', 'javascript:alert(1)']) assert.equal(articleKey(bad), undefined);
});

test('an article already on the forum is not posted again, and leads to the first post', () => {
	const d = { ...seed(), posts: [] };
	const me = d.people.find(p => p.role === 'exec');
	let n = 0;
	const add = (data, url, day) => ACTIONS.addPost({ d: data, me, uid: () => `n${n++}`, now: () => `2026-12-${day}T12:00:00.000Z` }, 'T', 'Words', url);
	const once = add(d, 'https://a.com/x', 10);
	assert.equal(add(once, 'https://www.a.com/x/?utm_source=slack', 11), undefined);
	const more = add(add(once, 'https://a.com/y', 11), undefined, 12);
	assert.equal(more.posts.length, 3);
	assert.equal(originalPost(more.posts, 'http://a.com/x#top').id, once.posts[0].id);
	const twice = [{ ...once.posts[0], id: 'later', createdAt: '2026-12-20T12:00:00.000Z' }, ...once.posts];
	assert.equal(originalPost(twice, 'https://a.com/x').id, once.posts[0].id);
});
