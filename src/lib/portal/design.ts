// Design panel (components/DesignPanel.svelte): try colours, glass, the sidebar, corners,
// fonts and buttons on the live portal. Local only; nothing here is sent anywhere.
// Colours come in two palettes, one for the light theme and one for the dark, so the theme
// switch flips the whole design. "Copy CSS" hands over the stylesheet for keeping.

export type ButtonStyle = 'solid' | 'gradient' | 'glass' | 'outline' | 'neon';
export type Secondary = 'glass' | 'outline' | 'ghost';
export type Backdrop = 'solid' | 'aurora' | 'spotlight' | 'mesh';
export type Pill = 'fill' | 'glass' | 'bar' | 'outline';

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
};

export type Design = {
	light: Palette;
	dark: Palette;
	backdrop: Backdrop;
	drift: boolean;
	grid: boolean;
	blur: number;
	saturate: number;
	reflect: number; // 0–100, the sheen under the pointer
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
	brand: 'logo' | 'text';
	brandText: string;
	fBrand: string;
	wBrand: number;
	sBrand: number;
	lsBrand: number;
	upperBrand: boolean;
	gradBrand: boolean;
	// Corners
	rCard: number;
	rNav: number;
	rInput: number;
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
		ink: '#f7f3fa', accent: '#9a70d6', btn2: '#3dc0f5'
	},
	light: {
		bg: '#f1f0f6', glow1: '#47f592', glow2: '#3dc0f5', glow3: '#735ff2', glowStrength: 55,
		side: '#ffffff', sideAlpha: 45, sideRim: 75, card: '#ffffff', cardAlpha: 50, rim: 75, shadow: 14,
		ink: '#120d1c', accent: '#6b43b8', btn2: '#1d9fd1'
	},
	backdrop: 'spotlight', drift: true, grid: true, blur: 24, saturate: 137, reflect: 35,
	sideBlur: 24, floatSide: false, rSide: 20, sideGap: 12, sideLines: true, navSize: 15, navPad: 8, navGap: 2, pill: 'fill', pillStrength: 15, icons: 'muted',
	brand: 'logo', brandText: 'MIT AI Alignment', fBrand: 'Chakra Petch', wBrand: 600, sBrand: 18, lsBrand: 0, upperBrand: false, gradBrand: false,
	rCard: 4, rNav: 2, rInput: 3,
	fTitle: 'Chakra Petch', wTitle: 300, sTitle: 30, lsTitle: -20, gradTitle: false, fSub: 'Outfit', wSub: 300, upperSub: true, fBody: 'Chakra Petch', sBody: 15.5,
	btn: 'glass', secondary: 'outline', rBtn: 1, hBtn: 34, pxBtn: 14, wBtn: 600, upperBtn: false, lsBtn: 0, glowBtn: 48
};

export const PRESETS: { name: string; note: string; design: Design | null }[] = [
	{ name: 'Current version', note: 'Saved Nov 26: grid, green and cyan light, Chakra Petch', design: CURRENT },
	{ name: 'Site default', note: 'The portal as it ships, no overrides', design: null }
];
export const DEFAULT = CURRENT;
export const clone = (d: Design): Design => JSON.parse(JSON.stringify(d));

// ---------- the stylesheet ----------
const quote = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"';
const font = (f: string) => `"${f}", system-ui, sans-serif`;

