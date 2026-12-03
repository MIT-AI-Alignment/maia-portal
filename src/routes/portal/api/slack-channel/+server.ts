// The name of the Slack channel a pasted link points to, so a lead only has to paste the link.
// Answers from Slack when the portal has a bot token; otherwise an empty name.
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { channelName } from '$lib/server/portal/access';
import { isExample, slackId } from '$lib/portal/model';

export async function GET({ url, cookies }) {
	if (!configured()) return json({ name: '' });
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	// MAIA's real Slack is not for example accounts.
	if (isExample(personId)) return json({ name: '' });
	const id = slackId(url.searchParams.get('id') ?? '');
	return json({ name: id ? await channelName(id) : '' });
}
