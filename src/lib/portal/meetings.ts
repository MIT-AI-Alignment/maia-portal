// Member meetings: which events count, who has the Member meetings page, and how each
// member stands against the expectation of two a month.
import { can, standing } from './model.ts';
import { meetingsOpen } from './opening.ts';
import type { Database, Person, PortalEvent } from './model.ts';

/** How many member meetings a month a member is expected at to count as active. */
export const MEETINGS_PER_MONTH = 2;

/** Member meetings by the name history has for them, which leaves them out. Another group's meetings are not these. */
export const MEMBER_MEETINGS = /^(MAIA )?member meetings?\b/i;
/** A member meeting: marked as one when it was added, or named as one on a MAIA calendar. */
export const isMeeting = (event: PortalEvent) => event.kind === 'meeting' || (event.source === 'calendar' && /member meeting/i.test(event.title));

/** Whether someone may be shown this event, as far as member meetings go. */
export const showsMeeting = (event: PortalEvent, person: Person | undefined | null) => !isMeeting(event) || meetingsOpen(person);

/** The database without member meetings, their sign-ups, check-ins and comments, for whoever they are not open to. */
export function withoutMeetings(d: Database, person: Person): Database {
	if (meetingsOpen(person)) return d;
	const hidden = new Set(d.events.filter(isMeeting).map(event => event.id));
	if (!hidden.size) return d;
	const kept = <T>(map: Record<string, T>) => Object.fromEntries(Object.entries(map).filter(([id]) => !hidden.has(id.replace(/^absent:/, ''))));
	return { ...d, events: d.events.filter(event => !hidden.has(event.id)), rsvps: kept(d.rsvps), checkins: kept(d.checkins), feedback: d.feedback.filter(item => !hidden.has(item.eventId ?? '')) };
}

/** Active members and everyone above them get the Member meetings page, once it is open to them. */
export const seesMeetings = (person: Person | undefined | null) => !!person && meetingsOpen(person) && can(person.role, 'directory') && standing(person) === 'active';

/** "2026-11" for a date, in Eastern time. */
export const monthOf = (value: string | Date) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit' }).format(new Date(value)).slice(0, 7);

/** The last `count` months, newest first, ending with the month of `now`. */
export function lastMonths(count: number, now = new Date()): string[] {
	const [year, month] = monthOf(now).split('-').map(Number);
	return Array.from({ length: count }, (_, back) => {
		const at = new Date(Date.UTC(year, month - 1 - back, 15));
		return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, '0')}`;
	});
}

/** One person's month: the meetings held so far, the ones they were checked in at, and whether that meets the expectation. */
export function monthRecord(d: Database, personId: string, month: string, meetings: PortalEvent[] = d.events, now = new Date()) {
	const held = meetings.filter(event => isMeeting(event) && monthOf(event.start) === month && event.start <= now.toISOString());
	const attended = held.filter(event => (d.checkins[event.id] ?? []).includes(personId));
	// Behind means meetings went by that they missed; a month with too few meetings held leaves nobody behind.
	const met = attended.length >= MEETINGS_PER_MONTH;
	return { month, held: held.length, attended: attended.length, events: held, met, behind: !met && held.length > attended.length };
}
