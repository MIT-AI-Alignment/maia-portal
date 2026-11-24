import { CONFIG } from '$lib/config';
import { readCalendarEvents } from '$lib/server/calendar';
import type { Database, PortalEvent, Role } from '$lib/portal/model';
import { configured, load as loadDatabase, sql } from '$lib/server/portal/db';
import { googleConfigured } from '$lib/server/portal/google';
import { devLogin, sessionPerson } from '$lib/server/portal/session';
import { EMPTY, view } from '$lib/server/portal/view';

// The public MAIA calendar, shared with /events. Unlike that page, the portal
// degrades to its own events when the calendar is unreachable.
const TTL = 10 * 60 * 1000;
let cache: { at: number; events: PortalEvent[] } | undefined;

async function calendar(fetch: typeof globalThis.fetch) {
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

export type PortalServer = {
	state: Database;
	meId: string | null;
	google: boolean;
	/** On localhost with PORTAL_DEV_LOGIN: everyone on the roster, to sign in as. */
	devPeople?: { id: string; name: string; role: Role }[];
};

/** Null when the site has no portal database: the portal then runs as a browser-only demo. */
async function portal(cookies: Parameters<typeof sessionPerson>[0], url: URL): Promise<PortalServer | null> {
	if (!configured()) return null;
	const d = await loadDatabase(sql());
	const id = await sessionPerson(cookies);
	const person = d.people.find(p => p.id === id);
	return {
		state: person ? view(d, person) : EMPTY,
		meId: person?.id ?? null,
		google: googleConfigured(),
		devPeople: !person && devLogin(url) ? d.people.map(({ id, name, role }) => ({ id, name, role })) : undefined
	};
}

export async function load({ fetch, cookies, url }) {
	const [events, server] = await Promise.all([calendar(fetch), portal(cookies, url)]);
	return { ...events, portal: server };
}
