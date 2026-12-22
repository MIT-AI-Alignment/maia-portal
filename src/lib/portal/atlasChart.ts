// The graph Atlas draws when someone asks for one: axes, dates and up to four series together, as SVG in the portal's
// look. The strips it adds unasked are in atlasGraphic.ts. server/portal/graphic.ts makes either into a picture.
import { cut, ground, ink, mix, muted, number, safe, WIDTH } from './atlasGraphic.ts';
import { CURRENT } from './design.ts';

export type Chart = {
	kind: 'line' | 'bars' | 'stacked'; title: string; labels: string[]; series: { name: string; values: number[] }[];
	/** '%' after the numbers. */ unit?: '%';
	/** Whether each series' sum means something, and goes beside its name. */ totals?: boolean;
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
	if (series.some(one => typeof one?.name !== 'string' || !one.name.trim() || !Array.isArray(one.values) || one.values.length !== labels.length || one.values.some(n => !Number.isFinite(n) || n < 0))) return 'Every series needs a name and one number, not below zero, for each label.';
	if (!series.some(one => one.values.some(Boolean))) return 'Every number is zero. Say it in words.';
	return {
		kind, title: cut(title.trim(), 60), labels: labels.map(one => cut(String(one).trim(), 14)), series: series.map(one => ({ name: cut(one.name.trim(), 24), values: one.values.map(n => Math.round(n * 10) / 10) })),
		...(asked.unit === '%' ? { unit: '%' } : {}), ...(asked.totals ? { totals: true } : {}), ...(asked.open ? { open: true } : {})
	};
}

export const chartInWords = (c: Chart) => cut(`${c.title}. ${c.series.map(one => `${one.name}: ${c.labels.map((label, i) => `${label} ${number(one.values[i])}`).join(', ')}`).join('. ')}`, 1900);

/** Round numbers up the side, from zero to at least the highest value. */
function ticks(most: number): number[] {
	const rough = most / 4;
	const size = 10 ** Math.floor(Math.log10(rough));
	const step = Math.max(1, [1, 2, 2.5, 4, 5, 10].map(n => n * size).find(n => n >= rough && (n >= 10 || Number.isInteger(n))) ?? 1);
	return Array.from({ length: Math.ceil(most / step) + 1 }, (_, i) => i * step);
}

export function chartSvg(c: Chart): string {
	const out: string[] = [];
	const wide = (words: string, size: number) => words.length * size * 0.6;
	const text = (x: number, y: number, words: string, size: number, fill: string, more = '') => out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" fill="${fill}" ${more}>${safe(words)}</text>`);
	const count = c.labels.length;
	const stacks = c.labels.map((_, i) => c.series.reduce((all, one) => all + one.values[i], 0));
	const marks = ticks(Math.max(1, ...(c.kind === 'stacked' ? stacks : c.series.flatMap(one => one.values))));
	const top = marks[marks.length - 1];
	const unit = c.unit ?? '';
	const left = 16 + Math.max(...marks.map(n => wide(number(n) + unit, 11))) + 8;
	const right = WIDTH - 16;
	const base = HEIGHT - 32;
	const named = c.series.length > 1 || c.totals;
	const roof = named ? 50 : 26;
	const y = (n: number) => base - (n / top) * (base - roof);

	if (named) {
		let x = 16;
		c.series.forEach((one, i) => {
			const total = c.totals ? `${number(one.values.reduce((all, n) => all + n, 0))}${unit} ` : '';
			if (c.kind === 'line') out.push(`<rect x="${x}" y="17.5" width="14" height="3" fill="${COLOURS[i]}"/>`);
			else out.push(`<rect x="${x}" y="14" width="10" height="10" fill="${COLOURS[i]}"/>`);
			x += c.kind === 'line' ? 20 : 16;
			out.push(`<text x="${x.toFixed(1)}" y="23.5" font-size="13" fill="${muted}"><tspan fill="${ink}" font-weight="600">${total}</tspan>${safe(one.name)}</text>`);
			x += wide(total + one.name, 12) + 14;
		});
	}
	for (const n of marks) {
		out.push(`<rect x="${left}" y="${(y(n) - 0.5).toFixed(1)}" width="${(right - left).toFixed(1)}" height="1" fill="${mix(ink, n ? 0.1 : 0.35)}"/>`);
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

	if (line) {
		c.series.forEach((one, s) => {
			const at = one.values.map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`);
			const solid = c.open && count > 2 ? at.slice(0, -1) : at;
			if (c.series.length === 1) out.push(`<path d="M${x(0).toFixed(1)},${base} L${at.join(' L')} L${x(count - 1).toFixed(1)},${base} Z" fill="${mix(COLOURS[s], 0.12)}"/>`);
			out.push(`<path d="M${solid.join(' L')}" fill="none" stroke="${COLOURS[s]}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>`);
			if (solid !== at) out.push(`<path d="M${at.slice(-2).join(' L')}" fill="none" stroke="${COLOURS[s]}" stroke-width="2.25" stroke-dasharray="3 5" stroke-linecap="round"/>`);
		});
		// Each line's highest point is the one number written on it, with a dot.
		c.series.map((one, s) => ({ s, i: one.values.indexOf(Math.max(...one.values)), n: Math.max(...one.values) })).filter(one => one.n).sort((a, b) => b.n - a.n).forEach(({ s, i, n }) => {
			out.push(`<circle cx="${x(i).toFixed(1)}" cy="${y(n).toFixed(1)}" r="4.5" fill="${COLOURS[s]}" stroke="${ground}" stroke-width="2"/>`);
			// Under the dot when another line runs just above it.
			const crowded = c.series.some((one, other) => other !== s && one.values[i] > n && y(n) - y(one.values[i]) < 28) && y(n) + 19 < base;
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
