// A file copied over from an application form (a résumé, usually). Files are kept outside
// the site, in PORTAL_FILES_DIR or the database's portal.files, and handed only to people allowed to read that application:
// AISF applications to whoever directs AISF; membership applications to exec, to the
// applicant's own facilitators and to the applicant.
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { can, directsAisf, isExample } from '$lib/portal/model';
import { world } from '$lib/server/portal/worlds';

const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain; charset=utf-8' };

export async function GET({ params, cookies }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const all = await sql().begin(tx => load(tx));
	const me = all.people.find(p => p.id === personId);
	if (!me) error(401, 'Sign in again');
	// Only files from this person's side: example accounts reach example applications alone (worlds.ts).
	const d = world(all, isExample(me.id));

	const aisf = d.applications.find(a => a.id === params.id);
	const member = d.membership.find(m => m.id === params.id);
	const cohortId = d.people.find(p => p.id === member?.personId)?.cohortId;
	const allowed = aisf ? directsAisf(d, me)
		: !!member && (can(me.role, 'approvals') || member.personId === me.id || (!!cohortId && !!d.cohorts.find(c => c.id === cohortId)?.facilitatorIds.includes(me.id)));
	// The name has to be one the record lists, so nothing else in the folder can be asked for.
	const file = (aisf?.detail?.files ?? member?.files ?? []).find(item => item.name === params.name);
	if (!allowed || !file) error(404);

	// A folder on this machine first (PORTAL_FILES_DIR, how a local portal keeps them), then the
	// database's own copy (portal.files, filled by scripts/portal-files-load.mjs), which is all a deployment has.
	// Node's file module, loaded here because the project has no Node types to import it against.
	const module = 'node:fs/promises';
	const { readFile } = (await import(/* @vite-ignore */ module)) as { readFile(path: string): Promise<Uint8Array> };
	const local = await readFile(`${env.PORTAL_FILES_DIR ?? 'tmp/portal-files'}/${params.id}/${file.name}`).catch(() => null);
	const body = local ?? (await sql()<{ body: Uint8Array }[]>`select body from portal.files where application_id = ${params.id} and name = ${file.name}`)[0]?.body;
	if (!body) error(404, 'That file has not been copied over.');
	const type = TYPES[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
	// Sent in pieces: Vercel holds a response sent whole to 4.5 MB, and a few résumés are larger.
	const bytes = new Uint8Array(body);
	const PIECE = 256 * 1024;
	let sent = 0;
	const stream = new ReadableStream<Uint8Array>({
		pull(controller) {
			if (sent >= bytes.length) return controller.close();
			controller.enqueue(bytes.subarray(sent, (sent += PIECE)));
		}
	});
	return new Response(stream, {
		headers: { 'content-type': type, 'content-disposition': `${type === 'application/octet-stream' ? 'attachment' : 'inline'}; filename="${file.name.replace(/"/g, '')}"`, 'cache-control': 'private, no-store' }
	});
}
