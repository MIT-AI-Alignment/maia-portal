// A profile photo brought over from Airtable or the website (scripts/portal-photos.mjs). They are real
// people's faces, so they are kept out of the repository and handed only to real people who are signed in, also while they look
// through an example account.
import { error } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { signedIn } from '$lib/server/portal/session';
import { isExample } from '$lib/portal/model';

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

export async function GET({ params, cookies }) {
	if (!configured() || !/^[\w.-]+$/.test(params.name)) error(404);
	const personId = await signedIn(cookies);
	if (!personId || isExample(personId)) error(404);

	// The folder on this machine first (static/portal-photos, how a local portal keeps them), then the
	// database's own copy (portal.photos, filled by scripts/portal-photos-load.mjs), which is all a deployment has.
	const module = 'node:fs/promises';
	const { readFile } = (await import(/* @vite-ignore */ module)) as { readFile(path: string): Promise<Uint8Array> };
	const local = await readFile(`static/portal-photos/${params.name}`).catch(() => null);
	const kept = local ? undefined : (await sql()<{ type: string; body: Uint8Array }[]>`select type, body from portal.photos where name = ${params.name}`)[0];
	const body = local ?? kept?.body;
	if (!body) error(404);
	const type = kept?.type ?? TYPES[params.name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
	return new Response(new Uint8Array(body), { headers: { 'content-type': type, 'cache-control': 'private, max-age=86400' } });
}
