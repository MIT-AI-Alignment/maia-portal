// What Atlas may read in MAIA's shared Google Drive, by who asks and where. Nothing here changes a file.
//   exec, in a direct message or exec's channel: the whole drive but payroll, which exec manage;
//   anyone else, in a direct message: the files Drive itself lets their roster address open;
//   a project's private channel: that project's folder, and of it only what the asker can open;
//   any other channel: only files in a folder marked public that anyone with the link can open.
// Link sharing alone is not enough anywhere: old exec notes are shared by link too, and nobody should find those by
// asking. The server's side, with Google's credential, is server/portal/drive.ts; `Get` stands for it here.
import { can, driveFolder, type Person, type Project } from './model.ts';
import type { Scope } from './askAtlas.ts';

export const DRIVE = '0AJGkHUivmACDUk9PVA';
export type Folder = { id: string; name: string; parent?: string };
type File = { id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string; parents?: string[] };
/** Asks Drive for an address under /drive/v3/, as JSON or as text. */
export type Get = { json: (path: string, params: Record<string, string>) => Promise<unknown>; text: (path: string, params: Record<string, string>) => Promise<string> };

/** Never found or opened, whoever asks (David, December 2026): the payroll sheet, under any name, and copies of it. */
const PAYROLL = '10PXzDch313bqdC6eS69OWvR_GJjQwshaSTaHakhNKcQ';
const withheld = (file: File) => file.id === PAYROLL || /payroll/i.test(file.name);

const FOLDER = 'application/vnd.google-apps.folder';
/** The kinds that can be read as words, and what Drive is asked to turn each into. */
const EXPORTS: Record<string, string> = {
	'application/vnd.google-apps.document': 'text/plain',
	'application/vnd.google-apps.presentation': 'text/plain',
	'application/vnd.google-apps.spreadsheet': 'text/csv'
};
const KINDS: Record<string, string> = { 'application/vnd.google-apps.document': 'Doc', 'application/vnd.google-apps.presentation': 'Slides', 'application/vnd.google-apps.spreadsheet': 'Sheet', 'application/vnd.google-apps.form': 'Form', 'application/pdf': 'PDF' };

/** The folders above this one, from the top of the drive down to it. Empty when it is not in the drive. */
export function above(folders: Folder[], id: string | undefined): Folder[] {
	const byId = new Map(folders.map(folder => [folder.id, folder]));
	const path: Folder[] = [];
	for (let at = id ? byId.get(id) : undefined; at && !path.includes(at); at = at.parent ? byId.get(at.parent) : undefined) path.unshift(at);
	return path[0]?.parent === DRIVE ? path : [];
}

const markedPublic = (path: Folder[]) => path.some(folder => /\(public\)\s*$|^\[public\]$/i.test(folder.name));
const plain = (name: string) => name.replace(/\([^)]*\)/g, '').trim().toLowerCase();

/** A project's folders: the one its page links to, or those of its name in the newest year's folder. The linked one
 * counts only inside a year of Projects, so a lead cannot point their channel at exec's files. */
export function projectFolders(folders: Folder[], project: Project): string[] {
	const inYear = (id: string) => { const path = above(folders, id); return path[0]?.name === 'Projects' && path.length >= 3; };
	const linked = driveFolder(project.facts?.drive ?? '');
	if (linked) return inYear(linked) ? [linked] : [];
	const top = folders.find(folder => folder.name === 'Projects' && folder.parent === DRIVE);
	const year = folders.filter(folder => top && folder.parent === top.id && /^MAIA Projects \d{4}-\d{2}/.test(folder.name)).sort((a, b) => b.name.localeCompare(a.name))[0];
	return year ? folders.filter(folder => folder.parent === year.id && plain(folder.name) === plain(project.name)).map(folder => folder.id) : [];
}

