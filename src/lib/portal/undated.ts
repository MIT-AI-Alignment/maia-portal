// Events that are planned but have no date yet, listed under Coming up on Home and Upcoming on Events.
// They are not PortalEvents, so nothing that needs a date (the calendar, RSVPs, check-in, reminders, invites) sees them.
// Once the date is set, press the pen on the row, which opens Add event with the name filled in, and take the entry
// out of this list. It also hides by itself once an event with that name is on the schedule.
import { dayKey } from './format.ts';
import type { Audience, PortalEvent } from './model.ts';

export type Undated = {
	id: string; title: string;
	/** What stands in for the date. Empty where not even the month is known. */
	when: string;
	/** Anything else to know, said after that. */
	notes: string[];
	/** The first day it could be (YYYY-MM-DD), where the month is known: it is listed ahead of anything after that day. Left out, it comes last. */
	from?: string;
	/** The last day it could be. It goes once that has passed. */
	to: string;
	/** Who Add event has as able to come. Left out, it is members. */
	audience?: Audience;
};

export const UNDATED: Undated[] = [
	{ id: 'kickoff-2027', title: 'Kickoff meeting', when: 'Early February', notes: ['mandatory for members', 'open to MIT students'], from: '2027-02-01', to: '2027-02-14', audience: 'everyone' },
	{ id: 'estimation-2027', title: 'Estimation and forecasting', when: 'February', notes: [], from: '2027-02-01', to: '2027-02-28' },
	{ id: 'social-2027', title: 'Member social', when: '', notes: [], to: '2027-05-31' },
	{ id: 'us-china-2027', title: 'Explainer: US and China on AI', when: '', notes: [], to: '2027-05-31' },
	{ id: 'speaker-2027', title: 'Guest speaker talk', when: 'March or April', notes: [], to: '2027-04-30' },
	{ id: 'chips-2027', title: 'Explainer: Chips', when: '', notes: [], to: '2027-05-31' },
	{ id: 'workshop-2027', title: 'Workshop', when: '', notes: [], to: '2027-05-31' },
	{ id: 'faculty-2027', title: 'Faculty panel', when: '', notes: [], to: '2027-05-31' }
];

const plain = (title: string) => title.trim().toLowerCase().replace(/^maia /, '');

/** The ones still to come that have no event of their own yet. */
export function undated(schedule: Pick<PortalEvent, 'title' | 'start'>[], now = new Date(), list = UNDATED): Undated[] {
	const today = dayKey(now);
	return list.filter(item => item.to >= today && !schedule.some(event => dayKey(event.start) >= today && plain(event.title) === plain(item.title)));
}

export type Row<E> = { id: string; event: E; tba?: undefined } | { id: string; event?: undefined; tba: Undated };

/** Dated events, in order, with the undated ones slotted in where their days begin. */
export function withUndated<E extends Pick<PortalEvent, 'id' | 'start'>>(events: E[], items: Undated[]): Row<E>[] {
	const rows: Row<E>[] = events.map(event => ({ id: event.id, event }));
	for (const tba of items) {
		const from = tba.from;
		const at = from ? rows.findIndex(row => (row.tba ? !row.tba.from || row.tba.from > from : dayKey(row.event.start) >= from)) : -1;
		rows.splice(at < 0 ? rows.length : at, 0, { id: tba.id, tba });
	}
	return rows;
}
