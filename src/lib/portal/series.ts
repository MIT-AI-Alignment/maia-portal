// Events that repeat on a MAIA calendar, such as weekly coworking. Each date is an event of its own, whose id is
// the series and then the date, and a list of what is coming shows a series once.
import { dayKey, plusDays } from './format.ts';
import type { PortalEvent } from './model.ts';

/** What the dates of one series share. An event that is not from a calendar is a series of its own. */
export const seriesOf = (event: PortalEvent) => (event.source === 'calendar' ? event.id.slice(0, event.id.lastIndexOf('/')) || event.id : event.id);

/** The first date of each series, in the order given. One that is on again a week later is marked weekly. */
export function firstOfEach(events: PortalEvent[]): PortalEvent[] {
	const dates = new Map<string, string[]>();
	for (const event of events) dates.set(seriesOf(event), [...(dates.get(seriesOf(event)) ?? []), dayKey(event.start)]);
	const shown = new Set<string>();
	return events.filter(event => !shown.has(seriesOf(event)) && shown.add(seriesOf(event)))
		.map(event => (dates.get(seriesOf(event))!.includes(plusDays(dayKey(event.start), 7)) ? { ...event, weekly: true } : event));
}

/** The [MAIA] Organizers events to show beside [MAIA] Events: those not over yet, without one-off events that start
 * when a public one does, since organizers often put the same event on both. */
export function besidePublic(organizers: PortalEvent[], open: PortalEvent[], now = new Date()): PortalEvent[] {
	const starts = new Set(open.map(event => event.start));
	const times = new Map<string, number>();
	for (const event of organizers) times.set(seriesOf(event), (times.get(seriesOf(event)) ?? 0) + 1);
	const ahead = (event: PortalEvent) => (event.start.length === 10 ? (event.end ?? event.start) >= dayKey(now) : (event.end ?? event.start) >= now.toISOString());
	return organizers.filter(event => ahead(event) && !(starts.has(event.start) && times.get(seriesOf(event)) === 1));
}
