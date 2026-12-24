import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { draftsOf, dropDrafts, hasDrafts, keepDraft, keptDraft } from '../src/lib/portal/drafts.ts';

class Store {
	map = new Map();
	get length() { return this.map.size; }
	key(i) { return [...this.map.keys()][i] ?? null; }
	getItem(name) { return this.map.get(name) ?? null; }
	setItem(name, value) { this.map.set(name, String(value)); }
	removeItem(name) { this.map.delete(name); }
}
const put = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
beforeEach(() => {
	put('localStorage', new Store());
	put('sessionStorage', new Store());
	draftsOf('example-ada');
	dropDrafts();
});

test('what is typed is there when the box opens again, and gone once sent', () => {
	keepDraft('thanks', { toId: 'example-leo', words: 'Thank you' });
	assert.deepEqual(keptDraft('thanks', { toId: '', words: '' }), { toId: 'example-leo', words: 'Thank you' });
	keepDraft('thanks', null);
	assert.deepEqual(keptDraft('thanks', { toId: '', words: '' }), { toId: '', words: '' });
	assert.equal(hasDrafts(), false);
});

test('a field added to a box since keeps its start, and a draft of another shape is left out', () => {
	keepDraft('poll', { title: 'Lunch?' });
	assert.deepEqual(keptDraft('poll', { title: '', options: ['', ''] }), { title: 'Lunch?', options: ['', ''] });
	assert.equal(keptDraft('poll', ''), '');
});

test('a change to something someone else has saved since is not brought back', () => {
	keepDraft('page:1', 'Mine', { was: 'Old' });
	assert.equal(keptDraft('page:1', 'Old', { was: 'Old' }), 'Mine');
	assert.equal(keptDraft('page:1', 'Theirs', { was: 'Theirs' }), 'Theirs');
});

test('an empty box drawn again does not clear what another tab is writing', () => {
	assert.equal(keptDraft('reply', ''), '');
	const name = 'maia-portal:draft:example-ada:reply';
	localStorage.setItem(name, 'from another tab');
	keepDraft('reply', null);
	assert.equal(localStorage.getItem(name), 'from another tab');
});

test('private words stay in the tab, and so does everything written signed out', () => {
	keepDraft('review:1', 'A note', { tab: true });
	assert.equal(localStorage.length, 0);
	assert.equal(keptDraft('review:1', ''), 'A note');
	draftsOf(null);
	keepDraft('form:support', { request: 'Help' });
	assert.equal(localStorage.length, 0);
});

test('each person has their own, signing out forgets them, and old ones go', () => {
	keepDraft('post', 'Ada’s');
	draftsOf('example-leo');
	assert.equal(keptDraft('post', ''), '');
	keepDraft('post', 'Leo’s');
	dropDrafts();
	assert.equal(keptDraft('post', ''), '');
	draftsOf('example-ada');
	assert.equal(keptDraft('post', ''), 'Ada’s');
	const name = 'maia-portal:draft:example-ada:post';
	localStorage.setItem(name, JSON.stringify({ ...JSON.parse(localStorage.getItem(name)), at: Date.now() - 31 * 864e5 }));
	draftsOf('example-ada');
	assert.equal(localStorage.length, 0);
});

test('a browser that refuses storage still works', () => {
	Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('refused'); }, configurable: true });
	keepDraft('post', 'Hello');
	assert.equal(keptDraft('post', ''), '');
	assert.equal(hasDrafts(), false);
});
