// The names of the channels Atlas can see in MAIA's Slack (every public one, and the private ones it is in), so the
// portal can check that the channel a project names exists and that Atlas can invite people to it. Read-only, with
// Atlas's token (channels:read, groups:read); without one the portal says it could not check.
import { slackToken } from './access.ts';

const EVERY = 10 * 60 * 1000;
let kept: { at: number; names: string[] } | null = null;

export async function slackChannels(): Promise<string[] | null> {
	if (!slackToken()) return null;
	if (kept && Date.now() - kept.at < EVERY) return kept.names;
	try {
		const names: string[] = [];
		let cursor = '';
		do {
			const url = new URL('https://slack.com/api/conversations.list');
			url.search = new URLSearchParams({ limit: '1000', exclude_archived: 'true', types: 'public_channel,private_channel', ...(cursor ? { cursor } : {}) }).toString();
			const body = await (await fetch(url, { headers: { authorization: `Bearer ${slackToken()}` }, signal: AbortSignal.timeout(8000) })).json();
			if (!body.ok) throw new Error(body.error);
			names.push(...body.channels.map((channel: { name: string }) => channel.name));
			cursor = body.response_metadata?.next_cursor ?? '';
		} while (cursor);
		kept = { at: Date.now(), names };
		return names;
	} catch (error) {
		console.error('Slack channel list failed', error);
		return kept?.names ?? null;
	}
}
