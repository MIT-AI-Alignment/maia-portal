// How one answer in a forecasting round is scored. Both rules are strictly proper (stating what you believe is best on
// average), move smoothly with the answer, give the default exactly 0 and never more than 10.
//
// Yes or no, with q the probability given to what happened:  S = 10 (1 - 4 (1 - q)^2)          from -30 to 10
// A number, with f the density of the answer given:          S = 10 log10( f(x) / f0(x) )      from -20 to 10
//
// x is the place of the true value on the question's scale (0 to 1, linear or log), and f0 = 1 is the uniform density.
// f is a bell with a side of its own to the left and to the right of its peak: the best guess is the peak, 10% lies under the
// low end and 10% over the high end, and nothing lies outside the scale. 1% of it is spread evenly, which sets the floor.
// Low, best and high at 0.1, 0.5 and 0.9 make it uniform.

export const DEFAULT = [0.1, 0.5, 0.9] as const;
export const MOST = 10;
const TAIL = 0.1;
const EVEN = 0.01;
/** A range narrower than this part of the scale is scored as this wide, so scores stay under MOST. Only a range against an end of the scale can still reach it, and is held there. */
export const NARROWEST = 0.105;

/** The integral of exp(-t^2) from 0 to z. */
function bell(z: number): number {
	if (z > 6) return Math.sqrt(Math.PI) / 2;
	if (z > 3) {
		// The tail as a continued fraction, exact to machine precision this far out.
		let under = z;
		for (let n = 40; n > 0; n--) under = z + n / 2 / under;
		return Math.sqrt(Math.PI) / 2 - Math.exp(-z * z) / (2 * under);
	}
	let term = z, sum = z;
	for (let n = 1; n < 60 && Math.abs(term) > 1e-15; n++) {
		term *= -(z * z) / n;
		sum += term / (2 * n + 1);
	}
	return sum;
}

/** Bisection on a function that rises from under 0 to over 0. */
function root(low: number, high: number, f: (x: number) => number): number {
	for (let i = 0; i < 40; i++) {
		const middle = (low + high) / 2;
		if (f(middle) < 0) low = middle;
		else high = middle;
	}
	return (low + high) / 2;
}

const mass = (peak: number, k: number, length: number) => (k < 1e-9 ? peak * length : (peak * bell(Math.sqrt(k) * length)) / Math.sqrt(k));
/** How fast one side falls, k in exp(-k d^2), so that TAIL lies past `inner`. Flat when even that puts less than TAIL there. */
function fall(peak: number, inner: number, whole: number): number {
	const past = (k: number) => mass(peak, k, whole) - mass(peak, k, inner);
	if (past(0) <= TAIL) return 0;
	let high = 1;
	while (past(high) > TAIL && high < 1e7) high *= 4;
	return root(0, high, k => TAIL - past(k));
}

type Shape = { best: number; peak: number; left: number; right: number };
const shapes = new Map<string, Shape>();
function shapeOf(low: number, best: number, high: number): Shape {
	const key = `${low} ${best} ${high}`;
	const known = shapes.get(key);
	if (known) return known;
	const spare = Math.max(0, NARROWEST - (high - low)) / 2;
	// Near an end of the scale, what does not fit on one side goes to the other.
	const from = Math.max(0, Math.min(low - spare, 1 - NARROWEST)), to = Math.min(1, Math.max(high + spare, NARROWEST));
	const sides = (peak: number) => ({ left: fall(peak, best - from, best), right: fall(peak, to - best, 1 - best) });
	const total = (peak: number) => { const k = sides(peak); return mass(peak, k.left, best) + mass(peak, k.right, 1 - best); };
	const peak = root(1, 30, height => total(height) - 1);
	const shape = { best, peak, ...sides(peak) };
	if (shapes.size > 5000) shapes.clear();
	shapes.set(key, shape);
	return shape;
}

/** The density of an answer at a place on the scale. All are places, 0 to 1. */
export function density(low: number, best: number, high: number, at: number): number {
	const shape = shapeOf(low, best, high);
	const d = at - shape.best;
	return EVEN + (1 - EVEN) * shape.peak * Math.exp(-(d < 0 ? shape.left : shape.right) * d * d);
}

export const scoreRange = (low: number, best: number, high: number, at: number) => Math.min(MOST, 10 * Math.log10(density(low, best, high, at)));
export const scoreChance = (p: number, happened: boolean) => 10 * (1 - 4 * (happened ? 1 - p : p) ** 2);
/** "+3.4", "−12.0", "0.0" */
export function signed(points: number): string {
	const text = Math.abs(points).toFixed(1);
	return text === '0.0' ? text : `${points < 0 ? '−' : '+'}${text}`;
}
