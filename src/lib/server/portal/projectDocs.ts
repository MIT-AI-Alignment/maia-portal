// Keeps each project's Google Docs in step with the portal (lib/portal/projectDocs.ts): right after a brief or an update is saved, and
// from Atlas's regular run for anything that did not get through. Atlas signs in as the service account that reads the drive
// (drive.ts), which has to be an Editor of the doc. What was last written in each is kept in portal.docs.
import { env } from '$env/dynamic/private';
import { dayKey } from '$lib/portal/format';
import { docId, type Database, type Project } from '$lib/portal/model';
import { TABS, allTabs, sectionsOf, signature, stampRequests, tabNamed, tabRequests, type DocTab, type Request, type TabName } from '$lib/portal/projectDocs';
import { alert } from './atlas';
import { load, sql } from './db';
import { drive, driveConfigured } from './drive';
import { googleToken } from './googleAccount';

type Doc = { revisionId: string; tabs?: DocTab[] };

async function docs<T>(path: string, body?: unknown): Promise<T> {
	const { value } = await googleToken(env.DRIVE_SERVICE_ACCOUNT!, 'https://www.googleapis.com/auth/documents');
	const response = await fetch(`https://docs.googleapis.com/v1/documents/${path}`, {
		headers: { authorization: `Bearer ${value}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000), ...(body ? { method: 'POST', body: JSON.stringify(body) } : {})
	});
	if (!response.ok) throw new Error(`Docs ${response.status}: ${(await response.text()).slice(0, 300)}`);
	return response.json() as Promise<T>;
}
const read = (id: string) => docs<Doc>(`${id}?includeTabsContent=true`);
/** Refused when someone typed in the doc since it was read, so nothing lands in the wrong place. */
const write = (id: string, doc: Doc, requests: Request[]) => docs(`${id}:batchUpdate`, { requests, writeControl: { requiredRevisionId: doc.revisionId } });

const nameIn = (d: Pick<Database, 'people'>) => (id: string) => d.people.find(p => p.id === id)?.name;

async function writeDoc(id: string, d: Pick<Database, 'people'>, project: Project) {
	const wanted = sectionsOf(project, nameIn(d));
	const today = dayKey(new Date());
	let doc = await read(id);
	const missing = (Object.keys(TABS) as TabName[]).filter(name => wanted[name].length && !tabNamed(doc.tabs, TABS[name]));
	if (missing.length) {
		await write(id, doc, missing.map(name => ({ addDocumentTab: { tabProperties: { title: TABS[name] } } })));
		doc = await read(id);
	}
	const requests = (Object.keys(TABS) as TabName[]).flatMap(name => {
		const tab = tabNamed(doc.tabs, TABS[name]);
		return tab ? tabRequests(tab, wanted[name], today) : [];
	});
	if (requests.length) await write(id, doc, requests);
}

/** Someone may be typing in it, so a doc that moved on is read again once or twice before it is left for the next run. */
async function patiently(work: () => Promise<void>) {
	for (let left = 2; ; left--) {
		try {
			return await work();
		} catch (problem) {
			if (!left || !/^Error: Docs (400|409|429|5\d\d)/.test(String(problem))) throw problem;
			await new Promise(resolve => setTimeout(resolve, 1500));
		}
	}
}

// One doc at a time, so two updates saved together don't write over each other.
let queue: Promise<void> = Promise.resolve();
const inTurn = (work: () => Promise<void>) => (queue = queue.then(work));

async function sync(d: Pick<Database, 'people'>, project: Project): Promise<void> {
	const id = docId(project.facts?.doc);
	if (!id) return;
	let print = signature(sectionsOf(project, nameIn(d)));
	const [row] = await sql()<{ written: string | null; problem: string | null }[]>`select written, problem from portal.docs where id = ${id}`;
	if (row?.written === print) return;
	if (!row && !(project.pulse?.length || project.updates?.length)) return;
	try {
		// What is saved now, which may be newer than what this was called with.
		const now = await load(sql());
		const found = now.projects.find(p => p.id === project.id);
		if (!found || docId(found.facts?.doc) !== id) return;
		[d, project] = [now, found];
		print = signature(sectionsOf(project, nameIn(d)));
		await patiently(() => writeDoc(id, d, project));
		await sql()`insert into portal.docs (id, written, checked_at) values (${id}, ${print}, now()) on conflict (id) do update set written = excluded.written, checked_at = now(), problem = null`;
	} catch (problem) {
		console.error('A project doc was not updated', project.id, problem);
		await sql()`insert into portal.docs (id, checked_at, problem) values (${id}, now(), ${String(problem).slice(0, 300)}) on conflict (id) do update set checked_at = now(), problem = excluded.problem`;
		// Exec hear once about a doc Atlas can't open, not on every run. With the API off in Google Cloud, sharing would not help.
		if (!row?.problem && /Docs (403|404)/.test(String(problem)) && !/SERVICE_DISABLED|has not been used/.test(String(problem))) await alert(`Atlas could not update the Briefs and Updates doc of ${project.name}. It will keep trying. Check that the doc is shared with Atlas as an Editor.`).catch(() => {});
	}
}

const live = (project: Project) => project.status === 'active';

/** The docs of the projects whose briefs or updates just changed. */
export function syncChanged(before: Database, after: Database): Promise<void> {
	if (!driveConfigured()) return Promise.resolve();
	const changed = after.projects.filter(project => {
		const was = before.projects.find(p => p.id === project.id);
		return live(project) && (was?.pulse !== project.pulse || was?.updates !== project.updates || was?.facts?.doc !== project.facts?.doc);
	});
	for (const project of changed) void inTurn(() => sync(after, project)).catch(problem => console.error('A project doc was not checked', project.id, problem));
	return queue.catch(() => {});
}

const HOUR = 60 * 60_000;
/** Every doc that is behind, and the "Last updated" line of each Planning Doc someone has worked in, looked at once an hour. */
export async function syncDocs(d: Database) {
	if (!driveConfigured()) return;
	const projects = d.projects.filter(live);
	for (const project of projects) await inTurn(() => sync(d, project)).catch(problem => console.error('A project doc was not checked', project.id, problem));
	const rows = new Map((await sql()<{ id: string; edited: string | null; checked_at: Date | null }[]>`select id, edited::text as edited, checked_at from portal.docs`).map(row => [row.id, row]));
	for (const project of projects) {
		const id = docId(project.facts?.plan), row = id ? rows.get(id) : undefined;
		if (!id || (row?.checked_at && Date.now() - row.checked_at.getTime() < HOUR)) continue;
		try {
			const file = (await drive.json(`files/${id}`, { fields: 'modifiedTime,lastModifyingUser(me)', supportsAllDrives: 'true' })) as { modifiedTime: string; lastModifyingUser?: { me?: boolean } };
			const day = dayKey(file.modifiedTime);
			// Atlas's own change to the line is not work on the plan.
			const theirs = !file.lastModifyingUser?.me && day !== row?.edited;
			if (theirs) {
				await patiently(async () => {
					const doc = await read(id);
					const first = allTabs(doc.tabs)[0];
					const requests = first ? stampRequests(first, day).requests : [];
					if (requests.length) await write(id, doc, requests);
				});
			}
			await sql()`insert into portal.docs (id, edited, checked_at) values (${id}, ${theirs ? day : null}, now()) on conflict (id) do update set edited = coalesce(excluded.edited, portal.docs.edited), checked_at = now(), problem = null`;
		} catch (problem) {
			console.error('A Planning Doc was not checked', project.id, problem);
			await sql()`insert into portal.docs (id, checked_at, problem) values (${id}, now(), ${String(problem).slice(0, 300)}) on conflict (id) do update set checked_at = now(), problem = excluded.problem`;
		}
	}
}
