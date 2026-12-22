// Reads MAIA's shared Google Drive for Atlas. Off until DRIVE_SERVICE_ACCOUNT holds the JSON key of a Google service
// account that is a Viewer of the drive. The token it asks for can only read. What each person may see, and where,
// is decided in askDrive.ts.
import { env } from '$env/dynamic/private';
import { folderTree, listDrive, type Folder, type Get, type Reach } from '../../portal/askDrive.ts';
import { googleToken } from './googleAccount.ts';

export const driveConfigured = () => !!env.DRIVE_SERVICE_ACCOUNT;

async function ask(path: string, params: Record<string, string>) {
	const { value } = await googleToken(env.DRIVE_SERVICE_ACCOUNT!, 'https://www.googleapis.com/auth/drive.readonly');
	const response = await fetch(`https://www.googleapis.com/drive/v3/${path}?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(10000) });
	if (!response.ok) throw new Error(`Drive ${response.status}: ${(await response.text()).slice(0, 300)}`);
	return response;
}

export const drive: Get = {
	json: async (path, params) => (await ask(path, params)).json(),
	text: async (path, params) => (await ask(path, params)).text()
};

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
