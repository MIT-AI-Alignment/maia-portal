// How one answer in a forecasting round is scored. Both rules are strictly proper (stating what you believe is best on
// average), move smoothly with the answer, give the default exactly 0 and never more than 10.
//
// Yes or no, with q the probability given to what happened:  S = 10 (1 - 4 (1 - q)^2)          from -30 to 10
// A number, with f the density of the answer given:          S = 10 log10( f(x) / f0(x) )      from -20 to 10
//
// x is the place of the true value on the question's scale (0 to 1, linear or log), and f0 = 1 is the uniform density.
// Low, median and high are the 10th, 50th and 90th percentiles of f. Between them f is the bounded Johnson distribution
// with those percentiles (J-QPD-B, Hadlock and Bickel 2017): one smooth curve for any three, lopsided ones included, and
// nothing outside the scale. 1% of it is spread evenly, which sets the floor. Percentiles at 0.1, 0.5 and 0.9 are the uniform's own.

export const DEFAULT = [0.1, 0.5, 0.9] as const;
export const MOST = 10;
/** The worst a yes-or-no question and a number can do. */
export const LEAST_CHANCE = -30;
export const LEAST_RANGE = -20;
const EVEN = 0.01;
/** The median is scored as at least this far from each end of the interval, plus LEAN of the distance to the other end, so only an answer against an end of the scale can still pass MOST, and is held there. */
export const NARROWEST = 0.05;
export const LEAN = 0.1;
/** A percentile and an outcome are scored as at least this far from the ends of the scale, where the curve falls to nothing. */
export const EDGE = 0.03;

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

/** The percentiles an answer is scored with: in order, inside the scale and not too near each other. */
export function percentiles(low: number, median: number, high: number): [number, number, number] {
	const middle = within(median, EDGE + NARROWEST, 1 - EDGE - NARROWEST);
	const under = Math.max(0, middle - Math.max(low, EDGE)), over = Math.max(0, Math.min(high, 1 - EDGE) - middle);
	return [Math.max(EDGE, middle - Math.max(under, NARROWEST + LEAN * over)), middle, Math.min(1 - EDGE, middle + Math.max(over, NARROWEST + LEAN * under))];
}

/** The density of an answer at a place on the scale. All are places, 0 to 1. */
export function density(low: number, median: number, high: number, at: number): number {
	const [l, m, h] = percentiles(low, median, high).map(quantile);
	const z = quantile(within(at, EDGE, 1 - EDGE));
	const lean = l + h - 2 * m;
	let w: number, slope: number;
	if (Math.abs(lean) < 1e-6) {
		const spread = (h - l) / (2 * NINETY);
		w = (z - m) / spread;
		slope = 1 / spread;
	} else {
		const side = Math.sign(lean), from = side > 0 ? l : h;
		const bend = Math.acosh((h - l) / (2 * Math.min(m - l, h - m))) / NINETY;
		const wide = (h - l) / Math.sinh(2 * bend * NINETY);
		w = Math.asinh((z - from) / wide) / bend - side * NINETY;
		slope = 1 / (bend * Math.hypot(wide, z - from));
	}
	return EVEN + ((1 - EVEN) * normal(w) * slope) / normal(z);
}

export const scoreRange = (low: number, median: number, high: number, at: number) => Math.min(MOST, 10 * Math.log10(density(low, median, high, at)));
export const scoreChance = (p: number, happened: boolean) => 10 * (1 - 4 * (happened ? 1 - p : p) ** 2);
/** "+3.4", "−12.0", "0.0" */
export function signed(points: number): string {
	const text = Math.abs(points).toFixed(1);
	return text === '0.0' ? text : `${points < 0 ? '−' : '+'}${text}`;
}
