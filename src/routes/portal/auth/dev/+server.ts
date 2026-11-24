// Sign in as anyone on the roster without proof. Only answers on localhost with
// PORTAL_DEV_LOGIN=true, so each role's view can be checked while developing.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { devLogin, startSession } from '$lib/server/portal/session';

export async function POST({ request, cookies, url }) {
	if (!configured() || !devLogin(url)) error(404);
	const { id } = (await request.json()) as { id: string };
	const [person] = await sql()<{ id: string }[]>`select id from portal.people where id = ${String(id)}`;
	if (!person) error(404, 'Not on the roster');
	await startSession(cookies, url, person.id);
	return json({ ok: true });
}