/** Whose access decides, and inside which folders. `who`: everything, one address's own access, or nobody's. */
export type Reach = { who: 'exec' | 'nobody' | { email: string }; within?: string[] };
export function reachOf(folders: Folder[], person: Person | undefined, scope: Scope, projects: Project[]): Reach {
	if (!person || scope.kind === 'public' || (scope.kind === 'project' && scope.open)) return { who: 'nobody' };
	// The roster's address only: people set their other addresses themselves.
	const who = can(person.role, 'approvals') ? 'exec' : /^[^\s'"\\]+@[^\s'"\\]+$/.test(person.email) ? { email: person.email } : 'nobody';
	if (scope.kind !== 'project') return { who };
	return { who, within: projects.filter(project => scope.ids.includes(project.id)).flatMap(project => projectFolders(folders, project)) };
}

const quoted = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const LINKED = "(visibility = 'anyoneWithLink' or visibility = 'anyoneCanFind')";
const FIELDS = 'id,name,mimeType,modifiedTime,webViewLink,parents';

/** The files matching `condition`, or every file, that may be used here. Drive answers who can open what; where a file sits is
 * checked against the folders. */
async function files(get: Get, folders: Folder[], reach: Reach, condition?: string): Promise<File[]> {
	const list = async (extra: string[]) => {
		const all: File[] = [];
		let pageToken = '';
		do {
			const page = (await get.json('files', {
				q: ['trashed = false', `mimeType != '${FOLDER}'`, "mimeType != 'application/vnd.google-apps.shortcut'", "not mimeType contains 'image/'", "not mimeType contains 'video/'", ...(condition ? [condition] : []), ...extra].join(' and '),
				corpora: 'drive', driveId: DRIVE, includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', pageSize: condition ? '50' : '1000', fields: `nextPageToken,files(${FIELDS})`, ...(pageToken ? { pageToken } : {})
			})) as { files?: File[]; nextPageToken?: string };
			all.push(...(page.files ?? []));
			// One page of a search is enough. The whole list is read to its end.
			pageToken = condition ? '' : (page.nextPageToken ?? '');
		} while (pageToken);
		return all;
	};
	const inside = reach.within && new Set(folders.filter(folder => above(folders, folder.id).some(one => reach.within!.includes(one.id))).map(folder => folder.id));
	const own = async () => {
		if (reach.who === 'nobody' || inside?.size === 0) return [];
		const extra = reach.who === 'exec' ? [] : [`(${quoted(reach.who.email)} in readers or ${quoted(reach.who.email)} in writers)`];
		// Drive takes only so long a question; a larger project is searched drive-wide and cut down below.
		if (inside && inside.size <= 40) extra.push(`(${[...inside].map(id => `${quoted(id)} in parents`).join(' or ')})`);
		return (await list(extra)).filter(file => !inside || inside.has(file.parents?.[0] ?? ''));
	};
	const open = async () => (reach.who === 'exec' && !inside ? [] : (await list([LINKED])).filter(file => markedPublic(above(folders, file.parents?.[0]))));
	const found = (await Promise.all([own(), open()])).flat();
	return found.filter((file, i) => !withheld(file) && found.findIndex(one => one.id === file.id) === i);
}

const line = (folders: Folder[], file: File) => [
	`"${file.name}"`, KINDS[file.mimeType] ?? 'file', `in ${above(folders, file.parents?.[0]).map(folder => folder.name).join(' > ') || 'the top of the drive'}`,
	...(file.modifiedTime ? [`changed ${file.modifiedTime.slice(0, 10)}`] : []), `id ${file.id}`, ...(file.webViewLink ? [file.webViewLink] : [])
].join(', ');

const NONE = 'Nothing the asker can open from here matches. Say you found nothing they can open; do not say whether something else exists.';

/** Every folder of the drive, for `above`. */
export async function folderTree(get: Get): Promise<Folder[]> {
	const folders: Folder[] = [];
	let pageToken = '';
	do {
		const page = (await get.json('files', {
			q: `trashed = false and mimeType = '${FOLDER}'`, corpora: 'drive', driveId: DRIVE, includeItemsFromAllDrives: 'true', supportsAllDrives: 'true',
			pageSize: '1000', fields: 'nextPageToken,files(id,name,parents)', ...(pageToken ? { pageToken } : {})
		})) as { files?: File[]; nextPageToken?: string };
		folders.push(...(page.files ?? []).map(file => ({ id: file.id, name: file.name, parent: file.parents?.[0] })));
		pageToken = page.nextPageToken ?? '';
	} while (pageToken);
	return folders;
}

/** How many files the list names, newest first. Older ones are still found by searching. */
const LISTED = 400;
/** The name of every file that may be used here, by folder, so that Claude sees what there is before it searches. The
 * same rules decide it as decide a search, and a file is checked again when it is opened. */
export async function listDrive(get: Get, folders: Folder[], reach: Reach): Promise<string> {
	const all = (await files(get, folders, reach)).sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''));
	const byFolder = new Map<string, string[]>();
	for (const file of all.slice(0, LISTED)) {
		const where = above(folders, file.parents?.[0]).map(folder => folder.name).join(' > ') || 'The top of the drive';
		byFolder.set(where, [...(byFolder.get(where) ?? []), `- ${file.name.replace(/[<>\n]/g, ' ')} (${[KINDS[file.mimeType] ?? 'file', ...(file.modifiedTime ? [file.modifiedTime.slice(0, 7)] : [])].join(', ')}) id ${file.id}`]);
	}
	return [...[...byFolder].sort(([a], [b]) => a.localeCompare(b)).map(([where, lines]) => `${where}\n${lines.join('\n')}`), ...(all.length > LISTED ? [`${all.length - LISTED} older files are not listed. Search for those.`] : [])].join('\n');
}

