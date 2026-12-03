// A file copied over from an application form (a résumé, usually). Files are kept outside
// the site, in PORTAL_FILES_DIR, and handed only to people allowed to read that application:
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
	const allowed = aisf ? directsAisf(me)
		: !!member && (can(me.role, 'approvals') || member.personId === me.id || (!!cohortId && !!d.cohorts.find(c => c.id === cohortId)?.facilitatorIds.includes(me.id)));
	// The name has to be one the record lists, so nothing else in the folder can be asked for.
	const file = (aisf?.detail?.files ?? member?.files ?? []).find(item => item.name === params.name);
	if (!allowed || !file) error(404);

	// Node's file module, loaded here because the project has no Node types to import it against.
	const module = 'node:fs/promises';
	const { readFile } = (await import(/* @vite-ignore */ module)) as { readFile(path: string): Promise<Uint8Array> };
	const body = await readFile(`${env.PORTAL_FILES_DIR ?? 'tmp/portal-files'}/${params.id}/${file.name}`).catch(() => null);
	if (!body) error(404, 'That file has not been copied over.');
	const type = TYPES[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
	return new Response(new Uint8Array(body), {
		headers: { 'content-type': type, 'content-disposition': `${type === 'application/octet-stream' ? 'attachment' : 'inline'}; filename="${file.name.replace(/"/g, '')}"`, 'cache-control': 'private, no-store' }
	});
}
