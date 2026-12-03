// Reads a calendar (.ics text) and says which half-hours of a normal week are taken, so
// availability can be filled in around classes and standing meetings. A half-hour counts as
// taken when something is on in at least two of the next four weeks: one-off events are left out.
// All-day events, cancelled ones and ones marked as free time do not count. Times are Boston's.
import ICAL from 'ical.js';
import { DAYS, TIMES } from './pairing.ts';

const WEEKS = 4;
const HALF = 30 * 60 * 1000;
const boston = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const slot = (at: Date) => {
	const parts = Object.fromEntries(boston.formatToParts(at).map(part => [part.type, part.value]));
	return `${parts.weekday.toLowerCase()}-${parts.hour}${Number(parts.minute) < 30 ? '00' : '30'}`;
};
const VALID = new Set(DAYS.flatMap(day => TIMES.map(time => `${day}-${time}`)));

/** The slots ("tue-1830") taken in a normal week. Throws when the text is not a calendar. */
export function busySlots(calendar: string, now = new Date()): Set<string> {
	const root = new ICAL.Component(ICAL.parse(calendar));
	if (root.name !== 'vcalendar') throw new Error('Not a calendar');
	for (const zone of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(new ICAL.Timezone(zone));
	const from = now.getTime();
	const until = from + WEEKS * 7 * 864e5;
	// For each slot, the weeks (0 to 3) in which something is on.
	const weeks = new Map<string, Set<number>>();
	for (const component of root.getAllSubcomponents('vevent')) {
		const event = new ICAL.Event(component);
		if (event.isRecurrenceException() || event.startDate?.isDate) continue;
		const iterator = event.iterator();
		let occurrence;
		let steps = 0;
		while ((occurrence = iterator.next()) && ++steps <= 5000) {
			const detail = event.getOccurrenceDetails(occurrence);
			const start = detail.startDate.toJSDate().getTime();
			const end = detail.endDate.toJSDate().getTime();
			if (start >= until) break;
			if (end <= from) continue;
			const item = detail.item.component;
			if (item.getFirstPropertyValue('status') === 'CANCELLED' || item.getFirstPropertyValue('transp') === 'TRANSPARENT') continue;
			for (let at = Math.floor(Math.max(start, from) / HALF) * HALF; at < Math.min(end, until); at += HALF) {
				const key = slot(new Date(at));
				if (!VALID.has(key)) continue;
				weeks.set(key, (weeks.get(key) ?? new Set()).add(Math.floor((at - from) / (7 * 864e5))));
			}
		}
	}
	return new Set([...weeks].filter(([, seen]) => seen.size >= 2).map(([key]) => key));
}
