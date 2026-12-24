// Finds people in MAIA's Slack (slackMatch.ts says how) and remembers who is who in portal.slack_people,
// so each person is worked out once. A row written by hand (how = 'hand') is never replaced.
import { env } from '$env/dynamic/private';
import { sql } from './db.ts';
import { accountOf, addedEmails } from './signInEmails.ts';
import { slackMatch, type SlackMember } from '../../portal/slackMatch.ts';

const EVERY = 10 * 60 * 1000;
let held: { at: number; members: SlackMember[] } | undefined;

type Listed = { id: string; deleted?: boolean; is_bot?: boolean; real_name?: string; profile?: { email?: string; real_name?: string; display_name?: string } };

/** Everyone with an account in the workspace, read at most every ten minutes, or as often as `within` says. */
async function members(within = EVERY): Promise<SlackMember[]> {
	if (held && Date.now() - held.at < within) return held.members;
	const found: SlackMember[] = [];
	let cursor = '';
	do {
		const response = await fetch(`https://slack.com/api/users.list?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, {
			headers: { authorization: `Bearer ${env.ATLAS_SLACK_TOKEN}` }, signal: AbortSignal.timeout(15000)
		});
		const page = (await response.json()) as { ok: boolean; error?: string; members?: Listed[]; response_metadata?: { next_cursor?: string } };
		if (!page.ok) throw new Error(`Slack responded ${page.error}`);
		for (const member of page.members ?? []) {
			if (member.deleted || member.is_bot || member.id === 'USLACKBOT') continue;
			const names = [member.real_name, member.profile?.real_name, member.profile?.display_name].filter((name): name is string => !!name);
			found.push({ id: member.id, email: member.profile?.email, names });
		}
		cursor = page.response_metadata?.next_cursor ?? '';
	} while (cursor);
	held = { at: Date.now(), members: found };
	return found;
}

/** The one account under an address this person confirmed. */
async function byAdded(personId: string, everyone: SlackMember[]) {
	const added = await addedEmails(personId);
	const theirs = everyone.filter(member => member.email && added.includes(member.email.toLowerCase()));
	return theirs.length === 1 ? theirs[0].id : undefined;
}

/** This person's Slack account, or nothing when none is certainly theirs. */
export async function slackIdOf(personId: string): Promise<string | undefined> {
	if (!env.ATLAS_SLACK_TOKEN) return undefined;
	const [kept] = await sql()<{ slack_id: string }[]>`select slack_id from portal.slack_people where person_id = ${personId}`;
	if (kept) return kept.slack_id;
	const roster = await sql()<{ id: string; name: string; email: string }[]>`select id, name, email from portal.people`;
	const person = roster.find(one => one.id === personId);
	if (!person) return undefined;
	const everyone = await members().catch(() => []);
	const match = slackMatch(person, roster, everyone);
	// By address only, theirs on the roster or one they confirmed (emailChange.ts): a sign-in code goes to this account, and it acts as
	// this person. Anyone else is linked by hand.
	const id = match?.how === 'email' ? match.id : await byAdded(personId, everyone);
	if (!id) return undefined;
	await sql()`insert into portal.slack_people (person_id, slack_id, how) values (${personId}, ${id}, 'email') on conflict do nothing`;
	return id;
}

/** The Slack account to take someone's photo from: theirs by address, else the only one with their full name (slackMatch.ts).
 * Never for messages or sign-in. Throws when Slack does not answer, so that is not taken for having no account. */
export async function photoAccount(personId: string): Promise<string | undefined> {
	const [kept] = await sql()<{ slack_id: string }[]>`select slack_id from portal.slack_people where person_id = ${personId}`;
	if (kept) return kept.slack_id;
	const roster = await sql()<{ id: string; name: string; email: string }[]>`select id, name, email from portal.people`;
	const person = roster.find(one => one.id === personId);
	// Someone not found may have joined since the list was read, and is waiting on the setup page: read it again after a minute.
	return person && (slackMatch(person, roster, await members()) ?? slackMatch(person, roster, await members(60_000)))?.id;
}

/** The person on the roster a Slack account belongs to: the one it was matched to, or the one with its address. */
export async function personOfSlack(slackId: string, email?: string): Promise<string | undefined> {
	const [kept] = await sql()<{ person_id: string }[]>`select person_id from portal.slack_people where slack_id = ${slackId}`;
	if (kept) return kept.person_id;
	return email ? (await accountOf(email))?.id : undefined;
}
