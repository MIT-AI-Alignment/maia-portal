import { json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { endSession } from '$lib/server/portal/session';

export async function POST({ cookies }) {
	if (configured()) await endSession(cookies);
	return json({ ok: true });
}
