// The graph Atlas draws when someone asks for one: axes, dates and up to four series together, as SVG in the portal's
// look. The strips it adds unasked are in atlasGraphic.ts. server/portal/graphic.ts makes either into a picture.
import { cut, ground, ink, mix, muted, number, safe, WIDTH } from './atlasGraphic.ts';
import { CURRENT } from './design.ts';

export type Chart = {
	kind: 'line' | 'bars' | 'stacked'; title: string; labels: string[];
	/** A null is a time nothing is known about, before a series starts. */ series: { name: string; values: (number | null)[] }[];
	/** '%' after the numbers. */ unit?: '%';
	/** Whether each series' sum means something, and goes beside its name. */ totals?: boolean;
	/** Ratings from 1 to 7, drawn on that scale as a line. */ outOf7?: boolean;
	/** Whether the last period is still running: it is drawn lighter. */ open?: boolean;
};

const HEIGHT = 250;
/** In this order, never by rank. They stay apart for colour-blind readers and stand out from the background. */
const COLOURS = [CURRENT.light.accent, '#1a93c4', '#d9652b', '#c23f86'];

/** What is asked for, tidied, or why it can't be drawn. */
export function chart(asked: Chart): Chart | string {
	const { kind, title, labels, series } = asked ?? {};
	if (!['line', 'bars', 'stacked'].includes(kind)) return 'It can be line, bars or stacked.';
	if (typeof title !== 'string' || !title.trim()) return 'Give it a title.';
	if (!Array.isArray(labels) || labels.length < 2 || labels.length > 62) return 'It takes 2 to 62 points along the bottom.';
	if (!Array.isArray(series) || !series.length || series.length > 4) return 'It takes one to four series.';
	if (series.some(one => typeof one?.name !== 'string' || !one.name.trim() || !Array.isArray(one.values) || one.values.length !== labels.length || one.values.some(n => n !== null && (!Number.isFinite(n) || n < 0)))) return 'Every series needs a name and one number, not below zero, for each label.';
	if (asked.outOf7 && (kind !== 'line' || series.some(one => one.values.some(n => n !== null && (n < 1 || n > 7))))) return 'Ratings are a line, each from 1 to 7.';
	if (!series.some(one => one.values.some(Boolean))) return 'Every number is zero. Say it in words.';
	return {
		kind, title: cut(title.trim(), 60), labels: labels.map(one => cut(String(one).trim(), 14)), series: series.map(one => ({ name: cut(one.name.trim(), 24), values: one.values.map(n => (n === null ? null : Math.round(n * 10) / 10)) })),
		...(asked.unit === '%' ? { unit: '%' } : {}), ...(asked.outOf7 ? { outOf7: true } : {}), ...(asked.totals ? { totals: true } : {}), ...(asked.open ? { open: true } : {})
	};
}

export const chartInWords = (c: Chart) => cut(`${c.title}. ${c.series.map(one => `${one.name}: ${c.labels.map((label, i) => `${label} ${one.values[i] === null ? 'not known' : number(one.values[i]!)}`).join(', ')}`).join('. ')}`, 1900);

/** Round numbers up the side, from zero to at least the highest value. */
function ticks(most: number): number[] {
	const rough = most / 4;
	const size = 10 ** Math.floor(Math.log10(rough));
	const step = Math.max(1, [1, 2, 2.5, 4, 5, 10].map(n => n * size).find(n => n >= rough && (n >= 10 || Number.isInteger(n))) ?? 1);
	return Array.from({ length: Math.ceil(most / step) + 1 }, (_, i) => i * step);
}

type Spot = [number, number];
/** A series' unbroken stretches, as first and last place. Nothing is drawn across a time nothing is known about. */
function stretches(values: (number | null)[]): [number, number][] {
	const out: [number, number][] = [];
	values.forEach((n, i) => {
		if (n === null) return;
		if (out.length && out[out.length - 1][1] === i - 1) out[out.length - 1][1] = i;
		else out.push([i, i]);
	});
	return out;
}
/** Where a series that starts late starts, or 0. */
const starts = (values: (number | null)[]) => Math.max(0, values.findIndex(n => n !== null));
/** A gently curved line through every point, one piece for each step. The slope at a point is never steeper than the
 * steps beside it allow (a monotone cubic), so it neither overshoots a peak nor dips under the axis. */
function curve(at: Spot[]): string[] {
	const steps = at.slice(1).map(([x, y], i) => (y - at[i][1]) / (x - at[i][0]));
	const slope = at.map((_, i) => {
		const [before, after] = [steps[i - 1], steps[i]];
		if (before === undefined || after === undefined) return before ?? after ?? 0;
		return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
	});
	return at.slice(1).map(([x, y], i) => {
		// A third of the step would be the full curve. A quarter keeps it closer to straight lines.
		const reach = (x - at[i][0]) / 4;
		return `C${[at[i][0] + reach, at[i][1] + slope[i] * reach, x - reach, y - slope[i + 1] * reach, x, y].map(n => n.toFixed(1)).join(',')}`;
	});
}

