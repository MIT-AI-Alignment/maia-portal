// Design panel (components/DesignPanel.svelte): try colours, glass, the sidebar, corners,
// fonts and buttons on the live portal. Local only; nothing here is sent anywhere.
// Colours come in two palettes, one for the light theme and one for the dark, so the theme
// switch flips the whole design. "Copy CSS" hands over the stylesheet for keeping.

import { writable } from 'svelte/store';

export type ButtonStyle = 'solid' | 'gradient' | 'glass' | 'outline' | 'neon';
export type Secondary = 'glass' | 'outline' | 'ghost';
export type Backdrop = 'solid' | 'aurora' | 'spotlight' | 'mesh';
export type Pill = 'fill' | 'glass' | 'bar' | 'outline';
export type FlagSpot = 'top-right' | 'bottom-right' | 'top-center';
/** One light under the glass: where its centre sits (% of the page), how wide (vw), how bright (×). */
export type Light = { x: number; y: number; size: number; power: number };

/** Set by the panel's Flags tab so sample flags show while they are being styled. */
export const flagPreview = writable(false);

/** Everything that changes between the light and the dark theme. */
export type Palette = {
	bg: string;
	glow1: string;
	glow2: string;
	glow3: string;
	glowStrength: number; // 0–100
	side: string;
	sideAlpha: number; // 0–100
	sideRim: number; // 0–100, the sidebar's bright edge
	card: string;
	cardAlpha: number;
	rim: number; // 0–100, the cards' bright edge
	shadow: number;
	ink: string;
	accent: string;
	btn2: string; // second gradient colour
	flag: string; // the flags' background
	brandInk: string; // the sidebar title, when its colour is "custom"
	count: string; // the badges with a number, when their colour is "custom"
};

export type Design = {
	light: Palette;
	dark: Palette;
	backdrop: Backdrop;
	lights: Light[];
	fade: number; // % of the way out where a light has faded away
	drift: boolean;
	grid: boolean;
	blur: number;
	saturate: number;
	// Sidebar
	sideBlur: number;
	floatSide: boolean;
	rSide: number;
	sideGap: number;
	sideLines: boolean;
	navSize: number;
	navPad: number;
	navGap: number;
	pill: Pill;
	pillStrength: number;
	icons: 'muted' | 'accent' | 'ink';
	// Title at the top of the sidebar
	brand: 'logo' | 'text'; // the official lockup, or the mark with the name set in a font
	showMark: boolean;
	markSize: number;
	brandText: string;
	fBrand: string;
	wBrand: number;
	sBrand: number;
	lsBrand: number;
	upperBrand: boolean;
	gradBrand: boolean;
	brandColor: 'ink' | 'accent' | 'custom';
	/** The sidebar's title and items take the subtitle font, weight and case. */
	sideAsSub: boolean;
	logoSize: number;
	// Count badges (the number on Dashboard, Meetups...)
	countStyle: 'solid' | 'soft' | 'outline' | 'glass';
	countColor: 'red' | 'accent' | 'custom';
	countSize: number;
	countRadius: number;
	countWeight: number;
	// Flags: what is coming up, top right
	flagAlpha: number;
	flagBlur: number;
	flagEdge: 'accent' | 'rim' | 'none';
	flagRadius: number;
	flagWidth: number;
	flagSpot: FlagSpot;
	flagIcon: 'circle' | 'square' | 'none';
	flagPole: boolean;
	flagGlow: number;
	// Corners
	rCard: number;
	rNav: number;
	rInput: number;
	// Text boxes: inputs, selects and text areas everywhere
	hInput: number;
	sInput: number;
	// Type
	fTitle: string;
	wTitle: number;
	sTitle: number;
	lsTitle: number; // thousandths of an em
	gradTitle: boolean;
	fSub: string;
	wSub: number;
	upperSub: boolean;
	fBody: string;
	sBody: number;
	// Buttons
	btn: ButtonStyle;
	secondary: Secondary;
	rBtn: number;
	hBtn: number;
	pxBtn: number;
	wBtn: number;
	upperBtn: boolean;
	lsBtn: number;
	glowBtn: number;
};

