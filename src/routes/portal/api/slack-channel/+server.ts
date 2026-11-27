// The name of the Slack channel a pasted link points to, so a lead only has to paste the link.
// Answers from Slack when the portal has a bot token; otherwise an empty name.
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { channelName } from '$lib/server/portal/access';
import { slackId } from '$lib/portal/model';

export async function GET({ url, cookies }) {
	if (!configured()) return json({ name: '' });
	if (!(await sessionPerson(cookies))) error(401, 'Sign in again');
	const id = slackId(url.searchParams.get('id') ?? '');
	return json({ name: id ? await channelName(id) : '' });
}
