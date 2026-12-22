// The cover picture and number of sign-ups on public Partiful and Luma pages (`?url=`, repeated), for the events in Home's
// feed. Only what a page shows anyone who opens it is read: never who signed up.
import { error, json } from '@sveltejs/kit';
import { configured } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { eventPageUrl, eventPages } from '$lib/server/eventPages';

const MOST = 20;

export async function GET({ fetch, cookies, url }) {
	if (configured() && !(await sessionPerson(cookies))) error(401, 'Sign in again');
	const asked = url.searchParams.getAll('url').slice(0, MOST);
	const read = await eventPages(asked, fetch, { maxAge: 5 * 60 * 1000 });
	const pages = Object.fromEntries(asked.flatMap(link => {
		const page = read.get(eventPageUrl(link) ?? '');
		return page ? [[link, { image: page.imageUrl, going: page.going }]] : [];
	}));
	return json({ pages }, { headers: { 'cache-control': 'private, max-age=60' } });
}
