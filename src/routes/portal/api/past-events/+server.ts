// What has happened at MAIA, for the feed on home: the calendars this person may see, newest first, PAGE at a time (`?from=` is
// how many have been read), with the summary, picture and turnout the public Events page shows for the same event.
import { json } from '@sveltejs/kit';
import { getEventAttendance } from '$lib/eventAttendance';
import { orientationSummary } from '$lib/eventCollections';
import { getEventMedia } from '$lib/eventMedia';
import eventPageMetadata from '$lib/eventPageMetadata.json';
import { EVENT_SOURCE_LINKS } from '$lib/eventSources';
import { isDeadline, type PastEvent } from '$lib/portal/feed';
import { isExample, type Role } from '$lib/portal/model';
import { calendarsFor } from '$lib/server/portal/calendars';
import { configured, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { enrichEventPages } from '$lib/server/eventPages';

const PAGE = 15;

export async function GET({ fetch, cookies, url }) {
	const id = configured() ? await sessionPerson(cookies) : null;
	const [person] = id && !isExample(id) ? await sql()<{ role: Role }[]>`select role from portal.people where id = ${id}` : [];
	const { calendar } = await calendarsFor(fetch, person?.role ?? null, true);
	const now = new Date().toISOString();
	const from = Math.max(0, Math.floor(Number(url.searchParams.get('from'))) || 0);
	const all = calendar.filter(event => (event.end ?? event.start) < now && !isDeadline(event.title)).sort((a, b) => b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
	const past = all.slice(from, from + PAGE)
		.map(event => ({ ...event, kind: 'event' as const, url: event.url ?? EVENT_SOURCE_LINKS[event.id.split('/')[0]], summary: orientationSummary({ ...event, kind: 'event' }) }));
	const events = (await enrichEventPages(past, fetch, eventPageMetadata, { budgetMs: 3000 })).map((event): PastEvent => {
		const media = getEventMedia(event);
		const turnout = getEventAttendance(event);
		return {
			id: event.id, title: event.title, start: event.start, end: event.end, location: event.location, url: event.url, summary: event.summary,
			...(media ? { image: { src: media.imageUrl, alt: media.imageAlt, kind: media.kind } } : {}),
			...(turnout ? { came: { count: turnout.count, about: turnout.approximate } } : {})
		};
	});
	return json({ events, more: from + PAGE < all.length }, { headers: { 'cache-control': 'private, max-age=300' } });
}
