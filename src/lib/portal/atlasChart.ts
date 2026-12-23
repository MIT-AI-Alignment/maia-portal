// The graph Atlas draws when someone asks for one: axes, dates and up to four series together, as SVG in the portal's
// look. The strips it adds unasked are in atlasGraphic.ts. server/portal/graphic.ts makes either into a picture.
import { cut, ground, ink, mix, muted, number, safe, WIDTH as NARROW } from './atlasGraphic.ts';
import { CURRENT } from './design.ts';
import { pointLabels } from './pointLabels.ts';

export type Chart = {
	kind: 'line' | 'bars' | 'stacked'; title: string; labels: string[];
	/** A null is a time nothing is known about, before a series starts. */ series: { name: string; values: (number | null)[] }[];
	/** '%' after the numbers. */ unit?: '%';
	/** Whether each series' sum means something, and goes beside its name. */ totals?: boolean;
	/** Ratings from 1 to 7, drawn on that scale as a line. */ outOf7?: boolean;
	/** Whether the last period is still running: it is drawn lighter. */ open?: boolean;
};

/** How far a line starts from the numbers up the side, so that the one on its first point is clear of them. */
const INSET = 18;
/** In this order, never by rank. They stay apart for colour-blind readers and stand out from the background. */
const COLOURS = [CURRENT.light.accent, '#1a93c4', '#d9652b', '#c23f86'];

