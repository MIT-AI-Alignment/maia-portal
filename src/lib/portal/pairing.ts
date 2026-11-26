// Random one-on-one pairing. Pure so it can be tested and later run on a server.

const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function shuffle<T>(items: T[], random: () => number): T[] {
	const list = [...items];
	for (let i = list.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[list[i], list[j]] = [list[j], list[i]];
	}
	return list;
}

/**
 * Pairs everyone in `ids` at random, preferring pairs that have not met in
 * `previous`. With an odd number, one person is left unpaired for the round.
 */
export function pairUp(ids: string[], previous: [string, string][] = [], random: () => number = Math.random) {
	const met = new Set(previous.map(([a, b]) => key(a, b)));
	const pool = shuffle(ids, random);
	const pairs: [string, string][] = [];
	while (pool.length > 1) {
		const first = pool.shift()!;
		const fresh = pool.findIndex(other => !met.has(key(first, other)));
		pairs.push([first, pool.splice(fresh < 0 ? 0 : fresh, 1)[0]]);
	}
	return { pairs, unpaired: pool };
}

/** Each fellow with a facilitator of their cohort, spread evenly when a cohort has two. */
export function pairFellows(
	cohorts: { id: string; facilitatorIds: string[] }[],
	fellows: { id: string; cohortId?: string }[]
): [string, string][] {
	return cohorts.flatMap(cohort =>
		fellows
			.filter(fellow => fellow.cohortId === cohort.id && cohort.facilitatorIds.length)
			.map((fellow, index): [string, string] => [cohort.facilitatorIds[index % cohort.facilitatorIds.length], fellow.id]));
}

