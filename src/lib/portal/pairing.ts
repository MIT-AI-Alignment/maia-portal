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
