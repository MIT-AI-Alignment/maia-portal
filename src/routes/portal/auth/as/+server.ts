// View as (Operations): an exec looks at the portal through one of the example accounts and comes back,
// without signing out. The exec's own session stays; a second cookie names the account (session.ts).
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { EXAMPLE_IDS, ensureExample, maySwitch, setViewAs, signedIn } from '$lib/server/portal/session';

export async function POST({ request, cookies, url }) {
	if (!configured()) error(404);
	if (!(await maySwitch(await signedIn(cookies)))) error(403);
	const { id } = (await request.json()) as { id?: string | null };
	if (id && !EXAMPLE_IDS.includes(id)) error(400);
	if (id) await ensureExample(id);
	setViewAs(cookies, url, id ?? null);
	return json({ ok: true });
}
