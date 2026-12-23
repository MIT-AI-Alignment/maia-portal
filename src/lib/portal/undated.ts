// Events that are planned but have no date yet, listed under Coming up on Home and Upcoming on Events.
// They are not PortalEvents, so nothing that needs a date (the calendar, RSVPs, check-in, reminders, invites) sees them.
// Once the date is set, press the pen on the row, which opens Add event with the name filled in, and take the entry
// out of this list. It also hides by itself once an event with that name is on the schedule.
import { dayKey } from './format.ts';
import type { Audience, PortalEvent } from './model.ts';

export type Undated = {
	id: string; title: string;
	/** What stands in for the date. */
	when: string;
	/** Anything else to know, said after that. */
	notes: string[];
	/** The days it could be on (YYYY-MM-DD): it is listed ahead of anything after the first, and goes once the last has passed. */
	from: string; to: string;
	/** Who Add event has as able to come. Left out, it is members. */
	audience?: Audience;
};

export const UNDATED: Undated[] = [
	{ id: 'kickoff-2027', title: 'Kickoff meeting', when: 'Early February', notes: ['mandatory', 'open to MIT students'], from: '2027-02-01', to: '2027-02-14', audience: 'everyone' },
	{ id: 'estimation-2027', title: 'Estimation and forecasting', when: 'February', notes: [], from: '2027-02-01', to: '2027-02-28' }
];

/** The ones still to come that have no event of their own yet. */
export function undated(schedule: Pick<PortalEvent, 'title' | 'start'>[], now = new Date(), list = UNDATED): Undated[] {
	const today = dayKey(now);
	return list.filter(item => item.to >= today && !schedule.some(event => dayKey(event.start) >= today && event.title.toLowerCase().includes(item.title.toLowerCase())));
}

export type Row<E> = { id: string; event: E; tba?: undefined } | { id: string; event?: undefined; tba: Undated };

/** Dated events, in order, with the undated ones slotted in where their days begin. */
export function withUndated<E extends Pick<PortalEvent, 'id' | 'start'>>(events: E[], items: Undated[]): Row<E>[] {
	const rows: Row<E>[] = events.map(event => ({ id: event.id, event }));
	for (const tba of items) {
		const at = rows.findIndex(row => (row.tba ? row.tba.from > tba.from : dayKey(row.event.start) >= tba.from));
		rows.splice(at < 0 ? rows.length : at, 0, { id: tba.id, tba });
	}
	return rows;
}
