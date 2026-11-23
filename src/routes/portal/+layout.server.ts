import { CONFIG } from '$lib/config';
import { readCalendarEvents } from '$lib/server/calendar';
import type { PortalEvent } from '$lib/portal/model';

// The public MAIA calendar, shared with /events. Unlike that page, the portal
// degrades to its own events when the calendar is unreachable.
const TTL = 10 * 60 * 1000;
let cache: { at: number; events: PortalEvent[] } | undefined;

export async function load({ fetch }) {
	if (cache && Date.now() - cache.at < TTL) return { calendar: cache.events, calendarFailed: false };
	try {
		const response = await fetch(CONFIG.events.calendarIcalLink, { signal: AbortSignal.timeout(8000) });
		if (!response.ok) throw new Error(`Calendar responded ${response.status}`);
		const since = new Date(Date.now() - 45 * 864e5).toISOString();
		const events = readCalendarEvents(await response.text())
			.filter(event => event.start >= since.slice(0, event.start.length))
			.map((event): PortalEvent => ({
				id: event.id, title: event.title, start: event.start, end: event.end,
				location: event.location || undefined, url: event.url, audience: 'everyone', source: 'calendar'
			}));
		cache = { at: Date.now(), events };
		return { calendar: events, calendarFailed: false };
	} catch (error) {
		console.error('Portal calendar unavailable', error);
		return { calendar: cache?.events ?? [], calendarFailed: true };
	}
}
