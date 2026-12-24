// The setup page's photo step, which asks on opening, on coming back to the tab and every 15 seconds: looks at the person's own Slack picture now, not at the next six-hourly sync.
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { checkPhoto } from '$lib/server/portal/photos';

export async function POST({ cookies, url }) {
	if (!configured()) return json({ photo: 'off' });
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	return json(await checkPhoto(personId, { look: url.searchParams.has('look'), was: url.searchParams.get('was') ?? undefined }));
}
