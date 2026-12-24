// Reads MAIA's shared Google Drive for Atlas. Off until DRIVE_SERVICE_ACCOUNT holds the JSON key of a Google service
// account that is a Viewer of the drive. The token it asks for here can only read (sharing folders: driveShares.ts). What each person may see, and where,
// is decided in askDrive.ts.
import { env } from '$env/dynamic/private';
import { folderTree, listDrive, type Folder, type Get, type Reach } from '../../portal/askDrive.ts';
import { googleToken } from './googleAccount.ts';

const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const driveConfigured = () => !!env.DRIVE_SERVICE_ACCOUNT;

async function ask(path: string, params: Record<string, string>) {
	const { value } = await googleToken(env.DRIVE_SERVICE_ACCOUNT!, SCOPE);
	const response = await fetch(`https://www.googleapis.com/drive/v3/${path}?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(10000) });
	if (!response.ok) throw new Error(`Drive ${response.status}: ${(await response.text()).slice(0, 300)}`);
	return response;
}

export const drive: Get = {
	json: async (path, params) => (await ask(path, params)).json(),
	text: async (path, params) => (await ask(path, params)).text()
};

/** A picture in the drive at the width asked for, from Drive's own link to its thumbnail. */
export async function driveImage(thumbnail: string, width: number) {
	const link = new URL(thumbnail.replace(/=s\d+$/, `=w${width}`));
	if (link.protocol !== 'https:' || !link.hostname.endsWith('.googleusercontent.com')) throw new Error(`Not a Drive thumbnail: ${link.hostname}`);
	const { value } = await googleToken(env.DRIVE_SERVICE_ACCOUNT!, SCOPE);
	const response = await fetch(link, { headers: { authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(10000) });
	const type = response.headers.get('content-type') ?? '';
	if (!response.ok || !type.startsWith('image/')) throw new Error(`Drive thumbnail ${response.status} ${type}`);
	return { body: await response.arrayBuffer(), type };
}

let kept: { at: number; folders: Folder[] } | undefined;
/** The drive's folders, read again after ten minutes. */
export async function driveFolders(): Promise<Folder[]> {
	if (!kept || Date.now() - kept.at > 10 * 60_000) kept = { at: Date.now(), folders: await folderTree(drive) };
	return kept.folders;
}

const lists = new Map<string, { at: number; text: string }>();
/** The names of the files someone may use from where they asked, kept for ten minutes for each reach. A file deleted or
 * closed off since then can still be named, but not opened: that is asked of Drive every time. */
export async function driveList(folders: Folder[], reach: Reach): Promise<string> {
	const key = JSON.stringify(reach);
	const held = lists.get(key);
	if (held && Date.now() - held.at < 10 * 60_000) return held.text;
	const text = await listDrive(drive, folders, reach);
	lists.set(key, { at: Date.now(), text });
	return text;
}
