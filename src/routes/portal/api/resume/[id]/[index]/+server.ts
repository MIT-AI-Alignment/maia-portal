// The résumé attached to a membership application's Airtable row, passed through so it can be shown
// beside the application: Airtable's own links may download the file instead of showing it, and they
// expire after a few hours. Handed only to people allowed to read that application (as in api/file).
import { error } from '@sveltejs/kit';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { can, isExample } from '$lib/portal/model';
import { world } from '$lib/server/portal/worlds';

const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain; charset=utf-8' };

export async function GET({ params, cookies, fetch }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const all = await sql().begin(tx => load(tx));
	const me = all.people.find(p => p.id === personId);
	if (!me) error(401, 'Sign in again');
	const d = world(all, isExample(me.id));
	const member = d.membership.find(m => m.id === params.id);
	const cohortId = d.people.find(p => p.id === member?.personId)?.cohortId;
	const allowed = !!member && (can(me.role, 'approvals') || (member.personId !== me.id && !!cohortId && !!d.cohorts.find(c => c.id === cohortId)?.facilitatorIds.includes(me.id)));
	const file = member?.airtable?.resume?.[Number(params.index)];
	// Only Airtable's own attachment links are fetched, so this cannot be pointed anywhere else.
	if (!allowed || !file || !/^https:\/\/[a-z0-9.-]*airtable(usercontent)?\.com\//.test(file.url)) error(404);

	const upstream = await fetch(file.url);
	if (!upstream.ok || !upstream.body) error(502, 'Airtable did not send the file. It may need the next sync for a fresh link.');
	const byName = TYPES[file.name.split('.').pop()?.toLowerCase() ?? ''];
	const type = byName ?? upstream.headers.get('content-type') ?? 'application/octet-stream';
	const shown = type === 'application/pdf' || type.startsWith('image/') || type.startsWith('text/plain');
	return new Response(upstream.body, {
		headers: { 'content-type': type, 'content-disposition': `${shown ? 'inline' : 'attachment'}; filename="${file.name.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'cache-control': 'private, no-store' }
	});
}