/** A series' colour, dark enough to read as small text. */
const shadeOf = (hex: string) => `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0')).join('')}`;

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
	// Wide enough for every number and every label along the bottom, however many there are.
	const least = c.kind === 'line' ? Math.max(18, 5 + Math.max(...c.series.flatMap(one => one.values.map(n => (n === null ? 0 : wide(number(n) + unit, 11.5)))))) : c.kind === 'stacked' ? 22 : 17 * c.series.length;
	const WIDTH = Math.min(1600, Math.max(NARROW, Math.ceil(left + 16 + count * least)));
	const totalOf = (one: Chart['series'][number]) => (c.totals ? `${number(one.values.reduce<number>((all, n) => all + (n ?? 0), 0))}${unit} ` : '');
	const nameOf = (one: Chart['series'][number]) => one.name + (starts(one.values) ? ` since ${c.labels[starts(one.values)]}` : '');
	// Short names go at the ends of their lines. Longer ones, and those of bars, go in a row at the top.
	const longest = Math.max(...c.series.map(one => (totalOf(one) + nameOf(one)).length));
	const atEnds = c.kind === 'line' && c.series.length > 1 && longest <= 16 && c.series.every(one => one.values[count - 1] !== null);
	const right = WIDTH - 16 - (atEnds ? wide('x'.repeat(longest), 12) : 0);
	const slotWide = c.kind === 'line' ? (right - left - 2 * INSET) / (count - 1) : (right - left) / count;
	const labelled = Math.max(...c.labels.map(one => wide(one, 11)));
	/** Labels lean when they are wider than the space each has. */
	const lean = labelled + 8 > slotWide;
	const HEIGHT = Math.round(Math.min(400, (250 * WIDTH) / NARROW) + (c.kind === 'line' && c.series.length > 2 ? 40 : 0) + (lean ? labelled * 0.72 : 0));
	const base = HEIGHT - 32 - (lean ? labelled * 0.72 - 4 : 0);
	const named = !atEnds && (c.series.length > 1 || c.totals);
	// Three or four narrow bars side by side have their numbers on end, which takes more room over them.
	const roof = (named ? 50 : 26) + (c.kind === 'bars' && c.series.length > 2 ? 16 : 0);
	const y = (n: number) => base - ((n - low) / (top - low)) * (base - roof);

	if (named) {
		let x = 16;
		c.series.forEach((one, i) => {
			const total = totalOf(one);
			if (c.kind === 'line') out.push(`<rect x="${x}" y="17.5" width="14" height="3" fill="${COLOURS[i]}"/>`);
			else out.push(`<rect x="${x}" y="14" width="10" height="10" fill="${COLOURS[i]}"/>`);
			x += c.kind === 'line' ? 20 : 16;
			const name = nameOf(one);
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
	const x = (i: number) => (line ? left + INSET + (i * (right - left - 2 * INSET)) / (count - 1) : left + slot * (i + 0.5));
	/** A value written on the graph. Each line's are in a darker shade of its own colour, so it is clear whose they are. */
	const value = (at: number, over: number, n: number, fill = ink, size = 11.5, more = '') => {
		text(at, over, number(n) + unit, size, fill, `font-weight="600" text-anchor="middle" stroke="${ground}" stroke-width="3" stroke-linejoin="round" paint-order="stroke" ${more}`);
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
		// Every point has its number and a dot. Only when points are too close together for that are some left out.
		const points = c.series.map(one => one.values.map((n, i) => (n === null ? null : { x: x(i), y: y(n), w: wide(number(n) + unit, 11.5) })));
		const places = pointLabels(points, { top: roof - 14, bottom: base + 1, left: left - 4, right: WIDTH - 4, named: atEnds });
		points.forEach((line, s) => line.forEach((point, i) => {
			if (point && places[s][i]) out.push(`<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4" fill="${COLOURS[s]}" stroke="${ground}" stroke-width="1.5"/>`);
		}));
		points.forEach((line, s) => line.forEach((point, i) => {
			if (point && places[s][i]) value(places[s][i]!.x, places[s][i]!.y, c.series[s].values[i]!, c.series.length > 1 ? shadeOf(COLOURS[s]) : ink);
		}));
		if (atEnds) {
			const ends = c.series.map((one, s) => ({ one, s, y: y(one.values[count - 1]!) })).sort((a, b) => a.y - b.y);
			for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 16);
			const over = Math.max(0, ends[ends.length - 1].y - base);
			ends.forEach(({ one, s, y: at }) => text(x(count - 1) + 11, at - over + 4, totalOf(one) + nameOf(one), 13, shadeOf(COLOURS[s]), 'font-weight="600"'));
		}
	} else {
		const across = c.kind === 'stacked' ? 1 : c.series.length;
		const w = Math.max(1.5, Math.min(c.kind === 'stacked' || across === 1 ? 28 : 22, (slot * 0.74 - 2 * (across - 1)) / across));
		const all = across * w + (across - 1) * 2;
		const shade = (s: number, i: number) => (c.open && i === count - 1 ? mix(COLOURS[s], 0.55) : COLOURS[s]);
		/** The number over a bar: smaller when the bar is narrow, and turned on its side when it is narrower still. */
		const over = (at: number, high: number, n: number, across: number) => {
			const words = number(n) + unit;
			const size = [11.5, 9.5].find(one => wide(words, one) <= across);
			if (size) value(at, high - 5, n, ink, size);
			else if (across >= 10) {
				const [px, py] = [at + 3.5, Math.max(high - 5 - wide(words, 10) / 2, 4 + wide(words, 10) / 2)];
				value(px, py, n, ink, 10, `transform="rotate(-90 ${px.toFixed(1)} ${py.toFixed(1)})"`);
			}
		};
		c.labels.forEach((_, i) => {
			let up = 0;
			c.series.forEach((one, s) => {
				const n = one.values[i];
				// A known zero has no bar, so it says 0.
				if (n === 0 && c.kind === 'bars') value(x(i) - all / 2 + s * (w + 2) + w / 2, base - 5, 0, muted, across === 1 ? 11.5 : 9.5);
				if (!n) return;
				const from = c.kind === 'stacked' ? x(i) - w / 2 : x(i) - all / 2 + s * (w + 2);
				const [low, high] = [y(up), y(up + n)];
				out.push(`<rect x="${from.toFixed(1)}" y="${high.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, low - high - (up ? 1.5 : 0)).toFixed(1)}" fill="${shade(s, i)}"/>`);
				if (c.kind === 'stacked') {
					up += n;
					// Each part's number is inside it, where it fits. With one part the total over the bar says it.
					if (n !== stacks[i] && low - high >= 14 && wide(number(n) + unit, 10.5) <= w) text(from + w / 2, (low + high) / 2 + 4, number(n) + unit, 10.5, c.open && i === count - 1 ? ink : ground, 'font-weight="600" text-anchor="middle"');
					// A part too thin for its number has it beside the bar.
					else if (n !== stacks[i] && wide(number(n) + unit, 10.5) + 4 <= (slot - w) / 2) text(from + w + 3, (low + high) / 2 + 4, number(n) + unit, 10.5, shadeOf(COLOURS[s]), 'font-weight="600"');
				} else over(from + w / 2, high, n, across === 1 ? slot : w + 2);
			});
			if (c.kind === 'stacked' && stacks[i]) over(x(i), y(stacks[i]), stacks[i], slot);
		});
	}

	// Every label, leaning when they are too long to stand side by side.
	c.labels.forEach((one, i) => {
		out.push(`<rect x="${(x(i) - 0.5).toFixed(1)}" y="${base}" width="1" height="4" fill="${mix(ink, 0.35)}"/>`);
		if (lean) return text(x(i) + 4, base + 15, one, 11, muted, `text-anchor="end" transform="rotate(-45 ${(x(i) + 4).toFixed(1)} ${(base + 15).toFixed(1)})"`);
		const half = wide(one, 11) / 2;
		text(Math.min(WIDTH - 10 - half, Math.max(10 + half, x(i))), base + 19, one, 11, muted, 'text-anchor="middle"');
	});
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="Chakra Petch" font-weight="500"><rect width="${WIDTH}" height="${HEIGHT}" fill="${ground}"/>${out.join('')}</svg>`;
}