// Google Fonts, grouped, with the weights each one has so a request never asks for a missing one.
const W9 = '100;200;300;400;500;600;700;800;900';
export const FONT_GROUPS: Record<string, Record<string, string>> = {
	Sans: {
		Manrope: '200..800', Inter: '100..900', Geist: '100..900', 'Space Grotesk': '300..700', Sora: '100..800', Outfit: '100..900',
		Urbanist: '100..900', Lexend: '100..900', 'Plus Jakarta Sans': '200..800', 'DM Sans': '100..1000', 'Red Hat Display': '300..900',
		Figtree: '300..900', Onest: '100..900', 'Hanken Grotesk': '100..900', 'Albert Sans': '100..900', 'Mona Sans': '200..900',
		'Instrument Sans': '400..700', 'Schibsted Grotesk': '400..900', 'Familjen Grotesk': '400..700', 'Golos Text': '400..900',
		'Wix Madefor Display': '400..800', 'Bricolage Grotesque': '200..800', 'Darker Grotesque': '300..900', Archivo: '100..900',
		'Work Sans': '100..900', 'Libre Franklin': '100..900', Rubik: '300..900', 'Nunito Sans': '200..1000', 'Josefin Sans': '100..700',
		Montserrat: '100..900', Poppins: W9, Barlow: W9, 'Be Vietnam Pro': W9, 'IBM Plex Sans': '100;200;300;400;500;600;700', Lato: '100;300;400;700;900'
	},
	Futuristic: {
		Orbitron: '400..900', Unbounded: '200..900', Syne: '400..800', 'Exo 2': '100..900', Oxanium: '200..800', Saira: '100..900',
		Tektur: '400..900', 'Chakra Petch': '300;400;500;600;700', Rajdhani: '300;400;500;600;700', 'Bai Jamjuree': '200;300;400;500;600;700',
		'Titillium Web': '200;300;400;600;700;900', Jura: '300..700', 'Turret Road': '200;300;400;500;700;800', Kanit: W9,
		'Big Shoulders Display': '100..900', Goldman: '400;700', Syncopate: '400;700', Quantico: '400;700', Michroma: '', Audiowide: '',
		Electrolize: '', Aldrich: '', 'Share Tech': '', 'Russo One': '', 'Zen Dots': '', 'Krona One': '', 'Major Mono Display': ''
	},
	Mono: {
		'Geist Mono': '100..900', 'JetBrains Mono': '100..800', 'IBM Plex Mono': '100;200;300;400;500;600;700', 'Space Mono': '400;700',
		'Azeret Mono': '100..900', 'Martian Mono': '100..800', 'Red Hat Mono': '300..700', 'Fira Code': '300..700', Inconsolata: '200..900',
		'Share Tech Mono': ''
	},
	Serif: {
		'Instrument Serif': '', Newsreader: '200..800', Fraunces: '100..900', 'Playfair Display': '400..900', 'EB Garamond': '400..800',
		'Cormorant Garamond': '300;400;500;600;700', 'Bodoni Moda': '400..900', 'DM Serif Display': '', Gloock: '', Cinzel: '400..900'
	}
};
const FONTS: Record<string, string> = Object.assign({}, ...Object.values(FONT_GROUPS));

