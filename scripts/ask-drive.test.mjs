// Which Drive files Atlas may find and read, by who asks and where (src/lib/portal/askDrive.ts), against a made-up drive
// that answers the questions Google's would.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DRIVE, folderTree, listDrive, PART, projectFolders, reachOf, readDrive, searchDrive } from '../src/lib/portal/askDrive.ts';

const FOLDER = 'application/vnd.google-apps.folder', DOC = 'application/vnd.google-apps.document', SHEET = 'application/vnd.google-apps.spreadsheet';
const folder = (id, name, parent) => ({ id, name, mimeType: FOLDER, parents: [parent] });
const file = (id, name, parent, more = {}) => ({ id, name, mimeType: DOC, parents: [parent], text: `${name} budget`, readers: [], ...more });
const items = [
	folder('exec', 'Exec', DRIVE), folder('projects', 'Projects', DRIVE), folder('resources', 'Resources', DRIVE),
	folder('y26', 'MAIA Projects 2026-27 (shared)', 'projects'), folder('y25', 'MAIA Projects 2025-26 (shared)', 'projects'),
	folder('merch', 'Merch (2026-27)', 'y26'), folder('merchsub', 'Suppliers', 'merch'), folder('merchold', 'Merch (2025-26)', 'y25'), folder('socials', 'Socials (2026-27)', 'y26'),
	folder('templates', 'Templates (public)', 'resources'), folder('branding', 'Branding (public)', 'resources'),
	file('payroll-0001', 'MAIA Payroll Sheet', 'exec', { mimeType: SHEET }), file('10PXzDch313bqdC6eS69OWvR_GJjQwshaSTaHakhNKcQ', 'Renamed', 'exec', { mimeType: SHEET }),
	file('budget-00001', 'Budget', 'exec', { mimeType: SHEET }),
	file('minutes-0001', 'Old Exec Minutes', 'exec', { link: true }),
	file('merch-plan-1', "Merch Plan 'A'", 'merch', { readers: ['fay@mit.edu'] }),
	file('merch-quote1', 'Merch Quote', 'merchsub'),
	file('merch-old-01', 'Old Merch Plan', 'merchold', { readers: ['fay@mit.edu'] }),
	file('socials-0001', 'Socials Plan', 'socials'),
	file('template-001', 'Doc Template', 'templates', { link: true }),
	file('branding-001', 'Brand Drafts', 'branding'),
	file('binned-0001', 'Binned', 'exec', { trashed: true }),
	file('cut-short-01', 'Shortcut', 'exec', { mimeType: 'application/vnd.google-apps.shortcut' })
];
const unquote = text => text.replace(/\\(.)/g, '$1');
/** Checks a file against the parts of Drive's query language askDrive.ts uses, and fails on any other. */
function matches(item, q) {
	return q.split(/ and (?![^(]*\))/).every(part => {
		if (part.startsWith('(')) return part.slice(1, -1).split(' or ').some(one => matches(item, one));
		if (part === 'trashed = false') return !item.trashed;
		let m;
		if ((m = part.match(/^mimeType (!?=) '(.*)'$/))) return (item.mimeType === m[2]) === (m[1] === '=');
		if ((m = part.match(/^not mimeType contains '(.*)'$/))) return !item.mimeType.startsWith(m[1]);
		if ((m = part.match(/^fullText contains '(.*)'$/))) return item.text.toLowerCase().includes(unquote(m[1]).toLowerCase());
		if ((m = part.match(/^name = '(.*)'$/))) return item.name === unquote(m[1]);
		if ((m = part.match(/^'(.*)' in parents$/))) return item.parents.includes(m[1]);
		if ((m = part.match(/^'(.*)' in readers$/))) return item.readers.includes(unquote(m[1]));
		if (/^'.*' in writers$/.test(part)) return false;
		if ((m = part.match(/^visibility = '(.*)'$/))) return m[1] === 'anyoneWithLink' && !!item.link;
		throw new Error(`Unknown query: ${part}`);
	});
}
const get = {
	json: async (path, params) => {
		if (path === 'files') return { files: items.filter(item => matches(item, params.q)) };
		const found = items.find(item => `files/${item.id}` === path);
		if (!found) throw new Error('404');
		return { ...found, driveId: DRIVE };
	},
	text: async path => items.find(item => path.split('/')[1] === item.id).text
};
const folders = await folderTree(get);
const EXEC = { id: 'e', role: 'exec', email: 'e@mit.edu' }, FAY = { id: 'f', role: 'organizer', email: 'fay@mit.edu', contactEmail: 'e@mit.edu' };
const projects = [{ id: 'merch', name: 'Merch', facts: {} }, { id: 'socials', name: 'Socials', facts: {} }];
const OWN = { kind: 'own' }, BOARD = { kind: 'exec' }, PUBLIC = { kind: 'public' }, TEAM = { kind: 'project', ids: ['merch'], open: false };
/** The ids found, checking that reading allows exactly the same files. */
async function sees(person, scope) {
	const reach = reachOf(folders, person, scope, projects);
	const text = await searchDrive(get, folders, reach, 'budget');
	const ids = items.filter(item => item.mimeType !== FOLDER && text.includes(`id ${item.id}`)).map(item => item.id);
	const listed = await listDrive(get, folders, reach);
	assert.deepEqual(items.filter(item => item.mimeType !== FOLDER && listed.includes(`id ${item.id}`)).map(item => item.id), ids, 'the list names exactly what a search finds');
	for (const item of items.filter(one => one.id.length >= 10)) assert.equal((await readDrive(get, folders, reach, item.id)).includes('<file>'), ids.includes(item.id), `reading ${item.name}`);
	return ids;
}
const MERCH = ['merch-plan-1', 'merch-quote1'];

