// Fills in profile photos from MAIA's Slack, finding each person's account as slackPeople.ts does (by the
// email on the roster, else by a full name only one person holds). A photo set any other way is left alone,
// except a broken /portal-photos/ path; one taken from Slack is kept up to date. Runs at most every six hours
// after a sync that worked, when someone opens the portal or the Atlas cron calls.
//   ATLAS_SLACK_TOKEN     the Atlas bot token (scopes users:read, users:read.email)
//   PORTAL_SLACK_PHOTOS   whose photos the sync takes: "all", or a comma-separated list of people's ids; unset means none.
//                         A database of invented people must never be set to "all": an invented
//                         email can belong to a real person in Slack.
import { env } from '$env/dynamic/private';
import { isExample } from '$lib/portal/model';
import { slackMatch, type SlackMember } from '$lib/portal/slackMatch';
import { sql } from './db';
import { photoAccount } from './slackPeople';
import { exampleSlackPhoto } from './exampleSlack';
import { settingUp } from '$lib/portal/setup';

const EVERY = 6 * 60 * 60 * 1000;
const FROM_SLACK = /^https:\/\/avatars\.slack-edge\.com\//;
// Files in static/portal-photos, which never reach a deployment (.vercelignore): a broken picture there, so
// Slack may replace it. Photos under /portal/api/photo/ or /images/ are left alone like any other.
const REPLACEABLE = /^\/portal-photos\//;
let last = 0;

type Listed = {
	id: string; deleted?: boolean; is_bot?: boolean; real_name?: string;
	profile?: { email?: string; real_name?: string; display_name?: string; image_192?: string; is_custom_image?: boolean };
};

/** Everyone in the Slack workspace, and the picture of each who has uploaded one, by Slack id. */
async function workspace(): Promise<{ members: SlackMember[]; pictures: Map<string, string> }> {
	const members: SlackMember[] = [];
	const pictures = new Map<string, string>();
	let cursor = '';
	do {
		const response = await fetch(`https://slack.com/api/users.list?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, {
			headers: { authorization: `Bearer ${env.ATLAS_SLACK_TOKEN}` }, signal: AbortSignal.timeout(15000)
		});
		const page = (await response.json()) as { ok: boolean; error?: string; members?: Listed[]; response_metadata?: { next_cursor?: string } };
		if (!page.ok) throw new Error(`Slack responded ${page.error}`);
		for (const member of page.members ?? []) {
			if (member.deleted || member.is_bot || member.id === 'USLACKBOT') continue;
			const { email, real_name, display_name, image_192, is_custom_image } = member.profile ?? {};
			members.push({ id: member.id, email, names: [member.real_name, real_name, display_name].filter((name): name is string => !!name) });
			if (image_192 && is_custom_image) pictures.set(member.id, image_192);
		}
		cursor = page.response_metadata?.next_cursor ?? '';
	} while (cursor);
	return { members, pictures };
}

const allowed = () => (env.PORTAL_SLACK_PHOTOS || '').split(',').map(id => id.trim()).filter(Boolean);

/** One person's picture, taken from Slack now. `none`: their Slack account has no picture. `missing`: no Slack account
 * is certainly theirs. `off`: the portal does not take this person's photo from Slack. `error`: Slack did not answer. */
type Found = { photo: 'added' | 'none' | 'missing' | 'off' | 'error'; /** The picture on their Slack profile now, for someone changing the one they have. */ slack?: string };
/** Whoever asks is signed in and waiting on their own photo, so this works for them wherever PORTAL_SLACK_PHOTOS is set, whoever it lists.
 * `look`: what their Slack profile shows now, saving nothing. `was`: they are changing their photo, and Slack showed this one before,
 * so whatever differs from it is theirs to use here too, even over a photo that did not come from Slack. */
export async function checkPhoto(personId: string, { look = false, was }: { look?: boolean; was?: string } = {}): Promise<Found> {
	const [person] = await sql()<{ photo: string | null }[]>`select photo from portal.people where id = ${personId}`;
	if (person?.photo && !look && was === undefined) return { photo: 'added' };
	if (person && settingUp(personId)) {
		const slack = await exampleSlackPhoto();
		if (look || !slack || slack === was) return { photo: 'none', slack };
		await sql()`update portal.people set photo = ${slack} where id = ${personId}`;
		return { photo: 'added', slack };
	}
	const who = allowed();
	if (!person || isExample(personId) || !env.ATLAS_SLACK_TOKEN || !who.length) return { photo: 'off' };
	try {
		const slackId = await photoAccount(personId);
		if (!slackId) return { photo: 'missing' };
		const response = await fetch(`https://slack.com/api/users.info?user=${encodeURIComponent(slackId)}`, {
			headers: { authorization: `Bearer ${env.ATLAS_SLACK_TOKEN}` }, signal: AbortSignal.timeout(15000)
		});
		const body = (await response.json()) as { ok: boolean; error?: string; user?: Listed };
		if (!body.ok) throw new Error(`Slack responded ${body.error}`);
		const { image_192, is_custom_image } = body.user?.profile ?? {};
		const slack = image_192 && is_custom_image ? image_192 : '';
		if (look || !slack || slack === was) return { photo: 'none', slack };
		await sql()`update portal.people set photo = ${slack} where id = ${personId}`;
		return { photo: 'added', slack };
	} catch (error) {
		console.error('Slack photo check failed', error instanceof Error ? error.message : error);
		return { photo: 'error' };
	}
}

export function syncPhotos(): Promise<void> | undefined {
	const who = allowed();
	if (!env.ATLAS_SLACK_TOKEN || !who.length || Date.now() - last < EVERY) return;
	// Held while this runs so a second request does not start another; let go again if it fails.
	const before = last;
	last = Date.now();
	return (async () => {
		try {
			const { members, pictures } = await workspace();
			const roster = await sql()<{ id: string; name: string; email: string; photo: string | null }[]>`select id, name, email, photo from portal.people`;
			// Who is who in Slack as already settled (slackPeople.ts), else by address or full name (slackMatch.ts).
			const kept = new Map((await sql()<{ person_id: string; slack_id: string }[]>`select person_id, slack_id from portal.slack_people`).map(row => [row.person_id, row.slack_id]));
			let updated = 0;
			for (const person of roster) {
				if (isExample(person.id) || !(who.includes('all') || who.includes(person.id))) continue;
				if (person.photo && !FROM_SLACK.test(person.photo) && !REPLACEABLE.test(person.photo)) continue;
				const slackId = kept.get(person.id) ?? slackMatch(person, roster, members)?.id;
				const photo = slackId && pictures.get(slackId);
				if (photo && photo !== person.photo) {
					await sql()`update portal.people set photo = ${photo} where id = ${person.id}`;
					updated += 1;
				}
			}
			console.log(`Slack photo sync: ${updated} updated from Slack, ${pictures.size} Slack pictures available`);
		} catch (error) {
			last = before;
			console.error('Slack photo sync failed', error instanceof Error ? error.message : error);
		}
	})();
}
