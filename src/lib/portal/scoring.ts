// How one answer in a forecasting round is scored. Both rules are strictly proper (stating what you believe is best on
// average), move smoothly with the answer, give the default exactly 0 and never more than 10.
//
// Yes or no, with q the probability given to what happened:  S = 10 (1 - 4 (1 - q)^2)          from -30 to 10
// A number, with f the density of the answer given:          S = 10 log10( f(x) / f0(x) )      from -20 to 10
//
// x is the place of the true value on the question's scale (0 to 1, linear or log), and f0 = 1 is the uniform density.
// Low, median and high (l, m, h) are the 10th, 50th and 90th percentiles of f. The curve f is the density of
//   x = m + a w + b (sqrt(w^2 + e^2) - e),   a = (h - l) / 2,   b = (h + l - 2m) / (2 (sqrt(1 + e^2) - e)),   e = 1/4
// where w is symmetric about 0 with its 10th and 90th percentiles at -1 and 1, so x has the three given exactly. w runs over
// (-c, c) as c (2 Phi(s Z) - 1), Z standard normal: uniform at c = 5/4, close to normal once c is large. With r the least reach of
// w that takes x over the whole scale, c = 5/4 + 5/4 max(0, r - 5/4), so f is above 0 all along the scale. A wide answer puts some of its chance past an end, which is what keeps f to one peak:
// a 90th percentile near the top with everything held under the top would have to turn up again there. 1% of f is spread evenly,
// which sets the floor. Percentiles at 0.1, 0.5 and 0.9 are the uniform's own.

export const DEFAULT = [0.1, 0.5, 0.9] as const;
export const MOST = 10;
/** The worst a yes-or-no question and a number can do. */
export const LEAST_CHANCE = -30;
export const LEAST_RANGE = -20;
const EVEN = 0.01;
/** The median is scored as at least this far from each end of the interval, plus LEAN of the distance to the other end, so only an answer against an end of the scale can still pass MOST, and is held there. */
export const NARROWEST = 0.05;
export const LEAN = 0.1;
/** How gradually the curve's two sides, one for each half of the interval, turn into each other at the median. */
const TURN = 0.25;
/** The reach of the uniform, whose 90th percentile is at 1. */
const FLAT = 1.25;

const normal = (z: number) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
/** The standard normal's quantile (Acklam's approximation, off by less than 1.2e-9 of the value). */
function quantile(p: number): number {
	const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
	const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
	const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
	const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
	if (p > 0.5) return -quantile(1 - p);
	if (p < 0.02425) {
		const q = Math.sqrt(-2 * Math.log(p));
		return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
	}
	const q = p - 0.5, r = q * q;
	return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
const NINETY = quantile(0.9);
const within = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

/** The percentiles an answer is scored with, not too near each other. The outer two can pass the ends of the scale. */
export function percentiles(low: number, median: number, high: number): [number, number, number] {
	const under = Math.max(0, median - low), over = Math.max(0, high - median);
	return [median - Math.max(under, NARROWEST + LEAN * over), median, median + Math.max(over, NARROWEST + LEAN * under)];
}

/** The density of an answer at a place on the scale. All are places, 0 to 1. */
export function density(low: number, median: number, high: number, at: number): number {
	const [l, m, h] = percentiles(low, median, high);
	const a = (h - l) / 2, b = (h + l - 2 * m) / (2 * (Math.hypot(1, TURN) - TURN));
	/** The w that gives an x. */
	const back = (x: number) => {
		const y = x - m + b * TURN, square = a * a - b * b;
		return (a * y - b * Math.sqrt(y * y + TURN * TURN * square)) / square;
	};
	const reach = FLAT + FLAT * Math.max(0, -back(0) - FLAT, back(1) - FLAT);
	const spread = quantile((1 + 1 / reach) / 2) / NINETY;
	const w = back(within(at, 0, 1));
	const z = quantile(within((1 + w / reach) / 2, 1e-9, 1 - 1e-9));
	return EVEN + ((1 - EVEN) * normal(z / spread)) / (spread * normal(z) * 2 * reach * (a + (b * w) / Math.hypot(w, TURN)));
}

export const scoreRange = (low: number, median: number, high: number, at: number) => Math.min(MOST, 10 * Math.log10(density(low, median, high, at)));
export const scoreChance = (p: number, happened: boolean) => 10 * (1 - 4 * (happened ? 1 - p : p) ** 2);
/** "+3.4", "−12.0", "0.0" */
export function signed(points: number): string {
	const text = Math.abs(points).toFixed(1);
	return text === '0.0' ? text : `${points < 0 ? '−' : '+'}${text}`;
}
