// MAIA's shared Google Calendars: [MAIA] Events, open to everyone, and [MAIA] Organizers. Each
// person is sent the ones their role may see: a link to add the calendar to their own
// Google Calendar, and its events, which join the portal's own on home.
// Members-only events go on [MAIA] Events with a title that starts "Members only:". The
// portal shows those to members and up only, without the prefix.
//
// [MAIA] Events needs nothing. For [MAIA] Organizers (ORGANIZERS):
//   PORTAL_CALENDAR_<NAME>_ID   the calendar's id, for the "add to my calendar" link
//   PORTAL_CALENDAR_<NAME>_ICS  its "secret address in iCal format", needed only if the calendar
//                               is private: a public one is read at its public address
import { env } from '$env/dynamic/private';
import { CONFIG } from '$lib/config';
import { eventLink } from '$lib/eventSources';
import { can, type Audience, type Capability, type PortalEvent, type Role } from '$lib/portal/model';
import { isMeeting } from '$lib/portal/meetings';
import { MEETINGS_OPEN } from '$lib/portal/opening';
import { besidePublic } from '$lib/portal/series';
import { titleCase } from '$lib/portal/titleCase';
import { readCalendarEvents } from '$lib/server/calendar';
import { waitUntil } from './later';
import { shareNote, sharedNote } from './sharedCopy';

export type CalendarLink = { key: string; name: string; who: string; addUrl: string; shown: boolean };

const PUBLIC_ID = decodeURIComponent(CONFIG.events.calendarIcalLink.split('/ical/')[1].split('/')[0]);
const publicAddress = (id?: string) => (id ? `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics` : undefined);
const list = (): { key: string; name: string; who: string; audience: Audience; needs?: Capability; id?: string; ics?: string }[] => [
	{ key: 'public', name: '[MAIA] Events', who: 'Open to everyone', audience: 'everyone', id: PUBLIC_ID, ics: CONFIG.events.calendarIcalLink },
	{ key: 'organizers', name: '[MAIA] Organizers', who: 'Organizers', audience: 'organizers', needs: 'organizerEvents', id: env.PORTAL_CALENDAR_ORGANIZERS_ID, ics: env.PORTAL_CALENDAR_ORGANIZERS_ICS || publicAddress(env.PORTAL_CALENDAR_ORGANIZERS_ID) }
];

const MEMBERS_ONLY = /^\s*members[ -]only\s*[:\-–]\s*/i;

const TTL = 10 * 60 * 1000;
const cache = new Map<string, { at: number; events: PortalEvent[] }>();
const fetching = new Set<string>();

/** A calendar's events, past ones included. The last good copy is kept when Google cannot be reached. */
async function events(fetch: typeof globalThis.fetch, key: string, ics: string, audience: Audience, now = false): Promise<{ events: PortalEvent[]; failed: boolean }> {
	// A server that has just started begins from the copy another one read (sharedCopy.ts).
	if (!now && !cache.has(key)) {
		const found = await sharedNote<PortalEvent[]>(`calendar-${key}`);
		if (found && !cache.has(key)) cache.set(key, { at: found.at, events: found.value });
	}
	const held = cache.get(key);
	if (held && Date.now() - held.at < TTL) return { events: held.events, failed: false };
	// A copy that has gone stale is still shown straight away, and fetched afresh for the
	// next visit, so only a visit with no copy at all waits on Google.
	if (held) {
		if (!fetching.has(key)) {
			fetching.add(key);
			waitUntil(events(globalThis.fetch, key, ics, audience, true).finally(() => fetching.delete(key)));
		}
		if (!now) return { events: held.events, failed: false };
	}
	if (!now) {
		// That visit waits on Google for three seconds at most. The fetch carries on after that and
		// fills the copy for the next visit; until then the page says a calendar could not be loaded.
		const fresh = events(fetch, key, ics, audience, true);
		waitUntil(fresh);
		return Promise.race([fresh, new Promise<{ events: PortalEvent[]; failed: boolean }>(done => setTimeout(() => done({ events: [], failed: true }), 3000))]);
	}
	try {
		const response = await fetch(ics, { signal: AbortSignal.timeout(8000) });
		if (!response.ok) throw new Error(`Calendar responded ${response.status}`);
		const read = readCalendarEvents(await response.text())
			.map((event): PortalEvent => {
				const membersOnly = audience === 'everyone' && MEMBERS_ONLY.test(event.title);
				return {
					id: key === 'public' ? event.id : `${key}:${event.id}`, title: titleCase(membersOnly ? event.title.replace(MEMBERS_ONLY, '') : event.title),
					start: event.start, end: event.end, location: event.location || undefined, url: event.url ?? eventLink(event),
					audience: membersOnly ? 'members' : audience, source: 'calendar'
				};
			});
		cache.set(key, { at: Date.now(), events: read });
		shareNote(`calendar-${key}`, Date.now(), read);
		return { events: read, failed: false };
	} catch (error) {
		console.error(`Portal calendar "${key}" unavailable`, error instanceof Error ? error.message : error);
		return { events: held?.events ?? [], failed: true };
	}
}

/** The calendars and events for someone with this role; signed out, the public one only. Events go back 45 days, or
 * with `past` as far as the calendars do. [MAIA] Organizers gives only what is ahead. */
export async function calendarsFor(fetch: typeof globalThis.fetch, role: Role | null, past = false) {
	const since = past ? '' : new Date(Date.now() - 45 * 864e5).toISOString();
	const mine = list().filter(calendar => !calendar.needs || (role && can(role, calendar.needs)));
	const read = await Promise.all(mine.map(calendar => (calendar.ics ? events(fetch, calendar.key, calendar.ics, calendar.audience) : { events: [], failed: false })));
	const open = read.flatMap((result, i) => (mine[i].key === 'public' ? result.events : []));
	return {
		calendar: read.flatMap((result, i) => (mine[i].key === 'public' ? result.events : besidePublic(result.events, open))).filter(event => event.start >= since.slice(0, event.start.length)).filter(event => event.audience !== 'members' || (role && can(role, 'memberEvents'))).filter(event => !isMeeting(event) || MEETINGS_OPEN || (role && can(role, 'approvals'))),
		calendarFailed: read.some(result => result.failed),
		calendars: mine.filter(calendar => calendar.id).map((calendar): CalendarLink => ({
			key: calendar.key, name: calendar.name, who: calendar.who, shown: !!calendar.ics,
			addUrl: `https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(calendar.id!)}`
		}))
	};
}
