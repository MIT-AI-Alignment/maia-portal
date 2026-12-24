// Who opened the portal and when: the sums Admin > Logins shows. server/portal/seen.ts keeps one row per person per day.
import { dayKey } from './format.ts';

/** The first day every visit was counted. Days before it have only the sign-ins that were still kept. */
export const COUNTED_FROM = '2026-12-24';

export type Visits = { personId: string; day: string; visits: number };

/** The last `days` days in Boston, oldest first, each with its visits and how many people made them. */
export function byDay(rows: Visits[], days: number, now = new Date()): { day: string; visits: number; people: number }[] {
	const today = Date.parse(dayKey(now));
	const out = Array.from({ length: days }, (_, i) => ({ day: new Date(today - (days - 1 - i) * 864e5).toISOString().slice(0, 10), visits: 0, people: 0 }));
	const found = new Map(out.map(one => [one.day, one]));
	for (const row of rows) {
		const one = found.get(row.day);
		if (!one) continue;
		one.visits += row.visits;
		one.people += 1;
	}
	return out;
}

/** Each person's visits from that day on, by person id. */
export function byPerson(rows: Visits[], from: string): Map<string, number> {
	const people = new Map<string, number>();
	for (const row of rows) if (row.day >= from) people.set(row.personId, (people.get(row.personId) ?? 0) + row.visits);
	return people;
}
