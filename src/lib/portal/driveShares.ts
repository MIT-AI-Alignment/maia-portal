// Which folders of MAIA's shared drive an organizer is given when they use the portal (David, 24 Dec 2026), and the asking of
// Drive for it. Organizers who never sign in are given nothing. The server's side is server/portal/driveShares.ts; `Drive` stands for it here.
import { DRIVE, type Folder } from './askDrive.ts';

/** Drive's names for Content manager, Contributor and Commenter. */
export type ShareRole = 'fileOrganizer' | 'writer' | 'commenter';
export type Share = { id: string; name: string; role: ShareRole };

/** Each year's projects folder, as Content manager until that school year ends on August 31 and as Commenter after, and this year's
 * photos, as Contributor so they can add their own. Only folders with exactly these names, directly inside the drive's own Projects and Photos
 * folders, count. `today` is a day key (2026-12-24). */
export function sharedWithOrganizers(folders: Folder[], today: string): Share[] {
	const inside = (parent: string, pattern: RegExp) => {
		const top = folders.find(folder => folder.name === parent && folder.parent === DRIVE);
		return !top ? [] : folders.flatMap(folder => {
			const start = folder.parent === top.id && folder.name.match(pattern)?.[1];
			return start ? [{ id: folder.id, name: folder.name, over: today > `${Number(start) + 1}-08-31` }] : [];
		});
	};
	return [
		...inside('Projects', /^MAIA Projects (\d{4})-\d{2} \(shared\)$/).map(({ over, ...folder }): Share => ({ ...folder, role: over ? 'commenter' : 'fileOrganizer' })),
		...inside('Photos', /^MAIA Photos (\d{4})-\d{2}$/).flatMap(({ over, ...folder }): Share[] => (over ? [] : [{ ...folder, role: 'writer' }]))
	];
}

/** Asks Drive for an address under /drive/v3/, sending `body` when there is one. */
export type Drive = (path: string, params: Record<string, string>, body?: object) => Promise<unknown>;
type Page = { permissions?: { emailAddress?: string }[]; nextPageToken?: string };

/** Gives one address a folder, without Google's email about it. Someone who has any access to it already keeps what they have. */
export async function share(drive: Drive, { id, role }: Share, email: string): Promise<'shared' | 'had'> {
	const path = `files/${id}/permissions`;
	let pageToken = '';
	do {
		const page = (await drive(path, { supportsAllDrives: 'true', pageSize: '100', fields: 'nextPageToken,permissions(emailAddress)', ...(pageToken ? { pageToken } : {}) })) as Page;
		if (page.permissions?.some(one => one.emailAddress?.toLowerCase() === email.toLowerCase())) return 'had';
		pageToken = page.nextPageToken ?? '';
	} while (pageToken);
	await drive(path, { supportsAllDrives: 'true', sendNotificationEmail: 'false', fields: 'id' }, { type: 'user', role, emailAddress: email });
	return 'shared';
}
