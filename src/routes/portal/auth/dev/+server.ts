// Sign in as anyone on the roster without proof. Only answers on localhost with
// PORTAL_DEV_LOGIN=true, so each role's view can be checked while developing.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { devLogin, startSession } from '$lib/server/portal/session';

const DEMO_EXEC = 'demo-exec';

export async function POST({ request, cookies, url }) {
	if (!configured() || !devLogin(url)) error(404);
	const { id } = (await request.json()) as { id: string };
	// DEMO, to be removed: a stand-in exec account that belongs to nobody, so the exec view can be
	// shown without signing in as a real exec. It is made the first time it is asked for.
	if (id === DEMO_EXEC) {
		await sql()`
			insert into portal.people (id, name, email, role, year, course, joined)
			values (${DEMO_EXEC}, 'Exec (demo)', 'demo-exec@example.org', 'exec', '', '', ${new Date().toISOString().slice(0, 10)})
			on conflict (id) do nothing`;
	}
	const [person] = await sql()<{ id: string }[]>`select id from portal.people where id = ${String(id)}`;
	if (!person) error(404, 'Not on the roster');
	await startSession(cookies, url, person.id);
	return json({ ok: true });
}