const loaded = new Set<string>(['Manrope', 'IBM Plex Mono']);
export function loadFont(name: string) {
	if (loaded.has(name) || !(name in FONTS) || typeof document === 'undefined') return;
	loaded.add(name);
	const spec = FONTS[name];
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}${spec ? `:wght@${spec}` : ''}&display=swap`;
	document.head.appendChild(link);
}

// ---------- colour helpers ----------
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${+Math.max(0, Math.min(1, a)).toFixed(3)})`;
function lum(hex: string) {
	const c = rgb(hex).map(v => {
		v /= 255;
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const mix = (a: string, b: string, t: number) => {
	const x = rgb(a), y = rgb(b);
	return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const contrast = (a: string, b: string) => {
	const x = lum(a), y = lum(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const onColor = (hex: string) => (contrast('#ffffff', hex) >= contrast('#0b0b12', hex) ? '#ffffff' : '#0b0b12');
const hsl = (h: number, s: number, l: number) => {
	s /= 100; l /= 100;
	const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
	const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
	return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
};
/** Three new lights spread around the colour wheel, bright enough to glow under glass. */
export function shuffleGlows(): Pick<Palette, 'glow1' | 'glow2' | 'glow3'> {
	const h = Math.random() * 360, spread = 40 + Math.random() * 90;
	return { glow1: hsl(h, 90, 62), glow2: hsl((h + spread) % 360, 90, 60), glow3: hsl((h + spread * 2) % 360, 85, 66) };
}

// ---------- presets ----------
/** "Current version": the design saved from the panel on 2026-11-26, with a light theme to match. */
export const CURRENT: Design = {
	dark: {
		bg: '#0a0712', glow1: '#47f592', glow2: '#3dc0f5', glow3: '#735ff2', glowStrength: 40,
		side: '#ffffff', sideAlpha: 6, sideRim: 23, card: '#ffffff', cardAlpha: 2, rim: 23, shadow: 22,
		ink: '#f7f3fa', accent: '#9a70d6', btn2: '#3dc0f5', flag: '#151020', brandInk: '#f7f3fa', count: '#9a70d6'
	},
	light: {
		bg: '#f1f0f6', glow1: '#47f592', glow2: '#3dc0f5', glow3: '#735ff2', glowStrength: 55,
		side: '#ffffff', sideAlpha: 45, sideRim: 75, card: '#ffffff', cardAlpha: 50, rim: 75, shadow: 14,
		ink: '#120d1c', accent: '#6b43b8', btn2: '#1d9fd1', flag: '#ffffff', brandInk: '#120d1c', count: '#6b43b8'
	},
	backdrop: 'spotlight', lights: [{ x: 50, y: -12, size: 70, power: 1.2 }, { x: 100, y: 100, size: 40, power: 0.8 }, { x: 0, y: 80, size: 35, power: 0.6 }], fade: 70, drift: true, grid: true, blur: 24, saturate: 137,
	sideBlur: 24, floatSide: false, rSide: 20, sideGap: 12, sideLines: true, navSize: 13.5, navPad: 8, navGap: 2, pill: 'fill', pillStrength: 15, icons: 'muted',
	brand: 'text', showMark: true, markSize: 30, brandText: 'MIT AI Alignment', fBrand: 'Chakra Petch', wBrand: 600, sBrand: 16, lsBrand: 0, upperBrand: false, gradBrand: false, brandColor: 'ink', sideAsSub: true, logoSize: 38,
	countStyle: 'soft', countColor: 'red', countSize: 18, countRadius: 9, countWeight: 700,
	flagAlpha: 78, flagBlur: 18, flagEdge: 'accent', flagRadius: 6, flagWidth: 340, flagSpot: 'top-right', flagIcon: 'circle', flagPole: true, flagGlow: 40,
	rCard: 4, rNav: 2, rInput: 3, hInput: 32, sInput: 14,
	fTitle: 'Chakra Petch', wTitle: 300, sTitle: 30, lsTitle: -20, gradTitle: false, fSub: 'Outfit', wSub: 350, upperSub: true, fBody: 'Chakra Petch', sBody: 15.5,
	btn: 'glass', secondary: 'outline', rBtn: 1, hBtn: 34, pxBtn: 14, wBtn: 600, upperBtn: false, lsBtn: 0, glowBtn: 48
};

/** Where the three lights sit for each kind of backdrop; picking one moves them there. */
export const LAYOUTS: Record<Backdrop, Light[]> = {
	solid: [{ x: 50, y: 0, size: 60, power: 0 }, { x: 100, y: 100, size: 40, power: 0 }, { x: 0, y: 80, size: 35, power: 0 }],
	aurora: [{ x: 12, y: 8, size: 55, power: 1 }, { x: 88, y: 18, size: 50, power: 1 }, { x: 55, y: 100, size: 60, power: 1 }],
	spotlight: [{ x: 50, y: -12, size: 70, power: 1.2 }, { x: 100, y: 100, size: 40, power: 0.8 }, { x: 0, y: 80, size: 35, power: 0.6 }],
	mesh: [{ x: 20, y: 25, size: 40, power: 1 }, { x: 80, y: 30, size: 40, power: 1 }, { x: 70, y: 85, size: 45, power: 1 }]
};

export const PRESETS: { name: string; note: string; design: Design | null }[] = [
	{ name: 'Current version', note: 'Saved Nov 26: grid, green and cyan light, Chakra Petch', design: CURRENT },
	{ name: 'Site default', note: 'The portal as it ships, no overrides', design: null }
];
export const DEFAULT = CURRENT;
export const clone = (d: Design): Design => JSON.parse(JSON.stringify(d));
/** Only the settings that differ from the current version. This is what a browser remembers, so a later change
 * to a default reaches everyone who did not change that setting themselves. */
export function changesFrom(d: Design): Partial<Design> {
	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
	const out: Record<string, unknown> = {};
	for (const key of Object.keys(d) as (keyof Design)[]) {
		if (key === 'light' || key === 'dark') {
			const palette = Object.fromEntries(Object.entries(d[key]).filter(([k, v]) => !same(v, (CURRENT[key] as Record<string, unknown>)[k])));
			if (Object.keys(palette).length) out[key] = palette;
		} else if (!same(d[key], CURRENT[key])) out[key] = d[key];
	}
	return out as Partial<Design>;
}

// ---------- the stylesheet ----------
const quote = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"';
const font = (f: string) => `"${f}", system-ui, sans-serif`;

/** The custom properties for one theme. Everything theme-dependent goes through these. */
function themeVars(p: Palette, d: Design, light: boolean) {
	const g = p.glowStrength / 100;
	const at = (c: string, k = 1) => rgba(c, g * (light ? 0.85 : 0.55) * k);
	const glows = [p.glow1, p.glow2, p.glow3];
	const lights = d.backdrop === 'solid'
		? 'none'
		: d.lights.map((l, i) => `radial-gradient(${l.size}vw ${Math.round(l.size * 0.8)}vh at ${l.x}% ${l.y}%, ${at(glows[i], l.power)}, transparent ${d.fade}%)`).join(', ');
	const line = rgba(p.ink, 0.045);
	const sheen = (rim: number) => `inset 0 1px 0 ${rgba('#ffffff', (rim / 100) * 1.6)}`;
	const glow = (k: number) => (d.glowBtn ? `0 0 ${Math.round(d.glowBtn / 3)}px ${rgba(p.accent, (d.glowBtn / 100) * k)}` : '0 0 0 transparent');
	const filter = `blur(${d.blur}px) saturate(${d.saturate}%)`;
	const primary: Record<ButtonStyle, Record<string, string>> = {
		solid: { bg: p.accent, border: p.accent, color: onColor(p.accent), shadow: glow(0.7), text: 'none' },
		gradient: { bg: `linear-gradient(135deg, ${p.accent}, ${p.btn2})`, border: 'transparent', color: onColor(p.accent), shadow: `${sheen(p.rim)}, ${glow(0.7)}`, text: 'none' },
		glass: { bg: rgba(p.accent, light ? 0.18 : 0.24), border: rgba(p.accent, 0.55), color: p.ink, shadow: `${sheen(p.rim)}, ${glow(0.6)}`, text: 'none' },
		outline: { bg: 'transparent', border: p.accent, color: p.accent, shadow: glow(0.5), text: 'none' },
		neon: { bg: rgba(p.accent, 0.08), border: p.accent, color: p.accent, shadow: `${glow(0.9)}, inset 0 0 ${Math.round(d.glowBtn / 5) + 4}px ${rgba(p.accent, 0.35)}`, text: `0 0 8px ${rgba(p.accent, 0.8)}` }
	};
	const b = primary[d.btn];
	const secondary: Record<Secondary, [string, string, string]> = {
		glass: [rgba(p.ink, light ? 0.05 : 0.06), rgba('#ffffff', p.rim / 100), sheen(p.rim)],
		outline: ['transparent', rgba(p.ink, 0.28), 'none'],
		ghost: ['transparent', 'transparent', 'none']
	};
	const s = secondary[d.secondary];
	return {
		// --maia-card stays a solid colour: avatars, switches and dots paint with it. It is what a glass
		// card looks like over the background. The glass itself uses --d-card.
		'--maia-canvas': p.bg, '--maia-card': mix(p.bg, p.card, Math.max(p.cardAlpha / 100, light ? 0.5 : 0.08)), '--maia-ink': p.ink, '--maia-muted': rgba(p.ink, 0.62),
		'--maia-border': rgba(p.ink, light ? 0.1 : 0.09), '--maia-accent': p.accent, '--maia-action': p.accent, '--maia-feature': p.accent,
		'--d-lights': lights,
		'--d-flag': rgba(p.flag, d.flagAlpha / 100),
		'--d-brand': d.brandColor === 'custom' ? p.brandInk : d.brandColor === 'accent' ? p.accent : p.ink,
		'--d-grid': d.grid ? `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)` : 'none',
		'--d-side': rgba(p.side, p.sideAlpha / 100), '--d-side-rim': rgba('#ffffff', p.sideRim / 100), '--d-side-sheen': sheen(p.sideRim),
		'--d-card': rgba(p.card, p.cardAlpha / 100), '--d-rim': rgba('#ffffff', p.rim / 100), '--d-sheen': sheen(p.rim),
		// Light mode gets a much softer, closer shadow: dark ones read as smudges on a pale page.
		'--d-shade': light
			? `0 ${2 + p.shadow / 12}px ${10 + p.shadow / 4}px -6px rgba(20,14,40,${+((p.shadow / 100) * 0.12).toFixed(3)})`
			: `0 ${8 + p.shadow / 4}px ${24 + p.shadow / 2}px -10px rgba(0,0,0,${+((p.shadow / 100) * 0.8).toFixed(3)})`,
		'--d-field': rgba(p.ink, light ? 0.04 : 0.05), '--d-field-line': rgba(p.ink, 0.14),
		'--d-count': p.count,
		'--d-btn-bg': b.bg, '--d-btn-border': b.border, '--d-btn-color': b.color, '--d-btn-shadow': b.shadow, '--d-btn-text': b.text,
		'--d-btn-hover': `${glow(1)}, ${sheen(p.rim)}`, '--d-btn-filter': d.btn === 'glass' ? filter : 'none',
		'--d-btn2-bg': s[0], '--d-btn2-border': s[1], '--d-btn2-shadow': s[2],
		'--d-pill-glass': rgba('#ffffff', (d.pillStrength / 100) * (light ? 1.2 : 0.5))
	};
}
const block = (sel: string, vars: Record<string, string>) => `${sel} {\n${Object.entries(vars).map(([k, v]) => `\t${k}: ${v};`).join('\n')}\n}`;

export function css(d: Design): string {
	const filter = `blur(${d.blur}px) saturate(${d.saturate}%)`;
	const sideFilter = `blur(${d.sideBlur}px) saturate(${d.saturate}%)`;
	const pillPct = d.pillStrength;
	const pill: Record<Pill, string> = {
		fill: `background: color-mix(in srgb, var(--maia-accent) ${pillPct}%, transparent)!important; box-shadow: none;`,
		glass: `background: var(--d-pill-glass)!important; box-shadow: var(--d-side-sheen), inset 0 0 0 1px var(--d-side-rim);`,
		bar: `background: color-mix(in srgb, var(--maia-accent) ${Math.round(pillPct * 0.5)}%, transparent)!important; box-shadow: inset 3px 0 0 var(--maia-accent);`,
		outline: `background: transparent!important; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--maia-accent) ${Math.min(100, pillPct * 4)}%, transparent);`
	};
	const iconColor = { muted: 'var(--maia-muted)', accent: 'var(--maia-accent)', ink: 'var(--maia-ink)' }[d.icons];
	// Following the subtitles, the title takes their font, weight and case; it keeps its own size.
	const bFont = d.sideAsSub ? d.fSub : d.fBrand, bWeight = d.sideAsSub ? d.wSub : d.wBrand, bUpper = d.sideAsSub ? d.upperSub : d.upperBrand;
	const bSpace = d.sideAsSub ? (d.upperSub ? 20 : d.lsBrand) : d.lsBrand;
	const brand = d.brand === 'text'
		? `.portal .p-brand img { display: none; }
.portal .p-brand { min-width: 0; gap: 10px; }
${d.showMark ? `.portal .p-brand::before {
	content: ''; flex: none; width: ${d.markSize}px; height: ${Math.round(d.markSize * 188 / 284)}px; background: var(--maia-accent);
	-webkit-mask: url(/images/brand/maia-mark.svg) center / contain no-repeat; mask: url(/images/brand/maia-mark.svg) center / contain no-repeat;
}` : ''}
.portal .p-brand::after {
	min-width: 0; content: ${quote(d.brandText || ' ')}; font-family: ${font(bFont)}; font-weight: ${bWeight}; font-size: ${d.sBrand}px; line-height: 1.15;
	letter-spacing: ${bSpace / 1000}em; color: var(--d-brand); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;${bUpper ? ' text-transform: uppercase;' : ''}
	${d.gradBrand ? 'background: linear-gradient(100deg, var(--d-brand) 10%, var(--maia-accent) 60%); -webkit-background-clip: text; background-clip: text; color: transparent;' : ''}
}
.portal .rail .p-brand::after { ${d.showMark ? 'display: none;' : `content: ${quote((d.brandText || ' ').trim()[0] ?? ' ')};`} }`
		: `.portal .p-brand img { height: ${d.logoSize}px; }`;
	const spot: Record<FlagSpot, string> = {
		'top-right': '',
		'bottom-right': '--fl-top: auto; --fl-bottom: 14px;',
		'top-center': '--fl-right: auto; --fl-left: 50%; --fl-shift: translateX(-50%);'
	};
	const countBase = { red: 'var(--p-bad)', accent: 'var(--maia-accent)', custom: 'var(--d-count)' }[d.countColor];
	const countLook = {
		solid: `--p-count-bg: ${countBase}; --p-count-ink: #fff;`,
		soft: `--p-count-bg: color-mix(in srgb, ${countBase} 20%, transparent); --p-count-ink: ${countBase};`,
		outline: `--p-count-bg: transparent; --p-count-ink: ${countBase};`,
		glass: `--p-count-bg: color-mix(in srgb, ${countBase} 32%, transparent); --p-count-ink: var(--maia-ink);`
	}[d.countStyle];
	const counts = `.portal { ${countLook} }
.portal .p-nav a > .p-count {
	min-width: ${d.countSize}px; height: ${d.countSize}px; line-height: ${d.countSize}px; border-radius: ${d.countRadius}px;
	font-size: ${Math.round(d.countSize * 0.6)}px; font-weight: ${d.countWeight}; padding: 0 ${Math.round(d.countSize / 3.6)}px;
	${d.countStyle === 'outline' ? `box-shadow: inset 0 0 0 1.5px ${countBase};` : d.countStyle === 'glass' ? `box-shadow: inset 0 1px 0 var(--d-rim), inset 0 0 0 1px color-mix(in srgb, ${countBase} 50%, transparent); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);` : ''}
}`;
	const flagEdge = { accent: 'color-mix(in srgb, var(--maia-accent) 45%, var(--maia-border))', rim: 'var(--d-rim)', none: 'transparent' }[d.flagEdge];
	const flags = `.portal {
	--fl-bg: var(--d-flag); --fl-border: ${flagEdge}; --fl-radius: ${d.flagRadius}px; --fl-width: ${d.flagWidth}px;
	--fl-blur: blur(${d.flagBlur}px) saturate(1.4); --fl-mark-radius: ${d.flagIcon === 'square' ? '8px' : '50%'}; --fl-mark: ${d.flagIcon === 'none' ? 'none' : 'grid'};
	--fl-pole: ${d.flagPole ? 'block' : 'none'}; --fl-glow: 0 0 ${Math.round(d.flagGlow / 2)}px -8px color-mix(in srgb, var(--maia-accent) ${d.flagGlow}%, transparent);
	${spot[d.flagSpot]}
}`;

	return `/* MAIA portal design */
${block('html:root', themeVars(d.light, d, true))}
${block('html:root.dark', themeVars(d.dark, d, false))}
.portal {
	--p-radius: ${d.rCard}px; --p-hover: color-mix(in srgb, var(--maia-ink) 7%, transparent);
	background-color: var(--maia-canvas); background-image: var(--d-grid); background-size: 44px 44px; color: var(--maia-ink);
	font-family: ${font(d.fBody)}; font-size: ${d.sBody}px; --p-body-font: ${font(d.fBody)};
}
.portal::before {
	background: var(--d-lights)!important;
	${d.drift ? 'inset: -15%!important; animation: p-design-drift 28s ease-in-out infinite alternate;' : ''}
}
@keyframes p-design-drift { 0% { transform: translate3d(-4%, -3%, 0) rotate(0deg) scale(1); } 50% { transform: translate3d(3%, 2%, 0) rotate(6deg) scale(1.08); } 100% { transform: translate3d(-2%, 4%, 0) rotate(-4deg) scale(1.02); } }

/* Sidebar. Glass on wide screens only: on phones a backdrop filter would trap the fixed tab bar inside the top bar. */
@media (min-width: 861px) {
	.portal .p-side {
		background: var(--d-side)!important; border-right-color: var(--d-side-rim)!important;
		-webkit-backdrop-filter: ${sideFilter}; backdrop-filter: ${sideFilter};
	}
}
${d.floatSide ? `@media (min-width: 861px) {
	.portal .p-side { margin: ${d.sideGap}px 0 ${d.sideGap}px ${d.sideGap}px; top: ${d.sideGap}px; height: calc(100vh - ${d.sideGap * 2}px); border: 1px solid var(--d-side-rim)!important; border-radius: ${d.rSide}px; box-shadow: var(--d-side-sheen), var(--d-shade); }
}` : ''}
.portal .p-nav { gap: ${d.navGap}px; }
.portal .p-nav a { font-size: ${d.navSize}px; padding-top: ${d.navPad}px; padding-bottom: ${d.navPad}px; }
.portal .p-tree a { font-size: ${d.navSize - 1}px; padding-top: ${Math.max(2, d.navPad - 2)}px; padding-bottom: ${Math.max(2, d.navPad - 2)}px; }
.portal :is(.p-input, .p-select) { min-height: ${d.hInput}px; font-size: ${d.sInput}px; }
.portal :is(input, select).p-input { height: ${d.hInput}px; }
${d.sideAsSub ? `@media (min-width: 861px) { .portal :is(.p-nav a, .p-tree a, .p-nav-head, .p-guide, .p-user strong) { font-family: ${font(d.fSub)}; font-weight: ${d.wSub};${d.upperSub ? ' text-transform: uppercase; letter-spacing: 0.06em;' : ''} } }` : ''}
.portal .p-nav a i { color: ${iconColor}; }
.portal .p-pill { ${pill[d.pill]} }
${d.sideLines ? '' : '.portal :is(.p-top, .p-user) { border-color: transparent!important; }'}
${brand}

/* Flags */
${flags}

/* Count badges */
${counts}

/* Glass */
.portal .p-menu {
	background: var(--fl-bg)!important; border-color: var(--d-rim)!important; border-radius: ${Math.min(d.rCard, 12)}px!important;
	-webkit-backdrop-filter: var(--fl-blur)!important; backdrop-filter: var(--fl-blur)!important; box-shadow: var(--d-shade)!important;
}
.portal .p-menu li.active { background: color-mix(in srgb, var(--maia-accent) 14%, transparent); }
.portal :is(.p-card, .modal) {
	background: var(--d-card)!important; border-color: var(--d-rim)!important; border-radius: ${d.rCard}px!important;
	-webkit-backdrop-filter: ${filter}!important; backdrop-filter: ${filter}!important;
	box-shadow: var(--d-sheen), var(--d-shade)!important;
}
.portal :is(.p-input, .p-select) {
	border-radius: ${d.rInput}px!important; background: var(--d-field)!important; border-color: var(--d-field-line)!important; color: var(--maia-ink);
}
.portal :is(.p-nav a, .p-pill, .p-guide, .p-tree a, .p-menu li, .p-fold, .p-twist) { border-radius: ${d.rNav}px!important; }
.portal .p-user { border-radius: ${d.rNav}px; }

/* Type */
.portal h1 {
	font-family: ${font(d.fTitle)}; font-weight: ${d.wTitle}; font-size: ${d.sTitle}px; letter-spacing: ${d.lsTitle / 1000}em;
	${d.gradTitle ? 'background: linear-gradient(100deg, var(--maia-ink) 10%, var(--maia-accent) 55%); -webkit-background-clip: text; background-clip: text; color: transparent;' : ''}
}
.portal :is(h2, h3, .p-nav-head) {
	font-family: ${font(d.fSub)}; font-weight: ${d.wSub};${d.upperSub ? ' text-transform: uppercase; letter-spacing: 0.08em;' : ''}
}

/* Buttons */
.portal .p-btn {
	height: ${d.hBtn}px; padding: 0 ${d.pxBtn}px; line-height: 1; border-radius: ${d.rBtn}px; font-weight: ${d.wBtn};
	letter-spacing: ${d.lsBtn / 1000}em;${d.upperBtn ? ' text-transform: uppercase;' : ''}
	transition: box-shadow 200ms ease, filter 160ms ease, background-color 160ms ease, border-color 160ms ease, color 160ms ease;
}
.portal .p-btn.small { height: ${Math.max(22, d.hBtn - 8)}px; padding: 0 ${Math.max(6, d.pxBtn - 4)}px; }
.portal .p-btn:not(.primary):not(.quiet):not(.on):not(.danger) {
	background: var(--d-btn2-bg); border-color: var(--d-btn2-border); box-shadow: var(--d-btn2-shadow);${d.secondary === 'glass' ? ` -webkit-backdrop-filter: ${filter}; backdrop-filter: ${filter};` : ''}
}
.portal .p-btn.primary {
	background: var(--d-btn-bg)!important; border: ${d.btn === 'outline' ? '1.5px' : '1px'} solid var(--d-btn-border)!important; color: var(--d-btn-color)!important;
	box-shadow: var(--d-btn-shadow); text-shadow: var(--d-btn-text); -webkit-backdrop-filter: var(--d-btn-filter); backdrop-filter: var(--d-btn-filter);
}
.portal .p-btn:not(:disabled):not(.danger):hover { filter: brightness(1.08); }
.portal .p-btn.primary:not(:disabled):hover { box-shadow: var(--d-btn-hover); }
`;
}

/** The palette and fonts on the public MAIA site, for previewing a design there (SitePreview).
    The site paints with the same --maia-* colours, so the two themes carry straight over. */
export function siteCss(d: Design): string {
	return `/* MAIA site preview of the portal design */
${block('html:root', themeVars(d.light, d, true))}
${block('html:root.dark', themeVars(d.dark, d, false))}
html:root, html:root.dark { --maia-nav-surface: var(--maia-canvas); --primary: var(--maia-accent); --background-color: var(--maia-canvas); }
body { font-family: ${font(d.fBody)} !important; }
:is(h1, h2, .font-heading) { font-family: ${font(d.fTitle)} !important; }
:is(h3, h4) { font-family: ${font(d.fSub)} !important; }
body::before { content: ''; position: fixed; inset: ${d.drift ? '-15%' : '0'}; z-index: -1; pointer-events: none; background: var(--d-lights);${d.drift ? ' animation: p-design-drift 28s ease-in-out infinite alternate;' : ''} }
@keyframes p-design-drift { 0% { transform: translate3d(-4%, -3%, 0) rotate(0deg) scale(1); } 50% { transform: translate3d(3%, 2%, 0) rotate(6deg) scale(1.08); } 100% { transform: translate3d(-2%, 4%, 0) rotate(-4deg) scale(1.02); } }
`;
}

/** Accents to try with one click. Each has a lighter shade for dark mode and a deeper one for light. */
export const ACCENTS: { name: string; dark: string; light: string }[] = [
	{ name: 'MAIA purple', dark: '#9a70d6', light: '#6b43b8' },
	{ name: 'Violet', dark: '#a78bfa', light: '#6d28d9' },
	{ name: 'Indigo', dark: '#818cf8', light: '#4338ca' },
	{ name: 'Sky', dark: '#38bdf8', light: '#0369a1' },
	{ name: 'Teal', dark: '#2dd4bf', light: '#0f766e' },
	{ name: 'Green', dark: '#4ade80', light: '#15803d' },
	{ name: 'Gold', dark: '#f2aa36', light: '#b45309' },
	{ name: 'Coral', dark: '#fb7185', light: '#be123c' },
	{ name: 'Magenta', dark: '#e879f9', light: '#a21caf' },
	{ name: 'Silver', dark: '#e5e5e5', light: '#3f3f46' }
];

export const fontsOf = (d: Design) => [d.fTitle, d.fSub, d.fBody, ...(d.brand === 'text' && !d.sideAsSub ? [d.fBrand] : [])];