export async function searchDrive(get: Get, folders: Folder[], reach: Reach, words: string): Promise<string> {
	const asked = String(words ?? '').trim().slice(0, 200);
	if (!asked) return 'Say what to look for.';
	const found = await files(get, folders, reach, `fullText contains ${quoted(asked)}`);
	const listed = found.length ? found.slice(0, 12).map(file => `- ${line(folders, file)}`).join('\n') : NONE;
	return /payroll/i.test(asked) ? `${listed}\nThe payroll sheet is kept out of Atlas for everyone. If they want it or what is in it, say that, and don't piece it together from other files.` : listed;
}

/** How much of a file is handed over at once, in characters. */
export const PART = 30000;
export async function readDrive(get: Get, folders: Folder[], reach: Reach, id: string, part = 1): Promise<string> {
	if (!/^[A-Za-z0-9_-]{10,100}$/.test(String(id))) return NONE;
	const about = (await get.json(`files/${id}`, { supportsAllDrives: 'true', fields: `${FIELDS},trashed,driveId` }).catch(() => undefined)) as (File & { driveId?: string; trashed?: boolean }) | undefined;
	const parent = about?.parents?.[0];
	if (!about || about.driveId !== DRIVE || about.trashed || !parent) return NONE;
	// Asked again as a search of its folder, so one rule decides both what is found and what is read.
	const file = (await files(get, folders, reach, `${quoted(parent)} in parents and name = ${quoted(about.name)}`)).find(one => one.id === id);
	if (!file) return NONE;
	const as = EXPORTS[file.mimeType];
	if (!as && !file.mimeType.startsWith('text/')) return `${line(folders, file)}\nThis kind of file can't be read here. Give them a button to open it.`;
	const text = (as ? await get.text(`files/${id}/export`, { mimeType: as }) : await get.text(`files/${id}`, { alt: 'media', supportsAllDrives: 'true' })).trim();
	const parts = Math.max(1, Math.ceil(text.length / PART));
	const at = Math.min(parts, Math.max(1, Math.floor(Number(part)) || 1));
	const notes = [...(parts > 1 ? [`Part ${at} of ${parts}.`] : []), ...(as === 'text/csv' ? ['Only the first tab of the sheet is here.'] : [])];
	return `${line(folders, file)}\n${notes.length ? `${notes.join(' ')}\n` : ''}<file>\n${text.slice((at - 1) * PART, at * PART).replace(/<\/file>/gi, '')}\n</file>`;
}
