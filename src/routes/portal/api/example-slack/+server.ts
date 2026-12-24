// The stand-in Slack photo of the example accounts that go through setup (server/portal/exampleSlack.ts): seen by the example accounts, changed by those alone.
import { error, json } from '@sveltejs/kit';
import { isExample } from '$lib/portal/model';
import { settingUp } from '$lib/portal/setup';
import { configured } from '$lib/server/portal/db';
import { MAX, clearExampleSlack, exampleSlackImage, exampleSlackPhoto, setExampleSlack } from '$lib/server/portal/exampleSlack';
import { sessionPerson } from '$lib/server/portal/session';
import type { Cookies } from '@sveltejs/kit';

const owner = async (cookies: Cookies) => {
	if (!configured() || !settingUp(await sessionPerson(cookies))) error(404);
};

export async function GET({ cookies }) {
	if (!configured() || !isExample((await sessionPerson(cookies)) ?? undefined)) error(404);
	const body = await exampleSlackImage();
	if (!body) error(404);
	return new Response(new Uint8Array(body), { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600' } });
}

export async function POST({ cookies, request }) {
	await owner(cookies);
	if (Number(request.headers.get('content-length') ?? 0) > MAX) error(413, 'That picture is too large');
	const body = new Uint8Array(await request.arrayBuffer());
	if (body.length > MAX) error(413, 'That picture is too large');
	if (!(body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff)) error(400, 'Not a picture');
	await setExampleSlack(body);
	return json({ slack: await exampleSlackPhoto() });
}

export async function DELETE({ cookies }) {
	await owner(cookies);
	await clearExampleSlack();
	return json({ slack: '' });
}
