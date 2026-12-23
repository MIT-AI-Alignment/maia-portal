// A facilitator's ranking of their own fellows (portal.rankings, one row a facilitator a term). Before they give feedback
// on a fellow who applied for membership, they are shown everyone they ran sessions for and pick, for each of
// CONTEXT_AXES, the top half, then the top 25% of those, then the top 10%. Each group holds a set number of fellows, so
// "Top 10%" means the same from every facilitator. What an application says about a fellow (`context.ratings`) is
// read off the ranking (actions.ts, rankFellows and giveContext).
import { CONTEXT_AXES, PERCENTILES, TERM, type ContextAxis, type Database, type Person, type Ranking } from './model.ts';

export const RANKED = Object.keys(CONTEXT_AXES) as ContextAxis[];
export type Level = keyof typeof PERCENTILES;
type Data = Pick<Database, 'people' | 'cohorts' | 'register' | 'forms' | 'rankings'>;

/** The fellows a facilitator ranks: everyone in their cohorts who came to at least one session, by name. */
export function ownFellows(d: Data, meId: string): Person[] {
	const mine = new Set(d.cohorts.filter(c => c.facilitatorIds.includes(meId)).map(c => c.id));
	const came = new Set([...d.register.filter(r => r.status === 'present' || r.status === 'makeup').map(r => r.personId), ...d.forms.map(f => f.personId)]);
	return d.people.filter(p => p.id !== meId && p.cohortId && mine.has(p.cohortId) && came.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
}

/** How many of `n` fellows are in the top half, the top 25% and the top 10%, each to the nearest whole fellow. */
export const places = (n: number): Record<50 | 25 | 10, number> => ({ 50: Math.round(n * 0.5), 25: Math.round(n * 0.25), 10: Math.round(n * 0.1) });

/** The groups to pick, one after another. One that would hold nobody, or everyone in the group before it, is not asked. */
export function steps(n: number): (50 | 25 | 10)[] {
	const size = places(n);
	return ([50, 25, 10] as const).filter((level, i, all) => size[level] > 0 && (i === 0 || size[level] < size[all[i - 1]]));
}

/** Where each fellow stands once the groups are picked: the narrowest one they are in, or the bottom half.
 * A group as large as the one before it is that same group. */
export function standings(fellowIds: string[], picked: Partial<Record<Level, string[]>>): Record<string, Level> {
	const size = places(fellowIds.length);
	const top = { 50: picked[50] ?? [] } as Record<50 | 25 | 10, string[]>;
	top[25] = size[25] === size[50] ? top[50] : picked[25] ?? [];
	top[10] = size[10] === size[25] ? top[25] : picked[10] ?? [];
	return Object.fromEntries(fellowIds.map(id => [id, top[10].includes(id) ? 10 : top[25].includes(id) ? 25 : top[50].includes(id) ? 50 : 100]));
}

/** Whether these standings are of exactly these fellows, with as many in each group as there are places. */
export function fits(fellowIds: string[], given: Record<string, unknown>): given is Record<string, Level> {
	const size = places(fellowIds.length);
	const upTo = (level: number) => fellowIds.filter(id => Number(given[id]) <= level).length;
	return Object.keys(given).length === fellowIds.length && fellowIds.every(id => Object.hasOwn(given, id) && Object.hasOwn(PERCENTILES, String(given[id])))
		&& ([50, 25, 10] as const).every(level => upTo(level) === size[level]);
}

export const rankingOf = (d: Data, meId: string): Ranking | undefined => d.rankings?.find(r => r.by === meId && r.term === TERM.label);

/** The axes still to rank: never done, or done before someone who has since come to a first session. */
export function toRank(d: Data, meId: string): ContextAxis[] {
	const fellows = ownFellows(d, meId), ranks = rankingOf(d, meId)?.ranks;
	return fellows.length ? RANKED.filter(axis => fellows.some(p => !ranks?.[axis]?.[p.id])) : [];
}

/** Where one fellow stands on each axis ranked so far. */
export const standingsOf = (ranking: Ranking | undefined, personId: string): Partial<Record<ContextAxis, number>> =>
	Object.fromEntries(RANKED.flatMap(axis => (ranking?.ranks[axis]?.[personId] ? [[axis, ranking.ranks[axis]![personId]]] : [])));
