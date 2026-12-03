// Reads a scanned personal QR code (qr.ts) for whoever is checking people in, and says whose it is.
// The check-in itself is an ordinary action (setRegister for AISF, checkIn for events), so the
// same rules decide who may check whom in.
import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { isExample } from '$lib/portal/model';
import { readCode } from '$lib/portal/qr';

export async function POST({ request, cookies }) {
	if (!configured() || !env.PORTAL_QR_SECRET) error(404);
	const scanner = await sessionPerson(cookies);
	if (!scanner) error(401, 'Sign in again');
	const { code } = (await request.json()) as { code?: string };
	const personId = await readCode(env.PORTAL_QR_SECRET, String(code ?? '').slice(0, 200));
	// Real and example accounts never meet (worlds.ts).
	if (!personId || isExample(personId) !== isExample(scanner)) return json({ personId: null });
	return json({ personId });
}
