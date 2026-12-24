// How one answer in a forecasting round is scored. Both rules are strictly proper (stating what you believe is best on
// average), move smoothly with the answer, give the default exactly 0 and never more than 10.
//
// Yes or no, with q the probability given to what happened:  S = 10 (1 - 4 (1 - q)^2)          from -30 to 10
// A number, with f the density of the answer given:          S = 10 log10 f(x)               from -20 to 10
//
// x is the place of the true value on the question's scale (0 to 1, linear or log). f is a bell on that scale,
//   f(x) = A exp(-(x - m)^2 / (2 s^2)),   s = k (m - low) below the median m and k (high - m) above it,
// with k set so that 80% of it is between low and high, and A so that all of it is on the scale. It peaks at the median and is wider
// on the side where the interval is. When the interval is lopsided more than half of f is on the wider side: a curve with exactly
// half on each side would have to peak away from the median, or jump there. The wider the interval, the flatter the bell. At 80% of
// the scale, which is the default, it is the uniform density f = 1, and a wider one counts as that. 1% of f is spread evenly, which sets the floor.

export const DEFAULT = [0.1, 0.5, 0.9] as const;
export const MOST = 10;
/** The worst a yes-or-no question and a number can do. */
export const LEAST_CHANCE = -30;
export const LEAST_RANGE = -20;
const EVEN = 0.01;
/** Each side of the interval is scored as at least this long, plus LEAN of the other side, and what is on the scale as at least twice this. It keeps f under about 10. */
export const NARROWEST = 0.05;
export const LEAN = 0.1;
const INSIDE = 0.8;

const within = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
/** The area under exp(-t^2 / 2) from 0 to z. */
function area(z: number): number {
	if (z > 7) return Math.sqrt(Math.PI / 2);
	let term = z, sum = z;
	for (let n = 3; term > sum * 1e-14; n += 2) sum += term *= (z * z) / n;
	return sum * Math.exp((-z * z) / 2);
}

/** The bell an answer stands for, as a function of the place on the scale. All are places, 0 to 1. */
export function bell(low: number, median: number, high: number): (at: number) => number {
	const m = within(median, 0, 1), below = Math.max(0, m - low), above = Math.max(0, high - m);
	let left = Math.max(below, NARROWEST + LEAN * above), right = Math.max(above, NARROWEST + LEAN * below);
	const short = 2 * NARROWEST - Math.min(left, m) - Math.min(right, 1 - m);
	if (short > 0) m < 0.5 ? (right += short) : (left += short);
	const inLeft = Math.min(left, m), inRight = Math.min(right, 1 - m);
	/** The area on the scale at a steepness 1 / k, and the part of it in the interval. */
	const all = (steep: number) => left * area((steep * m) / left) + right * area((steep * (1 - m)) / right);
	const inside = (steep: number) => left * area((steep * inLeft) / left) + right * area((steep * inRight) / right);
	if (inLeft + inRight >= INSIDE - 1e-9) return () => 1;
	let flat = 0, steep = 2;
	for (let i = 0; i < 50; i++) {
		const middle = (flat + steep) / 2;
		if (inside(middle) < INSIDE * all(middle)) flat = middle;
		else steep = middle;
	}
	const top = steep / all(steep);
	return at => {
		const x = within(at, 0, 1), z = (steep * (x - m)) / (x < m ? left : right);
		return EVEN + (1 - EVEN) * top * Math.exp((-z * z) / 2);
	};
}
export const density = (low: number, median: number, high: number, at: number) => bell(low, median, high)(at);

export const scoreRange = (low: number, median: number, high: number, at: number) => Math.min(MOST, 10 * Math.log10(density(low, median, high, at)));
export const scoreChance = (p: number, happened: boolean) => 10 * (1 - 4 * (happened ? 1 - p : p) ** 2);
/** "+3.4", "−12.0", "0.0" */
export function signed(points: number): string {
	const text = Math.abs(points).toFixed(1);
	return text === '0.0' ? text : `${points < 0 ? '−' : '+'}${text}`;
}
