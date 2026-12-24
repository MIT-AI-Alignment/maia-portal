// The photos of past events shown in someone's history: those named in pastEvents.ts, found in the event's folder in Drive.
import { DRIVE } from '../../portal/askDrive.ts';
import { PAST_EVENTS, shotFiles } from '../../portal/pastEvents.ts';
import { drive, driveFolders } from './drive';

export type Shot = { id: string; name: string; parents?: string[]; thumbnailLink?: string };

let kept: { at: number; shots: Promise<Record<string, Shot[]>> } | undefined;
/** Each event's photos, read again after 20 minutes: Drive's links to its thumbnails last a few hours. */
export function eventShots(): Promise<Record<string, Shot[]>> {
	if (!kept || Date.now() - kept.at > 20 * 60_000) {
		const shots = read();
		kept = { at: Date.now(), shots };
		shots.catch(() => { if (kept?.shots === shots) kept = undefined; });
	}
	return kept.shots;
}

async function read() {
	const [folders, files] = await Promise.all([driveFolders(), named()]);
	return shotFiles(folders, files);
}
async function named(): Promise<Shot[]> {
	const names = [...new Set(PAST_EVENTS.flatMap(entry => entry.shots ?? []))];
	const files: Shot[] = [];
	let pageToken = '';
	do {
		const page = (await drive.json('files', {
			q: `trashed = false and (${names.map(name => `name = '${name.replace(/['\\]/g, '\\$&')}'`).join(' or ')})`, corpora: 'drive', driveId: DRIVE, includeItemsFromAllDrives: 'true', supportsAllDrives: 'true',
			pageSize: '1000', fields: 'nextPageToken,files(id,name,parents,thumbnailLink)', ...(pageToken ? { pageToken } : {})
		})) as { files?: Shot[]; nextPageToken?: string };
		files.push(...(page.files ?? []));
		pageToken = page.nextPageToken ?? '';
	} while (pageToken);
	return files;
}
