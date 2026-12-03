// Fills in profile photos from MAIA's Slack, matching people by the email on the roster.
// A photo set any other way is left alone; one taken from Slack is kept up to date. Runs
// at most every six hours, when someone opens the portal.
//   ATLAS_SLACK_TOKEN     the Atlas bot token (scopes users:read, users:read.email)
//   PORTAL_SLACK_PHOTOS   "all", or a comma-separated list of people's ids; unset means none.
//                         A database of invented people must never be set to "all": an invented
//                         email can belong to a real person in Slack.
import { env } from '$env/dynamic/private';
import { isExample } from '$lib/portal/model';
import { sql } from './db';

const EVERY = 6 * 60 * 60 * 1000;
const FROM_SLACK = /^https:\/\/avatars\.slack-edge\.com\//;
let last = 0;

type Member = { deleted?: boolean; is_bot?: boolean; profile?: { email?: string; image_192?: string; is_custom_image?: boolean } };

/** Everyone in the Slack workspace who has uploaded a picture, by email. */
async function pictures(): Promise<Map<string, string>> {
	const found = new Map<string, string>();
	let cursor = '';
	do {
		const response = await fetch(`https://slack.com/api/users.list?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, {
			headers: { authorization: `Bearer ${env.ATLAS_SLACK_TOKEN}` }, signal: AbortSignal.timeout(15000)
		});
		const page = (await response.json()) as { ok: boolean; error?: string; members?: Member[]; response_metadata?: { next_cursor?: string } };
		if (!page.ok) throw new Error(`Slack responded ${page.error}`);
		for (const member of page.members ?? []) {
			const { email, image_192, is_custom_image } = member.profile ?? {};
			if (!member.deleted && !member.is_bot && email && image_192 && is_custom_image) found.set(email.toLowerCase(), image_192);
		}
		cursor = page.response_metadata?.next_cursor ?? '';
	} while (cursor);
	return found;
}

export function syncPhotos(): Promise<void> | undefined {
	const who = (env.PORTAL_SLACK_PHOTOS || '').split(',').map(id => id.trim()).filter(Boolean);
	if (!env.ATLAS_SLACK_TOKEN || !who.length || Date.now() - last < EVERY) return;
	last = Date.now();
	return (async () => {
		try {
			const found = await pictures();
			const people = await sql()<{ id: string; email: string; photo: string | null }[]>`select id, email, photo from portal.people`;
			for (const person of people) {
				if (isExample(person.id) || !(who.includes('all') || who.includes(person.id))) continue;
				if (person.photo && !FROM_SLACK.test(person.photo)) continue;
				const photo = found.get(person.email.toLowerCase());
				if (photo && photo !== person.photo) await sql()`update portal.people set photo = ${photo} where id = ${person.id}`;
			}
		} catch (error) {
			console.error('Slack photo sync failed', error instanceof Error ? error.message : error);
		}
	})();
}
