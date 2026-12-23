// The small graphics Atlas can put under a reply, drawn as SVG in the portal's own look (its light palette in
// design.ts, Chakra Petch). Slack's built-in charts are a fixed large size in colours of their own.
// Three kinds, each one short strip: a total and its parts, a run of days, a few things side by side.
// A graph someone asked for is larger, with axes: atlasChart.ts. server/portal/graphic.ts turns either into the picture Slack loads.
import { CURRENT } from './design.ts';

export type Graphic = { kind: 'parts' | 'days' | 'compare'; title: string; items: { label: string; value: number }[] };

export const WIDTH = 540;
const LIMITS: Record<Graphic['kind'], [number, number]> = { parts: [2, 4], days: [5, 14], compare: [3, 6] };

export const { ink, bg: ground } = CURRENT.light;
const { accent, bg } = CURRENT.light;
const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** `share` of the colour over the background. */
export const mix = (hex: string, share: number) => `#${channels(hex).map((c, i) => Math.round(c * share + channels(bg)[i] * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
export const muted = mix(ink, 0.64);
export const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
export const safe = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const number = (value: number) => String(Math.round(value * 10) / 10);

/** What is asked for, tidied and within what each kind can hold, or why it can't be drawn. */
export function graphic(asked: Graphic): Graphic | string {
	const limits = LIMITS[asked?.kind];
	if (!limits) return 'It can be parts, days or compare.';
	if (typeof asked.title !== 'string' || !asked.title.trim()) return 'Give it a title.';
	if (!Array.isArray(asked.items) || asked.items.length < limits[0] || asked.items.length > limits[1]) return `${asked.kind} takes ${limits[0]} to ${limits[1]} items. With fewer, say it in words.`;
	if (asked.items.some(item => typeof item?.label !== 'string' || !item.label.trim() || !Number.isFinite(item.value) || item.value < 0)) return 'Every item needs a label and a number that is not below zero.';
	if (asked.items.filter(item => item.value > 0).length < 2) return 'There is nothing to compare. Say it in words.';
	const longest = { parts: 22, days: 6, compare: 22 }[asked.kind];
	const items = asked.items.map(item => ({ label: cut(item.label.trim(), longest), value: item.value }));
	return { kind: asked.kind, title: cut(asked.title.trim(), 52), items: asked.kind === 'compare' ? items.sort((a, b) => b.value - a.value) : items };
}

/** The same in words, for people who can't see it and for Slack's notifications. */
export const inWords = (g: Graphic) => `${g.title}: ${g.items.map(item => `${item.label} ${number(item.value)}`).join(', ')}`;

/** The title is not in the picture: Slack writes it above, outlines the picture and rounds its corners. Slack shows it
 * up to 600 wide, so WIDTH is close to that and the strip stays as low as its words allow. */
export function svg(g: Graphic): string {
	const pad = 14;
	const inner = WIDTH - pad * 2;
	const text = (x: number, y: number, words: string, size: number, fill: string, more = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" fill="${fill}" ${more}>${safe(words)}</text>`;
	const strong = 'font-weight="600"';
	const out: string[] = [];
	const most = Math.max(...g.items.map(item => item.value));
	let height = 0;
	if (g.kind === 'parts') {
		const total = g.items.reduce((sum, item) => sum + item.value, 0);
		// The strongest colour goes to the last part, the one furthest along.
		const shade = (i: number) => mix(accent, 0.28 + (0.72 * i) / (g.items.length - 1));
		const gaps = (g.items.filter(item => item.value).length - 1) * 2;
		let x = pad;
		g.items.forEach((item, i) => {
			if (!item.value) return;
			const w = (item.value / total) * (inner - gaps);
			out.push(`<rect x="${x.toFixed(1)}" y="${pad}" width="${w.toFixed(1)}" height="8" fill="${shade(i)}"/>`);
			x += w + 2;
		});
		const column = inner / g.items.length;
		g.items.forEach((item, i) => {
			const at = pad + column * i;
			out.push(`<rect x="${at.toFixed(1)}" y="${pad + 19}" width="8" height="8" fill="${shade(i)}"/>`);
			out.push(`<text x="${(at + 14).toFixed(1)}" y="${pad + 28}" font-size="13" fill="${muted}"><tspan fill="${ink}" ${strong}>${number(item.value)}</tspan> ${safe(cut(item.label, Math.floor((column - 40) / 7)))}</text>`);
		});
		height = pad + 28 + 14;
	} else if (g.kind === 'days') {
		const column = inner / g.items.length;
		const tall = 24;
		const base = pad + 12 + tall;
		g.items.forEach((item, i) => {
			const middle = pad + column * (i + 0.5);
			const h = item.value ? Math.max(2, (item.value / most) * tall) : 1;
			const w = Math.min(column - 6, 30);
			out.push(`<rect x="${(middle - w / 2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${item.value ? accent : mix(ink, 0.2)}"/>`);
			out.push(text(middle, base - h - 4, number(item.value), 12, item.value ? ink : muted, `${strong} text-anchor="middle"`));
			out.push(text(middle, base + 15, item.label, g.items.length > 8 ? 9 : 11.5, muted, 'text-anchor="middle"'));
		});
		height = base + 25;
	} else {
		const names = 160;
		g.items.forEach((item, i) => {
			const y = pad + i * 19;
			const w = Math.max((item.value / most) * (inner - names - 40), 1);
			out.push(text(pad, y + 10, item.label, 12.5, ink));
			out.push(`<rect x="${pad + names}" y="${y + 2}" width="${w.toFixed(1)}" height="8" fill="${item.value ? accent : mix(ink, 0.2)}"/>`);
			out.push(text(pad + names + w + 8, y + 10, number(item.value), 12.5, ink, strong));
		});
		height = pad + g.items.length * 19 + 8;
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" font-family="Chakra Petch" font-weight="500"><rect width="${WIDTH}" height="${height}" fill="${bg}"/>${out.join('')}</svg>`;
}
