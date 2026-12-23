// When someone is added to a project, Atlas invites them to the project's Slack channel, or on a project with roles
// to the channels of the roles they are given (channelRosters). When a channel is set or changed, everyone who belongs in it is invited. Nothing is taken away when someone leaves.
// Uses Atlas's bot token (ATLAS_SLACK_TOKEN; SLACK_BOT_TOKEN if that is unset), which needs channels:read,
// groups:read, channels:join, channels:manage and groups:write as well as Atlas's own scopes. Slack lets a bot
// invite people to a private channel only once the bot is in it, so each team- channel needs Atlas added by hand
// (/invite @Atlas). Without a token this does nothing.
import { env } from '$env/dynamic/private';
import type { Database, Person, Project, SlackChannel } from '$lib/portal/model';
import { channelRosters } from '$lib/portal/projects';
import { slackIdOf } from './slackPeople.ts';

export const slackToken = () => env.ATLAS_SLACK_TOKEN || env.SLACK_BOT_TOKEN || '';
export const connected = () => ({ slack: !!slackToken() });

// The channel's id when known, so a channel renamed in Slack and renamed here to match is not a new channel.
const key = (channel: SlackChannel) => channel.id || channel.name;

/** Everyone a change put in a live project's channel who did not belong in it before: people who joined or were given a role,
 * and everyone who belongs in a channel the change set or replaced. */
export function added(before: Database, after: Database): { project: Project; person: Person; channel: SlackChannel }[] {
	return after.projects.flatMap(project => {
		const earlier = before.projects.find(p => p.id === project.id);
		const were = new Map((earlier ? channelRosters(earlier) : []).map(row => [key(row.channel), row.personIds]));
		return channelRosters(project).flatMap(({ channel, personIds }) => personIds.filter(id => !were.get(key(channel))?.includes(id)).flatMap(id => {
			const person = after.people.find(p => p.id === id);
			return person?.email ? [{ project, person, channel }] : [];
		}));
	});
}

type Answer = { ok: boolean; error?: string; user?: { id: string }; channel?: { id: string; name: string; is_private?: boolean }; channels?: { id: string; name: string; is_private?: boolean }[]; response_metadata?: { next_cursor?: string } };

async function slack(method: string, body: Record<string, string>): Promise<Answer> {
	const response = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST', headers: { authorization: `Bearer ${slackToken()}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body), signal: AbortSignal.timeout(8000)
	});
	return (await response.json()) as Answer;
}

/** A channel's name from its id, when the portal can reach Slack. */
export async function channelName(id: string): Promise<string> {
	if (!slackToken()) return '';
	const info = await slack('conversations.info', { channel: id }).catch((): Answer => ({ ok: false }));
	return info.ok ? info.channel?.name ?? '' : '';
}

/** The channel's id and whether it is private: from the id the project keeps, else by its name. */
async function findChannel(name: string, id?: string): Promise<{ id: string; private: boolean } | undefined> {
	if (id) {
		const info = await slack('conversations.info', { channel: id });
		if (info.ok && info.channel) return { id, private: !!info.channel.is_private };
	}
	for (let cursor = ''; ; ) {
		const page = await slack('conversations.list', { limit: '1000', exclude_archived: 'true', types: 'public_channel,private_channel', ...(cursor ? { cursor } : {}) });
		const found = page.channels?.find(item => item.name === name);
		if (found) return { id: found.id, private: !!found.is_private };
		cursor = page.response_metadata?.next_cursor ?? '';
		if (!cursor) return undefined;
	}
}

async function toSlack({ name, id }: SlackChannel, person: Person) {
	const userId = (await slackIdOf(person.id).catch(() => undefined)) ?? (await slack('users.lookupByEmail', { email: person.email })).user?.id;
	if (!userId) return console.error('Portal Slack: no Slack account for', person.id);
	const channel = await findChannel(name, id);
	// A private channel Atlas is not in is invisible to it.
	if (!channel) return console.error(`Portal Slack: #${name} not found (archived, misspelled, or private without Atlas in it)`);
	if (!channel.private) await slack('conversations.join', { channel: channel.id });
	const invited = await slack('conversations.invite', { channel: channel.id, users: userId });
	if (!invited.ok && invited.error !== 'already_in_channel') console.error(`Portal Slack: could not add ${person.id} to #${name}:`, invited.error);
}

/** Invite everyone a change put on a project to its Slack channel. Failures are logged, never thrown. */
export async function grantAccess(before: Database, after: Database) {
	if (!connected().slack) return;
	for (const { channel, person } of added(before, after)) {
		await toSlack(channel, person).catch(error => console.error('Portal Slack failed', error));
	}
}
