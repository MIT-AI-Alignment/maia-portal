// The phone app (native.ts) says where push notifications reach this person: the token Apple or Google gave
// the app on this phone. Signing in on a phone as someone else moves the phone to them.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { isExample } from '$lib/portal/model';

export async function POST({ cookies, request }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const { platform, token } = (await request.json()) as { platform?: string; token?: string };
	if ((platform !== 'ios' && platform !== 'android') || typeof token !== 'string' || !/^[\w:.-]{20,4096}$/.test(token)) error(400, 'Not a device');
	// Example accounts belong to nobody: nothing is ever pushed to them.
	if (isExample(personId)) return json({ ok: true });
	await sql()`
		insert into portal.devices (token, person_id, platform) values (${token}, ${personId}, ${platform})
		on conflict (token) do update set person_id = excluded.person_id, platform = excluded.platform, seen_at = now()`;
	return json({ ok: true });
}
