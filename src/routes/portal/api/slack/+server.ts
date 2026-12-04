// Where Slack tells the portal that someone pressed a button in a message from Atlas, or on its Home tab (the
// Request URL under Interactivity in the Slack app's settings; no final slash on the hosted portal). Every call is checked against the app's signing
// secret, ATLAS_SIGNING_SECRET; without the secret this address does not exist. Slack wants an answer within
// three seconds, so the answer goes at once and the work carries on after it (server/portal/atlas.ts, `pressed`).
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured } from '$lib/server/portal/db';
import { pressed, type Press } from '$lib/server/portal/atlas';
import { waitUntil } from '$lib/server/portal/later';

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');

export async function POST({ request }) {
	const secret = env.ATLAS_SIGNING_SECRET;
	if (!configured() || !secret) error(404);
	const raw = await request.text();
	const stamp = request.headers.get('x-slack-request-timestamp') ?? '';
	const given = request.headers.get('x-slack-signature') ?? '';
	// Older than five minutes is a replay.
	if (!/^\d+$/.test(stamp) || Math.abs(Date.now() / 1000 - Number(stamp)) > 300) error(401);
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	const expected = `v0=${hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`v0:${stamp}:${raw}`)))}`;
	// Compared in full, whatever differs, so the time taken says nothing about where.
	let differs = given.length ^ expected.length;
	for (let i = 0; i < expected.length; i++) differs |= expected.charCodeAt(i) ^ (given.charCodeAt(i) || 0);
	if (differs) error(401);

	let press: Press;
	try {
		press = JSON.parse(new URLSearchParams(raw).get('payload') ?? '');
	} catch {
		error(400);
	}
	waitUntil(pressed(press).catch(problem => console.error('Atlas could not act on a button', problem)));
	return new Response(null, { status: 200 });
}
