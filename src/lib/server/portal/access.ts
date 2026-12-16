// When someone is added to a project they are added to its Slack channel. Nothing is taken away when they
// leave. Needs SLACK_BOT_TOKEN (a bot with channels:read, groups:read, channels:join, channels:manage,
// groups:write and users:read.email); without it this does nothing.
import { env } from '$env/dynamic/private';
import type { Database, Person, Project } from '$lib/portal/model';

export const connected = () => ({ slack: !!env.SLACK_BOT_TOKEN });

const on = (project: Project) => (project.status === 'active' ? [...project.leadIds, ...project.contributorIds] : []);
/** Everyone a change put on a live project who was not on it before. */
export function added(before: Database, after: Database): { project: Project; person: Person }[] {
	return after.projects.flatMap(project => {
		const earlier = before.projects.find(p => p.id === project.id) ?? { ...project, status: 'closed' as const };
		const was = new Set(on(earlier));
		return on(project).filter(id => !was.has(id)).flatMap(id => {
			const person = after.people.find(p => p.id === id);
			return person?.email ? [{ project, person }] : [];
		});
	});
}

async function slack(method: string, body: Record<string, string>) {
	const response = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST', headers: { authorization: `Bearer ${env.SLACK_BOT_TOKEN}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body), signal: AbortSignal.timeout(8000)
	});
	return (await response.json()) as { ok: boolean; error?: string; user?: { id: string }; channel?: { id: string; name: string }; channels?: { id: string; name: string }[]; response_metadata?: { next_cursor?: string } };
}

/** A channel's name from its id, when the portal can reach Slack. */
export async function channelName(id: string): Promise<string> {
	if (!env.SLACK_BOT_TOKEN) return '';
	const info = await slack('conversations.info', { channel: id }).catch(() => ({ ok: false }) as { ok: boolean; channel?: { name: string } });
	return info.ok ? info.channel?.name ?? '' : '';
}

async function toSlack(channel: string, email: string) {
	const user = await slack('users.lookupByEmail', { email });
	if (!user.ok || !user.user) return console.error('Portal Slack: no account for', email, user.error);
	let id = '';
	for (let cursor = ''; !id; ) {
		const page = await slack('conversations.list', { limit: '1000', exclude_archived: 'true', types: 'public_channel,private_channel', ...(cursor ? { cursor } : {}) });
		id = page.channels?.find(item => item.name === channel)?.id ?? '';
		cursor = page.response_metadata?.next_cursor ?? '';
		if (!cursor) break;
	}
	if (!id) return console.error('Portal Slack: no channel named', channel);
	await slack('conversations.join', { channel: id }); // public channels only; harmless when already in
	const invited = await slack('conversations.invite', { channel: id, users: user.user.id });
	if (!invited.ok && invited.error !== 'already_in_channel') console.error('Portal Slack: could not add to', channel, invited.error);
}

/** Add everyone a change put on a project to its Slack channel. Failures are logged, never thrown. */
export async function grantAccess(before: Database, after: Database) {
	if (!connected().slack) return;
	for (const { project, person } of added(before, after)) {
		if (project.facts?.slack) await toSlack(project.facts.slack, person.email).catch(error => console.error('Portal Slack failed', error));
	}
}
