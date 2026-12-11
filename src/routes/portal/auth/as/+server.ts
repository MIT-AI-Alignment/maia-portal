// View as (Admin): an exec looks at the portal through one of the example accounts and comes back,
// without signing out. The exec's own session stays; a second cookie names the account (session.ts).
// David alone can name a real person instead; nothing can be changed while he does (hooks.server.ts).
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { EXAMPLE_IDS, ensureExample, maySwitch, mayViewAs, setViewAs, signedIn } from '$lib/server/portal/session';

export async function POST({ request, cookies, url }) {
	if (!configured()) error(404);
	const own = await signedIn(cookies);
	if (!(await maySwitch(own))) error(403);
	const { id } = (await request.json()) as { id?: string | null };
	if (id && (typeof id !== 'string' || !(await mayViewAs(own, id)))) error(403);
	if (id && EXAMPLE_IDS.includes(id)) await ensureExample(id);
	setViewAs(cookies, url, id ?? null);
	return json({ ok: true });
}