/** The custom properties for one theme. Everything theme-dependent goes through these. */
function themeVars(p: Palette, d: Design, light: boolean) {
	const g = p.glowStrength / 100;
	const at = (c: string, k = 1) => rgba(c, g * (light ? 0.85 : 0.55) * k);
	const lights: Record<Backdrop, string> = {
		solid: 'none',
		aurora: `radial-gradient(55vw 45vh at 12% 8%, ${at(p.glow1)}, transparent 70%), radial-gradient(50vw 50vh at 88% 18%, ${at(p.glow2)}, transparent 70%), radial-gradient(60vw 45vh at 55% 100%, ${at(p.glow3)}, transparent 72%)`,
		spotlight: `radial-gradient(70vw 55vh at 50% -12%, ${at(p.glow1, 1.2)}, transparent 70%), radial-gradient(40vw 40vh at 100% 100%, ${at(p.glow2, 0.8)}, transparent 70%), radial-gradient(35vw 35vh at 0% 80%, ${at(p.glow3, 0.6)}, transparent 70%)`,
		mesh: `radial-gradient(40vw 40vh at 20% 25%, ${at(p.glow1)}, transparent 65%), radial-gradient(40vw 40vh at 80% 30%, ${at(p.glow2)}, transparent 65%), radial-gradient(45vw 40vh at 70% 85%, ${at(p.glow3)}, transparent 65%), radial-gradient(35vw 35vh at 25% 85%, ${at(p.glow1, 0.7)}, transparent 65%)`
	};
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
		'--maia-canvas': p.bg, '--maia-card': p.card, '--maia-ink': p.ink, '--maia-muted': rgba(p.ink, 0.62),
		'--maia-border': rgba(p.ink, light ? 0.1 : 0.09), '--maia-accent': p.accent, '--maia-action': p.accent, '--maia-feature': p.accent,
		'--d-lights': lights[d.backdrop],
		'--d-grid': d.grid ? `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)` : 'none',
		'--d-side': rgba(p.side, p.sideAlpha / 100), '--d-side-rim': rgba('#ffffff', p.sideRim / 100), '--d-side-sheen': sheen(p.sideRim),
		'--d-card': rgba(p.card, p.cardAlpha / 100), '--d-rim': rgba('#ffffff', p.rim / 100), '--d-sheen': sheen(p.rim),
		'--d-shade': `0 ${8 + p.shadow / 4}px ${24 + p.shadow / 2}px -10px rgba(0,0,0,${+((p.shadow / 100) * (light ? 0.35 : 0.8)).toFixed(3)})`,
		'--d-field': rgba(p.ink, light ? 0.04 : 0.05), '--d-field-line': rgba(p.ink, 0.14),
		'--d-reflect': rgba('#ffffff', (d.reflect / 100) * (light ? 0.4 : 0.22)),
		'--d-ring': rgba(light ? p.accent : '#ffffff', 0.25 + d.reflect / 200),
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
	const brand = d.brand === 'text'
		? `.portal .p-brand img { display: none; }
.portal .p-brand::after {
	content: ${quote(d.brandText || ' ')}; font-family: ${font(d.fBrand)}; font-weight: ${d.wBrand}; font-size: ${d.sBrand}px; line-height: 1.15;
	letter-spacing: ${d.lsBrand / 1000}em; color: var(--maia-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;${d.upperBrand ? ' text-transform: uppercase;' : ''}
	${d.gradBrand ? 'background: linear-gradient(100deg, var(--maia-ink) 10%, var(--maia-accent) 60%); -webkit-background-clip: text; background-clip: text; color: transparent;' : ''}
}
.portal .rail .p-brand::after { content: ${quote((d.brandText || ' ').trim()[0] ?? ' ')}; }`
		: '';

	return `/* MAIA portal design */
${block('html:root', themeVars(d.light, d, true))}
${block('html:root.dark', themeVars(d.dark, d, false))}
.portal {
	--p-radius: ${d.rCard}px; --p-hover: color-mix(in srgb, var(--maia-ink) 7%, transparent);
	background-color: var(--maia-canvas); background-image: var(--d-grid); background-size: 44px 44px; color: var(--maia-ink);
	font-family: ${font(d.fBody)}; font-size: ${d.sBody}px;
}
.portal::before {
	background: var(--d-lights)!important;
	${d.drift ? 'inset: -15%!important; animation: p-design-drift 28s ease-in-out infinite alternate;' : ''}
}
@keyframes p-design-drift { 0% { transform: translate3d(-4%, -3%, 0) rotate(0deg) scale(1); } 50% { transform: translate3d(3%, 2%, 0) rotate(6deg) scale(1.08); } 100% { transform: translate3d(-2%, 4%, 0) rotate(-4deg) scale(1.02); } }

/* Sidebar */
.portal .p-side {
	background: var(--d-side)!important; border-right-color: var(--d-side-rim)!important;
	-webkit-backdrop-filter: ${sideFilter}; backdrop-filter: ${sideFilter};
}
${d.floatSide ? `@media (min-width: 861px) {
	.portal .p-side { margin: ${d.sideGap}px 0 ${d.sideGap}px ${d.sideGap}px; top: ${d.sideGap}px; height: calc(100vh - ${d.sideGap * 2}px); border: 1px solid var(--d-side-rim)!important; border-radius: ${d.rSide}px; box-shadow: var(--d-side-sheen), var(--d-shade); }
}` : ''}
.portal .p-nav { gap: ${d.navGap}px; }
.portal .p-nav a { font-size: ${d.navSize}px; padding-top: ${d.navPad}px; padding-bottom: ${d.navPad}px; }
.portal .p-nav a i { color: ${iconColor}; }
.portal .p-pill { ${pill[d.pill]} }
${d.sideLines ? '' : '.portal :is(.p-top, .p-user) { border-color: transparent!important; }'}
${brand}

/* Glass */
.portal :is(.p-card, .p-menu, .modal) {
	background: var(--d-card)!important; border-color: var(--d-rim)!important; border-radius: ${d.rCard}px!important;
	-webkit-backdrop-filter: ${filter}!important; backdrop-filter: ${filter}!important;
	box-shadow: var(--d-sheen), var(--d-shade)!important;
}
.portal :is(.p-input, .p-select) {
	border-radius: ${d.rInput}px!important; background: var(--d-field)!important; border-color: var(--d-field-line)!important; color: var(--maia-ink);
}
.portal :is(.p-nav a, .p-pill, .p-guide, .p-tree a, .p-menu li, .p-fold, .p-twist) { border-radius: ${d.rNav}px!important; }
.portal .p-user { border-radius: ${d.rNav}px; }

/* The light under the pointer: a soft reflection on the glass and a lit edge. */
.portal :is(.p-card, .p-side)::before {
	content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0; opacity: 0;
	background: radial-gradient(320px circle at var(--mx, 50%) var(--my, 0px), var(--d-reflect), transparent 65%);
	transition: opacity 260ms ease;
}
@media (min-width: 861px) {
	.portal .p-side { isolation: isolate; }
	.portal .p-side > * { position: relative; z-index: 1; }
	.portal .p-side > .p-resize { position: absolute; }
	.portal .p-side:hover::before { opacity: 1; }
}
@media (max-width: 860px) { .portal .p-side::before { display: none; } }
.portal .p-card:hover::before { opacity: 1; }
.portal .p-card::after {
	background: radial-gradient(240px circle at var(--mx, 50%) var(--my, 0px), var(--d-ring), color-mix(in srgb, var(--d-ring) 40%, transparent) 40%, transparent 72%)!important;
}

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
	height: ${d.hBtn}px; padding: 0 ${d.pxBtn}px; border-radius: ${d.rBtn}px; font-weight: ${d.wBtn};
	letter-spacing: ${d.lsBtn / 1000}em;${d.upperBtn ? ' text-transform: uppercase;' : ''}
	transition: transform 140ms ease, box-shadow 200ms ease, filter 160ms ease, background-color 160ms ease;
}
.portal .p-btn.small { height: ${Math.max(22, d.hBtn - 8)}px; padding: 0 ${Math.max(6, d.pxBtn - 4)}px; }
.portal .p-btn:not(.primary):not(.quiet):not(.on) {
	background: var(--d-btn2-bg); border-color: var(--d-btn2-border); box-shadow: var(--d-btn2-shadow);${d.secondary === 'glass' ? ` -webkit-backdrop-filter: ${filter}; backdrop-filter: ${filter};` : ''}
}
.portal .p-btn.primary {
	background: var(--d-btn-bg)!important; border: ${d.btn === 'outline' ? '1.5px' : '1px'} solid var(--d-btn-border)!important; color: var(--d-btn-color)!important;
	box-shadow: var(--d-btn-shadow); text-shadow: var(--d-btn-text); -webkit-backdrop-filter: var(--d-btn-filter); backdrop-filter: var(--d-btn-filter);
}
.portal .p-btn:not(:disabled):hover { transform: translateY(-1px); filter: brightness(1.08); }
.portal .p-btn.primary:not(:disabled):hover { box-shadow: var(--d-btn-hover); }
`;
}

export const fontsOf = (d: Design) => [d.fTitle, d.fSub, d.fBody, ...(d.brand === 'text' ? [d.fBrand] : [])];
