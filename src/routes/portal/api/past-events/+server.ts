// What has happened at MAIA this calendar year, for the feed on home: the calendars this person may see, newest first, PAGE at a time (`?from=` is
// how many have been read), with the summary, picture and turnout the public Events page shows for the same event. One
// with a Partiful or Luma page has that page's cover instead. How many attended is what organizers reported, else how many
// were checked in here; with neither, how many said on the event's page that they were going, and it is sent as that.
import { json } from '@sveltejs/kit';
import { getEventAttendance } from '$lib/eventAttendance';
import { orientationSummary } from '$lib/eventCollections';
import { getEventMedia } from '$lib/eventMedia';
import eventPageMetadata from '$lib/eventPageMetadata.json';
import { isDeadline, thisYear, type PastEvent } from '$lib/portal/feed';
import { canSee } from '$lib/portal/actions';
import { MEETINGS_OPEN } from '$lib/portal/opening';
import { can, isExample, type Audience, type Role } from '$lib/portal/model';
import { calendarsFor } from '$lib/server/portal/calendars';
import { configured, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { enrichEventPages, eventPages, eventPageUrl } from '$lib/server/eventPages';

const PAGE = 15;

/** How many were checked in to each event, for those with anyone. */
async function checkedIn(ids: string[], real: boolean): Promise<Record<string, number>> {
	if (!real || !ids.length) return {};
	const rows = await sql()<{ id: string; n: number }[]>`select id, cardinality(people) as n from portal.checkins where id = any(${ids}) and cardinality(people) > 0`;
	return Object.fromEntries(rows.map(row => [row.id, row.n]));
}
async function ownCheckedIn(role: Role, now: string): Promise<Record<string, number>> {
	const rows = await sql()<{ id: string; audience: Audience; kind: string | null; n: number }[]>`
		select e.id, e.audience, e.kind, cardinality(c.people) as n from portal.checkins c join portal.events e on e.id = c.id
		where e.start < ${now} and cardinality(c.people) > 0`;
	return Object.fromEntries(rows.filter(row => (row.kind === 'meeting' ? (MEETINGS_OPEN ? canSee('members', role) : can(role, 'approvals')) : canSee(row.audience, role)) && !isExample(row.id)).map(row => [row.id, row.n]));
}

/** The feed still shows, without these counts, if they cannot be read. */
const without = (error: unknown): Record<string, number> => (console.error('past-events: check-in counts', error), {});

export async function GET({ fetch, cookies, url }) {
	const id = configured() ? await sessionPerson(cookies) : null;
	const [person] = id && !isExample(id) ? await sql()<{ role: Role }[]>`select role from portal.people where id = ${id}` : [];
	const { calendar } = await calendarsFor(fetch, person?.role ?? null, true);
	const now = new Date().toISOString();
	const from = Math.max(0, Math.floor(Number(url.searchParams.get('from'))) || 0);
	const all = calendar.filter(event => (event.end ?? event.start) < now && thisYear(event) && !isDeadline(event.title)).sort((a, b) => b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
	const past = all.slice(from, from + PAGE)
		.map(event => ({ ...event, kind: 'event' as const, summary: orientationSummary({ ...event, kind: 'event' }) }));
	const rich = await enrichEventPages(past, fetch, eventPageMetadata, { budgetMs: 3000 });
	const pages = await eventPages(rich.map(event => event.url), fetch, { maxAge: 7 * 864e5, budgetMs: 3000 });
	const checked = await checkedIn(rich.map(event => event.id), !!person).catch(without);
	const events = rich.map((event): PastEvent => {
		const page = pages.get(eventPageUrl(event.url) ?? '');
		const cover = page?.imageUrl;
		const media = getEventMedia(event);
		const turnout = getEventAttendance(event);
		const reported = turnout?.signups ? turnout.headcount && { count: turnout.headcount, about: true } : turnout && { count: turnout.count, about: turnout.approximate };
		const came = reported || (checked[event.id] && { count: checked[event.id], about: false, checked: true });
		const going = page?.going ?? (turnout?.signups ? Number(turnout.count) : undefined);
		return {
			id: event.id, title: event.title, start: event.start, end: event.end, location: event.location, url: event.url, summary: event.summary,
			...(cover ? { image: { src: cover, alt: '', kind: 'cover' as const } } : media ? { image: { src: media.imageUrl, alt: media.imageAlt, kind: media.kind } } : {}),
			...(came ? { came } : going ? { going } : {})
		};
	});
	// The portal's own events are already in the browser, without who came: only how many did is added, with the first page.
	const own = from === 0 && person ? await ownCheckedIn(person.role, now).catch(without) : {};
	return json({ events, own, more: from + PAGE < all.length }, { headers: { 'cache-control': 'private, max-age=300' } });
}
