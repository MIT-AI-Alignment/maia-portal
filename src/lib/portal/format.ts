const zone = 'America/New_York';
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: zone, ...options });

const dayFormat = format({ weekday: 'short', month: 'short', day: 'numeric' });
const timeFormat = format({ hour: 'numeric', minute: '2-digit' });
const shortFormat = format({ month: 'short', day: 'numeric' });
const yearFormat = format({ month: 'short', day: 'numeric', year: 'numeric' });
const yearOf = format({ year: 'numeric' });
const keyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });

// All-day calendar values are plain dates; noon UTC keeps them on the same Eastern day.
const date = (value: string | Date) =>
	value instanceof Date ? value : new Date(value.length === 10 ? value + 'T12:00:00Z' : value);

/** A place without its postal address: "245 Main St, Cambridge, MA 02142, USA" is "245 Main St", and a named place
 * loses its street too ("Central Rock Gym, 20 Brattle St, …" is "Central Rock Gym"). Anything else is left alone. */
export function placeName(location = ''): string {
	const parts = location.split(',').map(part => part.trim()).filter(Boolean);
	const state = parts.findIndex((part, i) => i > 0 && /^[A-Z]{2}(\s+\d{5}(-\d{4})?)?$/.test(part));
	if (state < 0) return location.trim();
	// The city stands before the state.
	const kept = parts.slice(0, Math.max(1, state - 1));
	return (kept.length > 1 && /^\d+\S*\s+\D/.test(kept[kept.length - 1]) ? kept.slice(0, -1) : kept).join(', ');
}

// A bio is one paragraph: line breaks, including ones saved before they were taken out, read as spaces.
export const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();
export const day = (value: string | Date) => dayFormat.format(date(value));
/** "November 24", with the year added when it is not this year. */
export const dueOn = (value: string) => format({ month: 'long', day: 'numeric', ...(yearOf.format(date(value)) === yearOf.format(new Date()) ? {} : { year: 'numeric' }) }).format(date(value));
/** "Nov 24", with the year added when it is not this year. */
export const shortDay = (value: string | Date) =>
	(yearOf.format(date(value)) === yearOf.format(new Date()) ? shortFormat : yearFormat).format(date(value));
export const time = (value: string) => (value.length === 10 ? '' : timeFormat.format(date(value)));
/** "Tue, Nov 24", with the year added when it is not this year. */
export const datedDay = (value: string | Date) => day(value).replace(/[^,]+$/, ` ${shortDay(value)}`);
/** YYYY-MM-DD in Eastern time, for grouping by calendar day. */
export const dayKey = (value: string | Date) => keyFormat.format(date(value));

export function when(start: string, end?: string) {
	const startTime = time(start);
	if (!startTime) return day(start);
	return `${day(start)}, ${startTime}${end ? '–' + time(end) : ''}`;
}

export function ago(value: string, now = new Date()) {
	const minutes = Math.round((now.getTime() - date(value).getTime()) / 60000);
	if (minutes < 1) return 'just now';
	if (minutes < 60) return `${minutes}m ago`;
	if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h ago`;
	if (minutes < 60 * 24 * 7) return `${Math.round(minutes / 1440)}d ago`;
	return shortDay(value);
}

export const percent = (p: number) => Math.round(p * 100) + '%';
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function clock(time24: string) {
	const [hour, minute] = time24.split(':').map(Number);
	return `${hour % 12 || 12}${minute ? ':' + String(minute).padStart(2, '0') : ''} ${hour < 12 ? 'am' : 'pm'}`;
}

const monthFormat = format({ month: 'short' });
const numberFormat = format({ day: 'numeric' });
const longDayFormat = format({ weekday: 'long', month: 'long', day: 'numeric' });
export const monthShort = (value: string | Date) => monthFormat.format(date(value));
export const dayNumber = (value: string | Date) => numberFormat.format(date(value));
export const longDay = (value: string | Date) => longDayFormat.format(date(value));

/** "Today", "Tomorrow", or the weekday and date, for agenda headings. */
export function relativeDay(key: string, now = new Date()) {
	const diff = Math.round((Date.parse(key + 'T12:00:00Z') - Date.parse(dayKey(now) + 'T12:00:00Z')) / 864e5);
	return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : day(key);
}

const noon = (key: string) => new Date(key + 'T12:00:00Z');
/** The day (YYYY-MM-DD) some days after another. */
export function plusDays(key: string, days: number) {
	const date = noon(key);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}
/** The Sunday a day's week starts on. */
export const weekOf = (key: string) => plusDays(key, -noon(key).getUTCDay());
/** The first of a day's month, or of the month `delta` later. */
export const monthOf = (key: string, delta = 0) => new Date(Date.UTC(noon(key).getUTCFullYear(), noon(key).getUTCMonth() + delta, 1, 12)).toISOString().slice(0, 10);
/** "Dec 20 – 26", or "Dec 27 – Jan 2" across two months. */
export const daySpan = (from: string, to: string) => `${monthShort(from)} ${Number(from.slice(8))} – ${from.slice(0, 7) === to.slice(0, 7) ? '' : monthShort(to) + ' '}${Number(to.slice(8))}`;

/** A date (YYYY-MM-DD) and a 24-hour time (HH:MM) on the Eastern clock, as an ISO instant. */
export function easternIso(day: string, time24: string): string {
	// Eastern is four or five hours behind UTC; take whichever reads back as the time asked for.
	for (const offset of ['-04:00', '-05:00']) {
		const at = new Date(`${day}T${time24}:00${offset}`);
		if (!Number.isNaN(at.getTime()) && clock24(at.toISOString()) === time24) return at.toISOString();
	}
	return '';
}

const clockFormat = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** The Eastern time of an instant as HH:MM, for a time field. */
export const clock24 = (iso: string) => clockFormat.format(new Date(iso));
