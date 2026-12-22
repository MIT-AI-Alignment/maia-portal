// Where Slack tells the portal that someone pressed a button in a message from Atlas, or on its Home tab (the
// Request URL under Interactivity in the Slack app's settings; no final slash on the hosted portal), and where its
// Events API brings messages Atlas should answer: a direct message, a mention in a channel, or any message in #exec-atlas (the Request URL
// under Event Subscriptions, the same address; server/portal/ask.ts). Every call is checked against the app's signing
// secret, ATLAS_SIGNING_SECRET; without the secret this address does not exist. Slack wants an answer within
// three seconds, so the answer goes at once and the work carries on after it (server/portal/atlas.ts, `pressed`).
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured } from '$lib/server/portal/db';
import { pressed, type Press } from '$lib/server/portal/atlas';
import { waitUntil } from '$lib/server/portal/later';
import { answer, type SlackEvent } from '$lib/server/portal/ask';
import { EXEC_ATLAS } from '$lib/portal/execNotes';

// An answer can take a few look-ups, and it is worked out after Slack has been answered, within this function's time.
export const config = { maxDuration: 120 };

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

	// Events come as JSON; button presses as a form.
	if (request.headers.get('content-type')?.startsWith('application/json')) {
		let body: { type?: string; challenge?: string; event?: SlackEvent };
		try {
			body = JSON.parse(raw);
		} catch {
			error(400);
		}
		if (body.type === 'url_verification') return new Response(body.challenge ?? '', { headers: { 'content-type': 'text/plain' } });
		// Slack sends an event again when the first answer was slow; the first is already being answered.
		const retry = request.headers.has('x-slack-retry-num');
		const event = body.event;
		// Slack sends every message from the private channels Atlas is in (message.groups). Only #exec-atlas's are read.
		if (body.type === 'event_callback' && event && !retry && (event.type === 'app_mention' || (event.type === 'message' && (event.channel_type === 'im' || event.channel === EXEC_ATLAS))))
			waitUntil(answer(event).catch(problem => console.error('Atlas could not answer a message', problem)));
		return new Response(null, { status: 200 });
	}

	let press: Press;
	try {
		press = JSON.parse(new URLSearchParams(raw).get('payload') ?? '');
	} catch {
		error(400);
	}
	waitUntil(pressed(press).catch(problem => console.error('Atlas could not act on a button', problem)));
	return new Response(null, { status: 200 });
}