export function chartSvg(c: Chart): string {
	const out: string[] = [];
	const wide = (words: string, size: number) => words.length * size * 0.6;
	const text = (x: number, y: number, words: string, size: number, fill: string, more = '') => out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" fill="${fill}" ${more}>${safe(words)}</text>`);
	const count = c.labels.length;
	const stacks = c.labels.map((_, i) => c.series.reduce((all, one) => all + (one.values[i] ?? 0), 0));
	const marks = c.outOf7 ? [1, 2, 3, 4, 5, 6, 7] : ticks(Math.max(1, ...(c.kind === 'stacked' ? stacks : c.series.flatMap(one => one.values.map(n => n ?? 0)))));
	const [low, top] = [marks[0], marks[marks.length - 1]];
	const unit = c.unit ?? '';
	const left = 16 + Math.max(...marks.map(n => wide(number(n) + unit, 11))) + 8;
	const right = WIDTH - 16;
	const base = HEIGHT - 32;
	const named = c.series.length > 1 || c.totals;
	const roof = named ? 50 : 26;
	const y = (n: number) => base - ((n - low) / (top - low)) * (base - roof);

	if (named) {
		let x = 16;
		c.series.forEach((one, i) => {
			const total = c.totals ? `${number(one.values.reduce<number>((all, n) => all + (n ?? 0), 0))}${unit} ` : '';
			if (c.kind === 'line') out.push(`<rect x="${x}" y="17.5" width="14" height="3" fill="${COLOURS[i]}"/>`);
			else out.push(`<rect x="${x}" y="14" width="10" height="10" fill="${COLOURS[i]}"/>`);
			x += c.kind === 'line' ? 20 : 16;
			const name = one.name + (starts(one.values) ? ` since ${c.labels[starts(one.values)]}` : '');
			out.push(`<text x="${x.toFixed(1)}" y="23.5" font-size="13" fill="${muted}"><tspan fill="${ink}" font-weight="600">${total}</tspan>${safe(name)}</text>`);
			x += wide(total + name, 12) + 14;
		});
	}
	for (const n of marks) {
		out.push(`<rect x="${left}" y="${(y(n) - 0.5).toFixed(1)}" width="${(right - left).toFixed(1)}" height="1" fill="${mix(ink, n > low ? 0.1 : 0.35)}"/>`);
		text(left - 8, y(n) + 4, number(n) + unit, 11, muted, 'text-anchor="end"');
	}

	const slot = (right - left) / count;
	const line = c.kind === 'line';
	// A line runs from edge to edge. Bars stand in the middle of their slots.
	const x = (i: number) => (line ? left + 6 + (i * (right - left - 12)) / (count - 1) : left + slot * (i + 0.5));
	const taken: { x: number; y: number; w: number }[] = [];
	/** A value over its mark, unless another is already there. */
	const value = (at: number, over: number, n: number) => {
		const words = number(n) + unit, w = wide(words, 11.5);
		if (taken.some(one => Math.abs(one.x - at) < (one.w + w) / 2 + 3 && Math.abs(one.y - over) < 13)) return;
		taken.push({ x: at, y: over, w });
		text(Math.min(at, right - w / 2), over, words, 11.5, ink, `font-weight="600" text-anchor="middle" stroke="${ground}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`);
	};

	// A series that starts late says so in the empty part, or it looks like a line that went missing.
	const late = c.series.map((one, s) => ({ s, i: starts(one.values), name: one.name })).filter(one => one.i);
	const said: number[] = [];
	for (const { s, i, name } of late) {
		const edge = line ? x(i) : left + slot * i;
		const words = `${name}: not known before ${c.labels[i]}`;
		const end = Math.max(edge - 8, left + 8 + wide(words, 11));
		const near = c.series.flatMap(one => one.values.flatMap((n, at) => (n !== null && x(at) > end - wide(words, 11) - 10 && x(at) < end + 10 ? [y(n)] : [])));
		// The first row clear of the lines and of the numbers over them.
		const rows = Array.from({ length: Math.floor((base - roof - 12) / 16) }, (_, row) => roof + 14 + row * 16).filter(row => !said.some(one => Math.abs(one - row) < 14));
		const row = rows.find(at => near.every(one => one - at > 26 || at - one > 16)) ?? rows[0];
		said.push(row);
		out.push(`<line x1="${edge.toFixed(1)}" y1="${roof}" x2="${edge.toFixed(1)}" y2="${base}" stroke="${COLOURS[s]}" stroke-width="1" stroke-dasharray="2 4"/>`);
		text(end, row, words, 11, muted, `text-anchor="end" stroke="${ground}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`);
	}

	if (line) {
		c.series.forEach((one, s) => {
			const from = ([px, py]: Spot) => `M${px.toFixed(1)},${py.toFixed(1)}`;
			const stroke = `fill="none" stroke="${COLOURS[s]}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"`;
			for (const [first, last] of stretches(one.values)) {
				const at = one.values.slice(first, last + 1).map((n, i): Spot => [x(first + i), y(n!)]);
				if (at.length === 1) { out.push(`<circle cx="${at[0][0].toFixed(1)}" cy="${at[0][1].toFixed(1)}" r="3" fill="${COLOURS[s]}"/>`); continue; }
				const pieces = curve(at);
				const running = !!c.open && last === count - 1;
				const whole = running ? pieces.slice(0, -1) : pieces;
				if (c.series.length === 1) out.push(`<path d="${from(at[0])} ${pieces.join(' ')} V${base} H${at[0][0].toFixed(1)} Z" fill="${mix(COLOURS[s], 0.12)}"/>`);
				if (whole.length) out.push(`<path d="${from(at[0])} ${whole.join(' ')}" ${stroke}/>`);
				if (running) out.push(`<path d="${from(at[at.length - 2])} ${pieces[pieces.length - 1]}" ${stroke} stroke-dasharray="3 5"/>`);
			}
		});
		// Each line's highest point is the one number written on it, with a dot.
		c.series.map((one, s) => { const n = Math.max(...one.values.map(m => m ?? 0)); return { s, i: one.values.indexOf(n), n }; }).filter(one => one.n).sort((a, b) => b.n - a.n).forEach(({ s, i, n }) => {
			out.push(`<circle cx="${x(i).toFixed(1)}" cy="${y(n).toFixed(1)}" r="4.5" fill="${COLOURS[s]}" stroke="${ground}" stroke-width="2"/>`);
			// Under the dot when another line runs just above it.
			const crowded = c.series.some((one, other) => other !== s && (one.values[i] ?? 0) > n && y(n) - y(one.values[i]!) < 28) && y(n) + 19 < base;
			value(x(i), y(n) + (crowded ? 19 : -9), n);
		});
	} else {
		const across = c.kind === 'stacked' ? 1 : c.series.length;
		const w = Math.max(1.5, Math.min(c.kind === 'stacked' || across === 1 ? 28 : 22, (slot * 0.74 - 2 * (across - 1)) / across));
		const all = across * w + (across - 1) * 2;
		const shade = (s: number, i: number) => (c.open && i === count - 1 ? mix(COLOURS[s], 0.55) : COLOURS[s]);
		const room = (words: string) => wide(words, 11.5) <= (across === 1 ? slot : w + 2);
		c.labels.forEach((_, i) => {
			let up = 0;
			c.series.forEach((one, s) => {
				const n = one.values[i];
				if (!n) return;
				const from = c.kind === 'stacked' ? x(i) - w / 2 : x(i) - all / 2 + s * (w + 2);
				const [low, high] = [y(up), y(up + n)];
				out.push(`<rect x="${from.toFixed(1)}" y="${high.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, low - high - (up ? 1.5 : 0)).toFixed(1)}" fill="${shade(s, i)}"/>`);
				if (c.kind === 'stacked') up += n;
				else if (room(number(n) + unit)) value(from + w / 2, high - 5, n);
			});
			if (c.kind === 'stacked' && stacks[i] && room(number(stacks[i]) + unit)) value(x(i), y(stacks[i]) - 5, stacks[i]);
		});
	}

	// As many labels as fit, always with the last. A long one at an end is moved in from the edge.
	const apart = Math.max(...c.labels.map(one => wide(one, 11))) + 12;
	const every = Math.max(1, Math.ceil(apart / (line ? (right - left - 12) / (count - 1) : slot)));
	c.labels.forEach((one, i) => {
		if ((count - 1 - i) % every) return;
		const half = wide(one, 11) / 2;
		out.push(`<rect x="${(x(i) - 0.5).toFixed(1)}" y="${base}" width="1" height="4" fill="${mix(ink, 0.35)}"/>`);
		text(Math.min(WIDTH - 10 - half, Math.max(10 + half, x(i))), base + 19, one, 11, muted, 'text-anchor="middle"');
	});
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="Chakra Petch" font-weight="500"><rect width="${WIDTH}" height="${HEIGHT}" fill="${ground}"/>${out.join('')}</svg>`;
}
