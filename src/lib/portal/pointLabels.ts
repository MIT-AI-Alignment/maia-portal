// Where the number for each point on a line graph goes, so that every point has one and none sit on top of each other.
// Used by the graphs Atlas draws (atlasChart.ts) and the portal's own (LineChart.svelte).

export type Point = { x: number; y: number; /** How wide its number is. */ w: number };
type Room = { /** The highest and lowest a number's baseline can be. */ top: number; bottom: number; /** The furthest left and right it can reach. */ left: number; right: number; /** How tall a number is. */ size?: number; /** Whether each line's name follows its last point, so no number goes there. */ named?: boolean };

/** For every line, the middle and baseline of each point's number, or null where there is no point or no room left for it.
 * A number goes just over its point, or just under or beside it when that is clearer, and further off only when others are in the way. */
export function pointLabels(lines: (Point | null)[][], { top, bottom, left, right, size = 9, named = false }: Room): ({ x: number; y: number } | null)[][] {
	const out: ({ x: number; y: number } | null)[][] = lines.map(line => line.map(() => null));
	const spots = lines.flatMap((line, s) => line.flatMap((point, i) => (point ? [{ ...point, s, i }] : [])));
	const taken: { x: number; w: number; y: number }[] = [];
	/** A line's height at `x`, between its points. */
	const height = (line: (Point | null)[], x: number) => {
		for (let i = 1; i < line.length; i++) {
			const [a, b] = [line[i - 1], line[i]];
			if (a && b && x >= a.x && x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
		}
		return null;
	};
	// A line's highest point first, then its last, then the rest in order, so the ones that matter most are never the ones left out.
	const rank = (spot: { s: number; i: number; y: number }) => {
		const line = lines[spot.s].filter((point): point is Point => !!point);
		if (spot.y === Math.min(...line.map(point => point.y)) && spot.i === lines[spot.s].findIndex(point => point?.y === spot.y)) return 0;
		return spot.i === lines[spot.s].findLastIndex(point => !!point) ? 1 : 2;
	};
	for (const { x, y, w, s, i } of spots.map(spot => ({ ...spot, rank: rank(spot) })).sort((a, b) => a.rank - b.rank || a.i - b.i || a.y - b.y)) {
		const next = lines[s][i + 1] ?? lines[s][i - 1];
		// Where points are closer together than their numbers, one far from its point would seem to belong to another.
		const far = !next || Math.abs(next.x - x) >= w;
		const beside = w / 2 + 8;
		const tries: [number, number, number][] = [[0, -9, 0], [0, 10 + size, 3], [beside, size / 2, 9], [-beside, size / 2, 9]];
		if (named && i === lines[s].findLastIndex(point => !!point)) tries.splice(2, 1);
		if (far) tries.push([0, -9 - (size + 4), 10], [0, 14 + 2 * size, 12], [0, -9 - 2 * (size + 4), 16], [0, 18 + 3 * size, 18]);
		let best: { x: number; y: number; cost: number } | null = null;
		for (const [across, down, dearer] of tries) {
			const at = { x: x + across, y: y + down };
			if (at.y - size < top || at.y > bottom || at.x - w / 2 < left || at.x + w / 2 > right) continue;
			if (taken.some(one => Math.abs(one.x - at.x) < (one.w + w) / 2 + 3 && Math.abs(one.y - at.y) < size + 3)) continue;
			const covers = (py: number, near: number) => py > at.y - size - near && py < at.y + near;
			let cost = dearer;
			for (const spot of spots) if ((spot.s !== s || spot.i !== i) && Math.abs(spot.x - at.x) < w / 2 + 5 && covers(spot.y, 5)) cost += 40;
			for (const line of lines) for (const part of [-0.5, -0.25, 0, 0.25, 0.5]) {
				const passes = height(line, at.x + part * w);
				if (passes !== null && covers(passes, 1)) cost += 4;
			}
			if (!best || cost < best.cost) best = { ...at, cost };
		}
		if (!best) continue;
		out[s][i] = { x: best.x, y: best.y };
		taken.push({ x: best.x, w, y: best.y });
	}
	return out;
}
