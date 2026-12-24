// Run: node --experimental-strip-types --test scripts/email-change.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { afterChange, afterNoLogin, firstStep, plainEmail } from '../src/lib/portal/emailChange.ts';

test('only someone signed in, and not on exec, goes straight to the new address', () => {
	assert.equal(firstStep(true, false), 'address');
	for (const [signedIn, exec] of [[true, true], [false, false], [false, true]]) assert.equal(firstStep(signedIn, exec), 'account');
});
test('an address that could carry anything else is left for a person', () => {
	for (const good of ['a@mit.edu', 'first.last+maia@alum.mit.edu']) assert.ok(plainEmail(good), good);
	for (const bad of ['', 'a@b', 'a b@mit.edu', '<b>@mit.edu', 'https://evil.com/a@mit.edu', 'a@mit.edu,b@mit.edu', 'a@evil.com/x.y', 'A@mit.edu', 'а@mit.edu']) assert.ok(!plainEmail(bad), bad);
});
test('signed out, nothing says whether there is an account', () => {
	assert.match(afterChange('account', 'a@mit.edu', false), /^If a@mit\.edu is/);
	assert.match(afterNoLogin(['a@mit.edu', 'b@x.org']), /^If a@mit\.edu or b@x\.org is/);
});
