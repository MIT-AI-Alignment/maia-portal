// Which Drive folders an organizer is given when they use the portal, and how Drive is asked (src/lib/portal/driveShares.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import { DRIVE } from '../src/lib/portal/askDrive.ts';
import { share, sharedWithOrganizers } from '../src/lib/portal/driveShares.ts';

const folder = (id, name, parent) => ({ id, name, parent });
const folders = [
	folder('projects', 'Projects', DRIVE), folder('photos', 'Photos', DRIVE), folder('exec', 'Exec', DRIVE), folder('archive', 'Archive', DRIVE),
	folder('p26', 'MAIA Projects 2026-27 (shared)', 'projects'), folder('p25', 'MAIA Projects 2025-26 (shared)', 'projects'),
	folder('collab', 'Collaborations', 'projects'), folder('unshared', 'MAIA Projects 2027-28', 'projects'),
	folder('ph26', 'MAIA Photos 2026-27', 'photos'), folder('ph24', 'MAIA Photos 2024-25', 'photos'),
	folder('e26', '2026-27', 'exec'), folder('trap', 'MAIA Projects 2026-27 (shared)', 'exec'), folder('trap2', 'Projects', 'archive'), folder('trap3', 'MAIA Projects 2026-27 (shared)', 'trap2')
];
const given = today => sharedWithOrganizers(folders, today).map(one => `${one.id} ${one.role}`);

test("this year's projects to work in, earlier years to comment on, this year's photos to add to, and nothing else", () => {
	assert.deepEqual(given('2026-12-24'), ['p26 fileOrganizer', 'p25 commenter', 'ph26 writer']);
});

test('a year ends on August 31', () => {
	assert.ok(given('2027-08-31').includes('p26 fileOrganizer'));
	assert.deepEqual(given('2027-09-01'), ['p26 commenter', 'p25 commenter']);
});

/** A drive whose folder is shared with `has`, two to a page, noting what it is asked to add. */
function stand(has) {
	const added = [];
	return {
		added,
		drive: async (path, params, body) => {
			if (body) return void added.push({ path, params, body });
			const at = Number(params.pageToken ?? 0);
			return { permissions: has.slice(at, at + 2).map(emailAddress => ({ emailAddress })), ...(at + 2 < has.length ? { nextPageToken: String(at + 2) } : {}) };
		}
	};
}
const projects = { id: 'p26', name: 'MAIA Projects 2026-27 (shared)', role: 'fileOrganizer' };

test('a folder is shared without an email from Google', async () => {
	const { added, drive } = stand(['a@mit.edu', 'b@mit.edu', 'c@mit.edu']);
	assert.equal(await share(drive, projects, 'fay@mit.edu'), 'shared');
	assert.equal(added.length, 1);
	assert.equal(added[0].path, 'files/p26/permissions');
	assert.equal(added[0].params.sendNotificationEmail, 'false');
	assert.deepEqual(added[0].body, { type: 'user', role: 'fileOrganizer', emailAddress: 'fay@mit.edu' });
});

test('someone who has the folder keeps the access they have', async () => {
	const { added, drive } = stand(['a@mit.edu', 'b@mit.edu', 'Fay@mit.edu']);
	assert.equal(await share(drive, projects, 'fay@mit.edu'), 'had');
	assert.deepEqual(added, []);
});
