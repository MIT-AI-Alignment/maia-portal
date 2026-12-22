import assert from 'node:assert/strict';
import test from 'node:test';
import { pickPeople } from '../src/lib/portal/pickPeople.ts';

const person = (id, name, role, more = {}) => ({ id, name, role, email: `${id}@example.com`, year: '', course: '', joined: '2026-09-01', ...more });
const details = people => Object.fromEntries(pickPeople(people).map(option => [option.value, option.detail]));

test('people are offered by name with their role, and records named by an address are not offered', () => {
	const options = pickPeople([person('a', 'Ada Example', 'organizer'), person('b', '[Mailinglist] b@example.com', 'fellow'), person('c', 'Cal Example', 'member', { active: false })]);
	assert.deepEqual(options.map(option => [option.value, option.label, option.detail]), [['a', 'Ada Example', 'Organizer'], ['c', 'Cal Example', 'Affiliate']]);
});

test('people with one name and role get only as much more as tells them apart', () => {
	assert.deepEqual(details([person('a', 'Ada Example', 'member', { year: "Bachelor's 2028" }), person('b', 'Ada Example', 'member', { year: "Bachelor's 2029" }), person('c', 'Cal Example', 'member', { year: "Bachelor's 2029" })]),
		{ a: 'Member, Class of 2028', b: 'Member, Class of 2029', c: 'Member' });
	assert.deepEqual(details([person('a', 'Ada Example', 'member', { course: '18' }), person('b', 'ada example', 'member', { course: '6-4' })]), { a: 'Member, 18', b: 'Member, 6-4' });
	assert.deepEqual(details([person('a', 'Ada Example', 'member'), person('b', 'Ada Example', 'exec')]), { a: 'Member', b: 'Exec' });
});
