import test from 'node:test';
import assert from 'node:assert/strict';
import { roleChange, settledRole } from '../src/lib/portal/roleSync.ts';

const change = (role, at, term) => roleChange({ 'Source Key': `portal/setRole/M00000/${role}/${at}`, Date: at.slice(0, 10), Term: term });
const row = (role, term, created) => ({ role, term, created });
const organizer = row('Organizer', 'FA26', '2026-10-01T00:00:00.000Z');
const down = change('member', '2026-12-21T12:00:00.000Z', 'FA26');

test('someone whose role was never changed in Community keeps what Involvement says', () => {
	assert.deepEqual(settledRole('organizer', [], [organizer], 'FA26'), { role: 'organizer' });
});
test('a step down holds although the old row is still there, in that term and later ones', () => {
	assert.equal(settledRole('organizer', [down], [organizer], 'FA26').role, 'member');
	const former = change('fellow', '2026-12-21T12:00:00.000Z', 'FA26');
	assert.equal(settledRole('member', [former], [organizer], 'FA27').role, 'fellow');
});
test('the newest change counts, whatever order the rows come in', () => {
	const up = change('organizer', '2026-12-22T12:00:00.000Z', 'FA26');
	assert.equal(settledRole('organizer', [up, down], [organizer], 'FA26').role, 'organizer');
	const partWay = change('member', '2026-12-23T12:00:00.000Z', 'FA26');
	assert.equal(settledRole('organizer', [partWay, up, down], [organizer], 'FA26').role, 'member');
});
test('a higher row added since wins; a lower one, or one for an earlier term, does not', () => {
	assert.equal(settledRole('organizer', [down], [organizer, row('Organizer', 'SP27', '2027-02-01T00:00:00.000Z')], 'SP27').role, 'organizer');
	assert.equal(settledRole('organizer', [down], [organizer, row('Fellow', 'SP27', '2027-02-01T00:00:00.000Z')], 'FA26').role, 'member');
	assert.equal(settledRole('organizer', [down], [organizer, row('Organizer', 'SP25', '2027-02-01T00:00:00.000Z')], 'FA26').role, 'member');
});
test('a promotion lasts its own term, January counting as spring, and lapses after it', () => {
	const up = change('organizer', '2027-01-10T12:00:00.000Z', 'SP27');
	const rows = [row('Organizer', 'SP27', '2027-01-10T11:59:59.000Z')];
	assert.equal(settledRole('member', [up], rows, 'IAP27').role, 'organizer');
	assert.equal(settledRole('member', [up], rows, 'FA27').role, 'member');
});
test('other History rows are not changes made in Community', () => {
	assert.equal(roleChange({ 'Source Key': 'appsXTn00J4MHSPWb/tblJ6u9Y7XQgLeXni/rec/Role/AISF/M00000' }), undefined);
	assert.equal(roleChange({}), undefined);
});