test('exec see the whole drive but payroll, to themselves and in their own channel', async () => {
	const everything = items.filter(item => item.mimeType !== FOLDER && !item.trashed && !['Shortcut', 'Renamed', 'MAIA Payroll Sheet'].includes(item.name)).map(item => item.id);
	assert.deepEqual(await sees(EXEC, OWN), everything);
	assert.deepEqual(await sees(EXEC, BOARD), everything);
});

test("a project's private channel gets that project's folder, and public files", async () => {
	assert.deepEqual(await sees(EXEC, TEAM), [...MERCH, 'template-001']);
	assert.deepEqual(await sees(FAY, TEAM), ['merch-plan-1', 'template-001'], 'and only what the asker can open');
	assert.deepEqual(await sees(EXEC, { ...TEAM, ids: ['unknown'] }), ['template-001'], 'a project with no folder gets none');
});

test('other channels get only link-shared files in public folders', async () => {
	for (const scope of [PUBLIC, { ...TEAM, open: true }]) for (const person of [EXEC, FAY, undefined]) assert.deepEqual(await sees(person, scope), ['template-001']);
});

test('anyone else gets what their roster address can open, never a link-shared exec file', async () => {
	assert.deepEqual(await sees(FAY, OWN), ['merch-plan-1', 'merch-old-01', 'template-001']);
	assert.deepEqual(await sees({ ...FAY, email: '' }, OWN), ['template-001']);
	assert.deepEqual(await sees({ ...FAY, email: "x' or 'e@mit.edu" }, OWN), ['template-001'], 'an address cannot widen the search');
});

test("a project's linked folder counts only inside a year of Projects", () => {
	const linked = id => projectFolders(folders, { name: 'Merch', facts: { drive: `https://drive.google.com/drive/folders/${id}` } });
	const long = [...folders, { id: 'execfolder1', name: 'Board', parent: 'exec' }, { id: 'teamfolder1', name: 'Team', parent: 'y26' }];
	assert.deepEqual(projectFolders(long, { name: 'Merch', facts: { drive: 'https://drive.google.com/drive/folders/execfolder1' } }), []);
	assert.deepEqual(projectFolders(long, { name: 'Merch', facts: { drive: 'https://drive.google.com/drive/folders/teamfolder1' } }), ['teamfolder1']);
	assert.deepEqual(linked('notinthedrive'), []);
	assert.deepEqual(projectFolders(folders, projects[0]), ['merch'], "this year's folder, not last year's");
});

test('long files come in parts', async () => {
	const doc = items.find(item => item.id === 'socials-0001');
	doc.text = 'a'.repeat(PART) + 'END';
	const reach = reachOf(folders, EXEC, OWN, projects);
	assert.match(await readDrive(get, folders, reach, doc.id), /Part 1 of 2/);
	assert.match(await readDrive(get, folders, reach, doc.id, 9), /Part 2 of 2\.\n<file>\nEND\n/);
});

test('asked for payroll, Atlas is told it is kept out', async () => {
	const told = await searchDrive(get, folders, reachOf(folders, EXEC, OWN, projects), 'payroll');
	assert.match(told, /kept out of Atlas for everyone/);
	assert.ok(!told.includes('payroll-0001'));
});

test('the list of files is read to its end, by folder', async () => {
	const pages = { json: async (path, params) => { const { files } = await get.json(path, params); const at = Number(params.pageToken ?? 0); return { files: files.slice(at, at + 2), ...(at + 2 < files.length ? { nextPageToken: String(at + 2) } : {}) }; } };
	const listed = await listDrive(pages, folders, reachOf(folders, EXEC, OWN, projects));
	assert.match(listed, /Exec\n(- .*\n)*- Budget \(Sheet\) id budget-00001/);
	assert.match(listed, /Projects > MAIA Projects 2026-27 \(shared\) > Merch \(2026-27\) > Suppliers\n- Merch Quote/);
	assert.doesNotMatch(listed, /payroll/i);
});