// --- Matching on availability -------------------------------------------------------
// Availability is a recurring week in half-hour slots, each with where the person
// would meet then. A slot is stored as "tue-1830:office".

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const DAY_NAMES: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
/** Half-hour starts from 8 am to 9:30 pm, as "0800" … "2130". */
export const TIMES = Array.from({ length: 28 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}${i % 2 ? '30' : '00'}`);
export const PLACES = { office: 'MAIA office (CIC)', campus: 'On campus', flexible: 'Either' } as const;
export type Place = keyof typeof PLACES;
const SLOT = new RegExp(`^(${DAYS.join('|')})-(\\d{4}):(office|campus|flexible)$`);

/** The valid entries of a stored week, as slot ("tue-1830") → place. */
export function week(free: string[] = []): Map<string, Place> {
	const slots = new Map<string, Place>();
	for (const entry of free) {
		const match = SLOT.exec(entry);
		if (match && TIMES.includes(match[2])) slots.set(`${match[1]}-${match[2]}`, match[3] as Place);
	}
	return slots;
}
export const encode = (slots: Map<string, Place>) => [...slots].map(([slot, place]) => `${slot}:${place}`);

export function clock(hhmm: string) {
	const [hour, minute] = [Number(hhmm.slice(0, 2)), hhmm.slice(2)];
	return `${hour % 12 || 12}${minute === '00' ? '' : ':' + minute} ${hour < 12 ? 'am' : 'pm'}`;
}
const later = (hhmm: string) => {
	const minutes = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2)) + 30;
	return `${String(Math.floor(minutes / 60)).padStart(2, '0')}${minutes % 60 ? '30' : '00'}`;
};

type Available = { id: string; free?: string[] };
/** Half-hours two people both have free somewhere they can both be, with that place. */
export function sharedSlots(a: Available, b: Available): { slot: string; place: Place }[] {
	const [x, y] = [week(a.free), week(b.free)];
	return [...x].flatMap(([slot, mine]) => {
		const theirs = y.get(slot);
		if (!theirs || (mine !== theirs && mine !== 'flexible' && theirs !== 'flexible')) return [];
		return [{ slot, place: mine === 'flexible' ? theirs : mine }];
	});
}

/** Shared half-hours joined into stretches, e.g. "Tue 6:30 pm to 8 pm, MAIA office (CIC)". */
export function stretches(slots: { slot: string; place: Place }[]): string[] {
	const sorted = [...slots].sort((a, b) => DAYS.indexOf(a.slot.slice(0, 3) as never) - DAYS.indexOf(b.slot.slice(0, 3) as never) || a.slot.localeCompare(b.slot));
	const runs: { day: string; from: string; to: string; place: Place }[] = [];
	for (const { slot, place } of sorted) {
		const [day, time] = slot.split('-');
		const last = runs.at(-1);
		if (last && last.day === day && last.to === time && last.place === place) last.to = later(time);
		else runs.push({ day, from: time, to: later(time), place });
	}
	return runs.map(run => `${DAY_NAMES[run.day]} ${clock(run.from)} to ${clock(run.to)}, ${run.place === 'flexible' ? 'anywhere' : PLACES[run.place]}`);
}

/**
 * Pairs people so that as many pairs as possible can actually meet: pairs with at
 * least an hour in common, somewhere they can both be, come first; people who have
 * already been paired come last. Someone who gave no availability is treated as free
 * whenever. With an odd number one person sits out.
 */
export function matchByAvailability(people: Available[], previous: [string, string][] = [], random: () => number = Math.random) {
	const met = new Set(previous.map(([a, b]) => key(a, b)));
	const pool = shuffle(people, random);
	const score = (a: Available, b: Available) => {
		const open = !a.free?.length || !b.free?.length;
		const shared = open ? 2 : sharedSlots(a, b).length;
		return (shared >= 2 ? 10 + Math.min(8, shared) : 0) - (met.has(key(a.id, b.id)) ? 30 : 0);
	};
	// Best pairs first; among equals, the people with the fewest workable partners go first.
	const options = new Map(pool.map(p => [p.id, pool.filter(q => q !== p && score(p, q) > 0).length]));
	const candidates = pool.flatMap((a, i) => pool.slice(i + 1).map(b => ({ a, b, score: score(a, b) })))
		.sort((x, y) => y.score - x.score || Math.min(options.get(x.a.id)!, options.get(x.b.id)!) - Math.min(options.get(y.a.id)!, options.get(y.b.id)!));
	const taken = new Set<string>();
	const matched: [Available, Available][] = [];
	for (const { a, b } of candidates) {
		if (taken.has(a.id) || taken.has(b.id)) continue;
		matched.push([a, b]);
		taken.add(a.id).add(b.id);
	}
	// Then swap partners between two pairs whenever that leaves both pairs better off in total.
	for (let improved = true, rounds = 0; improved && rounds < 20; rounds += 1) {
		improved = false;
		for (let i = 0; i < matched.length; i += 1) {
			for (let j = i + 1; j < matched.length; j += 1) {
				const [[a, b], [c, e]] = [matched[i], matched[j]];
				const now = score(a, b) + score(c, e);
				if (score(a, c) + score(b, e) > now) { matched[i] = [a, c]; matched[j] = [b, e]; improved = true; }
				else if (score(a, e) + score(b, c) > now) { matched[i] = [a, e]; matched[j] = [b, c]; improved = true; }
			}
		}
	}
	return { pairs: matched.map(([a, b]): [string, string] => [a.id, b.id]), unpaired: pool.filter(p => !taken.has(p.id)).map(p => p.id) };
}

/** Free for dinner that day: at least an hour marked between 5:30 and 9 pm. */
const dinnerFree = (person: Available, day: string) =>
	[...week(person.free).keys()].filter(slot => slot.startsWith(day) && slot.slice(4) >= '1730' && slot.slice(4) < '2100').length >= 2;
export const tableLabel = (block: string) => `${DAY_NAMES[block.split('-')[0]]} evening`;

/**
 * Dinner tables of about `size`, built around the evenings people share: the evening
 * most people can make fills first. Whoever is left joins the smallest tables.
 */
export function dinnerGroups(people: Available[], size = 5, random: () => number = Math.random): { block: string; ids: string[] }[] {
	let left = shuffle(people, random);
	const tables: { block: string; ids: string[] }[] = [];
	while (left.length >= 3) {
		const best = DAYS.map(day => ({ day, who: left.filter(p => !p.free?.length || dinnerFree(p, day)) })).sort((a, b) => b.who.length - a.who.length)[0];
		if (best.who.length < 3) break;
		const extra = best.who.length - size;
		const seated = best.who.slice(0, extra === 1 || extra === 2 ? size - 2 : size);
		tables.push({ block: `${best.day}-evening`, ids: seated.map(p => p.id) });
		left = left.filter(p => !seated.includes(p));
	}
	for (const person of left) {
		const table = [...tables].sort((a, b) => a.ids.length - b.ids.length)[0];
		if (table) table.ids.push(person.id);
	}
	return tables;
}
