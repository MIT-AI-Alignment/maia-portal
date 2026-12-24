// The Slack profile photo of the example accounts that go through setup. They have no Slack, so their setup page has a stand-in profile to put
// a photo on (setup/ExampleSlack.svelte), and the photo check reads it from here as it reads everyone else's from Slack.
// Nothing reaches the real Slack, and it is cleared each time one of them is opened (session.ts).
import { sql } from './db';
import { hash } from './session';

// Named in session.ts too, which clears it.
const NAME = 'example-slack.jpg';
export const MAX = 300_000;

export async function exampleSlackImage(): Promise<Uint8Array | undefined> {
	const [row] = await sql()<{ body: Uint8Array }[]>`select body from portal.photos where name = ${NAME}`;
	return row?.body;
}

/** Its address, which changes with the picture; empty when the profile has none. */
export async function exampleSlackPhoto(): Promise<string> {
	const body = await exampleSlackImage();
	return body ? `/portal/api/example-slack/?v=${(await hash(Array.from(body).join())).slice(0, 12)}` : '';
}

export async function setExampleSlack(body: Uint8Array) {
	await sql()`insert into portal.photos (name, type, body) values (${NAME}, 'image/jpeg', ${body as never}) on conflict (name) do update set body = excluded.body`;
}

export const clearExampleSlack = () => sql()`delete from portal.photos where name = ${NAME}`;
