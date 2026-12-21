// When someone is added to a project, Atlas invites them to the project's Slack channel. When a project's channel
// is set or changed, everyone on the project is invited to it. Nothing is taken away when someone leaves.
// Uses Atlas's bot token (ATLAS_SLACK_TOKEN; SLACK_BOT_TOKEN if that is unset), which needs channels:read,
// groups:read, channels:join, channels:manage and groups:write as well as Atlas's own scopes. Slack lets a bot
// invite people to a private channel only once the bot is in it, so each team- channel needs Atlas added by hand
// (/invite @Atlas). Without a token this does nothing.
import { env } from '$env/dynamic/private';
import type { Database, Person, Project } from '$lib/portal/model';
import { slackIdOf } from './slackPeople.ts';

export const slackToken = () => env.ATLAS_SLACK_TOKEN || env.SLACK_BOT_TOKEN || '';
export const connected = () => ({ slack: !!slackToken() });

const on = (project: Project) => (project.status === 'active' ? [...project.leadIds, ...project.contributorIds] : []);
// The channel's id when known, so a channel renamed in Slack and renamed here to match is not a new channel.
const channelOf = (project: Project) => project.facts?.slackId || project.facts?.slack || '';

/** Everyone a change put on a live project who was not on it before, and everyone on a project whose channel the
 * change set or replaced. */
export function added(before: Database, after: Database): { project: Project; person: Person }[] {
	return after.projects.flatMap(project => {
		const earlier = before.projects.find(p => p.id === project.id) ?? { ...project, status: 'closed' as const };
		const newChannel = !!project.facts?.slack && channelOf(earlier) !== channelOf(project);
		const was = new Set(newChannel ? [] : on(earlier));
		return on(project).filter(id => !was.has(id)).flatMap(id => {
			const person = after.people.find(p => p.id === id);
			return person?.email ? [{ project, person }] : [];
		});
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

async function toSlack(project: Project, person: Person) {
	const name = project.facts!.slack!;
	const userId = (await slackIdOf(person.id).catch(() => undefined)) ?? (await slack('users.lookupByEmail', { email: person.email })).user?.id;
	if (!userId) return console.error('Portal Slack: no Slack account for', person.id);
	const channel = await findChannel(name, project.facts?.slackId);
	// A private channel Atlas is not in is invisible to it.
	if (!channel) return console.error(`Portal Slack: #${name} not found (archived, misspelled, or private without Atlas in it)`);
	if (!channel.private) await slack('conversations.join', { channel: channel.id });
	const invited = await slack('conversations.invite', { channel: channel.id, users: userId });
	if (!invited.ok && invited.error !== 'already_in_channel') console.error(`Portal Slack: could not add ${person.id} to #${name}:`, invited.error);
}

/** Invite everyone a change put on a project to its Slack channel. Failures are logged, never thrown. */
export async function grantAccess(before: Database, after: Database) {
	if (!connected().slack) return;
	for (const { project, person } of added(before, after)) {
		if (project.facts?.slack) await toSlack(project, person).catch(error => console.error('Portal Slack failed', error));
	}
}
