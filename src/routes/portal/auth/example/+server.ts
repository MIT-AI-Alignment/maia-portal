// Sign in to an example account with the shared example password (PORTAL_EXAMPLE_PASSWORD), or on
// localhost with PORTAL_DEV_LOGIN, with no password at all.
// Example accounts belong to nobody and see only example records (worlds.ts), so the password
// can be handed to anyone who should try the portal. Everyone real signs in by emailed link.
// The sign-in page no longer offers them; exec open them from Operations > View as (auth/as).
import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured } from '$lib/server/portal/db';
import { EXAMPLE_ACCOUNTS, devLogin, ensureExample, examplesOpen, hash, startSession } from '$lib/server/portal/session';

export async function POST({ request, cookies, url }) {
	const open = devLogin(url);
	if (!configured() || !(open || examplesOpen())) error(404);
	const { id, password } = (await request.json()) as { id?: string; password?: string };
	const account = EXAMPLE_ACCOUNTS[String(id)];
	// Compared as hashes, so the time taken says nothing about how much of the password was right.
	const right = open || (examplesOpen() && (await hash(String(password ?? ''))) === (await hash(env.PORTAL_EXAMPLE_PASSWORD ?? '')));
	if (!account || !right) {
		// A wrong guess costs a second.
		await new Promise(resolve => setTimeout(resolve, 1000));
		error(401, 'Wrong password');
	}
	await ensureExample(String(id));
	await startSession(cookies, url, String(id));
	return json({ ok: true });
}
