// The names of the channels Atlas can see in MAIA's Slack (every public one, and the private ones it is in), so the
// portal can check that the channel a project names exists and that Atlas can invite people to it. Read-only, with
// Atlas's token (channels:read, groups:read); without one the portal says it could not check.
import { slackToken } from './access.ts';
import { waitUntil } from './later.ts';
import { shareNote, sharedNote } from './sharedCopy.ts';

const EVERY = 10 * 60 * 1000;
let kept: { at: number; names: string[] | null } | null = null;
let fetching: Promise<string[] | null> | null = null;
// Private channels need groups:read. Without it Slack refuses the whole list, so the public ones are read alone.
let types = 'public_channel,private_channel';

async function list(): Promise<string[] | null> {
	try {
		const names: string[] = [];
		let cursor = '';
		do {
			const url = new URL('https://slack.com/api/conversations.list');
			url.search = new URLSearchParams({ limit: '1000', exclude_archived: 'true', types, ...(cursor ? { cursor } : {}) }).toString();
			const body = await (await fetch(url, { headers: { authorization: `Bearer ${slackToken()}` }, signal: AbortSignal.timeout(8000) })).json();
			if (!body.ok && body.error === 'missing_scope' && types.includes('private')) {
				types = 'public_channel';
				return list();
			}
			if (!body.ok) throw new Error(body.error);
			names.push(...body.channels.map((channel: { name: string }) => channel.name));
			cursor = body.response_metadata?.next_cursor ?? '';
		} while (cursor);
		kept = { at: Date.now(), names };
		shareNote('slack-channels', kept.at, names);
	} catch (error) {
		console.error('Slack channel list failed', error);
		// A failure is remembered too, so pages are not held up asking Slack again on every visit.
		kept = { at: Date.now(), names: kept?.names ?? null };
	}
	return kept.names;
}

/** The channel names, at most ten minutes old. An older copy is answered at once and refreshed after the page is sent. */
export async function slackChannels(): Promise<string[] | null> {
	if (!slackToken()) return null;
	// A server that has just started begins from the list another one read.
	if (!kept) {
		const found = await sharedNote<string[]>('slack-channels');
		if (found) kept ??= { at: found.at, names: found.value };
	}
	if (kept && Date.now() - kept.at < EVERY) return kept.names;
	fetching ??= list().finally(() => (fetching = null));
	if (kept) {
		waitUntil(fetching);
		return kept.names;
	}
	return fetching;
}
