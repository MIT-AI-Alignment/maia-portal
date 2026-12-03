<script lang="ts">
	// A palette sidebar for trying looks on the live portal: colours and the light under the
	// glass, the sidebar and its title, corners, fonts and buttons. Shown only on localhost or
	// with ?design in the address. Everything stays in this browser; "Copy CSS" gives the stylesheet.
	// Colours are kept per theme: the panel edits whichever theme is showing.
	import { onMount } from 'svelte';
	import { setTheme, theme } from '$lib/stores/theme';
	import { ACCENTS, CURRENT, FONT_GROUPS, LAYOUTS, PRESETS, changesFrom, clone, css, flagPreview, fontsOf, loadFont, shuffleGlows, type Backdrop, type Design, type Palette } from '$lib/portal/design';

	const KEY = 'maia-portal:design-v4';
	type Tab = 'presets' | 'colors' | 'sidebar' | 'shape' | 'type' | 'buttons' | 'flags';
	const tabs: [Tab, string][] = [['presets', 'Presets'], ['colors', 'Colors'], ['sidebar', 'Sidebar'], ['shape', 'Corners'], ['type', 'Fonts'], ['buttons', 'Buttons'], ['flags', 'Flags']];
	const fontGroups = Object.entries(FONT_GROUPS).map(([group, list]) => [group, Object.keys(list)] as const);

	let shown = false;
	let open = false; // closed until someone opens it with the round button
	let on = true; // false: the site's own look
	let tab: Tab = 'presets';
	let d: Design = clone(CURRENT);
	let preset = 'Current version';
	let copied = false;
	// Also show this design on the public site (SitePreview, in the root layout), on this machine only.
	let site = false;
	let styleEl: HTMLStyleElement | null = null;

	onMount(() => {
		shown = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || new URLSearchParams(location.search).has('design');
		if (!shown) return;
		try {
			const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
			if (saved) {
				({ on, open, tab, preset } = saved);
				site = !!saved.site;
				d = { ...clone(CURRENT), ...saved.d, light: { ...CURRENT.light, ...saved.d?.light }, dark: { ...CURRENT.dark, ...saved.d?.dark } };
			}
		} catch {
			// Starts from the current version.
		}
		styleEl = document.createElement('style');
		styleEl.id = 'p-design';
		document.head.appendChild(styleEl);
		return () => styleEl?.remove();
	});

	$: mode = $theme;
	// Sample flags show while the Flags tab is open, so there is something to style.
	$: flagPreview.set(shown && open && tab === 'flags');
	function backdrop(b: Backdrop) {
		d.lights = clone({ ...CURRENT, lights: LAYOUTS[b] }).lights;
		set('backdrop', b);
	}
	const setLight = (i: number, key: 'x' | 'y' | 'size' | 'power', value: number) => ((d.lights[i] = { ...d.lights[i], [key]: value }), edit());
	const glowKeys = ['glow1', 'glow2', 'glow3'] as const;
	$: pal = d[mode];
	$: sheet = on ? css(d) : '';
	$: if (styleEl) {
		styleEl.textContent = sheet + (open ? '@media (min-width: 861px) { .portal .p-main { padding-right: 326px; } :root { --dp-w: 316px; } }' : '');
		if (on) fontsOf(d).forEach(loadFont);
	}
	$: if (shown) {
		try {
			// Only what differs from the current version is remembered, so new defaults still apply.
			localStorage.setItem(KEY, JSON.stringify({ on, open, tab, preset, d: changesFrom(d), site }));
		} catch {
			// Not remembered this time.
		}
	}

	function apply(p: (typeof PRESETS)[number]) {
		preset = p.name;
		if (!p.design) return (on = false);
		d = clone(p.design);
		on = true;
	}
	// Any edit switches the design on and marks the preset as changed.
	function edit() {
		on = true;
		if (preset === 'Site default') preset = 'Custom';
		else if (!preset.endsWith('(edited)') && preset !== 'Custom') preset += ' (edited)';
		d = d;
	}
	const set = (key: keyof Design, value: unknown) => (((d as Record<string, unknown>)[key] = value), edit());
	// One click sets both themes' accents (a lighter shade for dark, a deeper one for light).
	function accent(choice: (typeof ACCENTS)[number]) {
		d.dark = { ...d.dark, accent: choice.dark, count: choice.dark };
		d.light = { ...d.light, accent: choice.light, count: choice.light };
		edit();
	}
	const setPal = (key: keyof Palette, value: unknown) => (((d[mode] as Record<string, unknown>)[key] = value), edit());
	const hex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);
	async function copy() {
		await navigator.clipboard.writeText(css(d));
		copied = true;
		setTimeout(() => (copied = false), 1400);
	}
	function reset() {
		apply(PRESETS[0]);
	}
	const swatch = (p: Design | null) =>
		p ? `radial-gradient(circle at 50% 0%, ${p.dark.glow1}, transparent 60%), radial-gradient(circle at 100% 100%, ${p.dark.glow2}, transparent 60%), linear-gradient(90deg, ${p.dark.bg} 50%, ${p.light.bg} 50%)` : 'linear-gradient(135deg, #e3e1e8 50%, #1d1427 50%)';

	type Num<K> = { key: K; label: string; min: number; max: number; step?: number; unit?: string };
	const palNums: Num<keyof Palette>[] = [
		{ key: 'cardAlpha', label: 'Card opacity', min: 0, max: 100, unit: '%' },
		{ key: 'rim', label: 'Card rim', min: 0, max: 100, unit: '%' },
		{ key: 'shadow', label: 'Shadow', min: 0, max: 100, unit: '%' },
		{ key: 'glowStrength', label: 'Light strength', min: 0, max: 100, unit: '%' }
	];
	const glassNums: Num<keyof Design>[] = [
		{ key: 'blur', label: 'Blur', min: 0, max: 60, unit: 'px' },
		{ key: 'saturate', label: 'Saturation', min: 100, max: 260, unit: '%' }
	];
	const sideNums: Num<keyof Design>[] = [
		{ key: 'sideBlur', label: 'Blur', min: 0, max: 60, unit: 'px' }
	];
	const itemNums: Num<keyof Design>[] = [
		{ key: 'navSize', label: 'Text size', min: 12, max: 18, step: 0.5, unit: 'px' },
		{ key: 'navPad', label: 'Item height', min: 3, max: 14, unit: 'px' },
		{ key: 'navGap', label: 'Space between', min: 0, max: 10, unit: 'px' },
		{ key: 'pillStrength', label: 'Highlight strength', min: 0, max: 50, unit: '%' }
	];
	const shapeNums: Num<keyof Design>[] = [
		{ key: 'rCard', label: 'Cards and dialogs', min: 0, max: 40, unit: 'px' },
		{ key: 'rNav', label: 'Sidebar items', min: 0, max: 24, unit: 'px' },
		{ key: 'rInput', label: 'Inputs and selects', min: 0, max: 24, unit: 'px' },
		{ key: 'rSide', label: 'Floating sidebar', min: 0, max: 40, unit: 'px' }
	];
	const flagNums: Num<keyof Design>[] = [
		{ key: 'flagAlpha', label: 'Opacity', min: 0, max: 100, unit: '%' },
		{ key: 'flagBlur', label: 'Blur', min: 0, max: 50, unit: 'px' },
		{ key: 'flagRadius', label: 'Corner radius', min: 0, max: 28, unit: 'px' },
		{ key: 'flagWidth', label: 'Width', min: 240, max: 460, step: 10, unit: 'px' },
		{ key: 'flagGlow', label: 'Glow', min: 0, max: 100, unit: '%' }
	];
	const inputNums: Num<keyof Design>[] = [
		{ key: 'hInput', label: 'Height', min: 26, max: 48, unit: 'px' },
		{ key: 'sInput', label: 'Text size', min: 12, max: 18, step: 0.5, unit: 'px' }
	];
	const btnNums: Num<keyof Design>[] = [
		{ key: 'rBtn', label: 'Corner radius', min: 0, max: 40, unit: 'px' },
		{ key: 'hBtn', label: 'Height', min: 24, max: 52, unit: 'px' },
		{ key: 'pxBtn', label: 'Side padding', min: 6, max: 32, unit: 'px' },
		{ key: 'wBtn', label: 'Weight', min: 300, max: 900, step: 100 },
		{ key: 'lsBtn', label: 'Letter spacing', min: -40, max: 200, step: 10 },
		{ key: 'glowBtn', label: 'Glow', min: 0, max: 100, unit: '%' }
	];
	const colors: { key: keyof Palette; label: string }[] = [
		{ key: 'bg', label: 'Background' },
		{ key: 'card', label: 'Cards' },
		{ key: 'ink', label: 'Text' },
		{ key: 'accent', label: 'Accent' }
	];
	const backdrops: Backdrop[] = ['solid', 'aurora', 'spotlight', 'mesh'];
</script>

{#if shown}
	{#if !open}
		<button type="button" class="dp-fab" title="Open the design panel" aria-label="Open the design panel" on:click={() => (open = true)}>
			<i class="fa-solid fa-palette" aria-hidden="true"></i>
		</button>
	{:else}
		<aside class="dp" aria-label="Design panel">
			<header>
				<span class="title"><i class="fa-solid fa-palette" aria-hidden="true"></i> Design</span>
				<label class="switch" title="Compare with the site's own look">
					<input type="checkbox" bind:checked={on} /><span>{on ? 'On' : 'Off'}</span>
				</label>
				<button type="button" class="x" title="Close the panel" aria-label="Close the panel" on:click={() => (open = false)}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
			</header>
			<p class="now">{on ? preset : 'Site default'}</p>
			<div class="accent">
				<span class="lab">Accent</span>
				<div class="swatches">
					{#each ACCENTS as choice}
						<button type="button" class="swatch" class:sel={pal.accent === (mode === 'dark' ? choice.dark : choice.light)} style:background={mode === 'dark' ? choice.dark : choice.light} title={choice.name} aria-label="Accent: {choice.name}" on:click={() => accent(choice)}></button>
					{/each}
					<input type="color" value={pal.accent} title="Pick any accent for the {mode} theme" aria-label="Accent color for the {mode} theme" on:input={e => setPal('accent', e.currentTarget.value)} />
				</div>
				<label class="check site"><input type="checkbox" bind:checked={site} /> Preview on the main site</label>
				<a class="open" href="/" target="_blank" rel="noopener" title="Open the public MAIA site in a new tab">Open site <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>
			</div>
			<nav>
				{#each tabs as [id, label]}
					<button type="button" class:sel={tab === id} on:click={() => (tab = id)}>{label}</button>
				{/each}
			</nav>

			<div class="body">
				{#if tab === 'presets'}
					<div class="presets">
						{#each PRESETS as p}
							<button type="button" class="preset" class:sel={on ? preset.startsWith(p.name) : !p.design} on:click={() => apply(p)}>
								<span class="sw" style:background={swatch(p.design)}></span>
								<span class="txt"><strong>{p.name}</strong><small>{p.note}</small></span>
							</button>
						{/each}
					</div>
				{:else if tab === 'colors' || tab === 'sidebar'}
					<div class="seg">
						<button type="button" class:sel={mode === 'light'} on:click={() => setTheme('light')}><i class="fa-solid fa-sun" aria-hidden="true"></i> Light</button>
						<button type="button" class:sel={mode === 'dark'} on:click={() => setTheme('dark')}><i class="fa-solid fa-moon" aria-hidden="true"></i> Dark</button>
					</div>
					<p class="hint">Colors here are the {mode} theme's. The theme switch in the sidebar flips between the two.</p>

					{#if tab === 'colors'}
						{#each colors as c}
							<div class="color">
								<span>{c.label}</span>
								<input type="color" value={pal[c.key]} on:input={e => setPal(c.key, e.currentTarget.value)} />
								<input class="hex" value={pal[c.key]} on:change={e => hex(e.currentTarget.value) && setPal(c.key, e.currentTarget.value)} />
							</div>
						{/each}
						{#each palNums as n}
							<label class="range">
								<span>{n.label}<b>{pal[n.key]}{n.unit ?? ''}</b></span>
								<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={pal[n.key]} on:input={e => setPal(n.key, +e.currentTarget.value)} />
							</label>
						{/each}
						<h4>Light underneath</h4>
						<div class="seg four">
							{#each backdrops as b}
								<button type="button" class:sel={d.backdrop === b} title="Moves the three lights into the {b} layout" on:click={() => backdrop(b)}>{b}</button>
							{/each}
						</div>
						{#if d.backdrop !== 'solid'}
							{#each glowKeys as key, i}
								<div class="light">
									<div class="color">
										<span>Light {i + 1}</span>
										<input type="color" value={pal[key]} on:input={e => setPal(key, e.currentTarget.value)} />
										<input class="hex" value={pal[key]} on:change={e => hex(e.currentTarget.value) && setPal(key, e.currentTarget.value)} />
									</div>
									<div class="pair">
										<label class="range"><span>Across<b>{d.lights[i].x}%</b></span><input type="range" min="-20" max="120" value={d.lights[i].x} on:input={e => setLight(i, 'x', +e.currentTarget.value)} /></label>
										<label class="range"><span>Down<b>{d.lights[i].y}%</b></span><input type="range" min="-30" max="130" value={d.lights[i].y} on:input={e => setLight(i, 'y', +e.currentTarget.value)} /></label>
										<label class="range"><span>Size<b>{d.lights[i].size}</b></span><input type="range" min="10" max="140" value={d.lights[i].size} on:input={e => setLight(i, 'size', +e.currentTarget.value)} /></label>
										<label class="range"><span>Brightness<b>{d.lights[i].power}×</b></span><input type="range" min="0" max="2.5" step="0.1" value={d.lights[i].power} on:input={e => setLight(i, 'power', +e.currentTarget.value)} /></label>
									</div>
								</div>
							{/each}
							<label class="range"><span>Softness<b>{d.fade}%</b></span><input type="range" min="30" max="100" value={d.fade} on:input={e => set('fade', +e.currentTarget.value)} /></label>
						{/if}
						<div class="row">
							<button type="button" class="ghost" on:click={() => ((d[mode] = { ...d[mode], ...shuffleGlows() }), edit())}><i class="fa-solid fa-shuffle" aria-hidden="true"></i> Shuffle lights</button>
							<label class="check"><input type="checkbox" bind:checked={d.drift} on:change={edit} /> Drift</label>
							<label class="check"><input type="checkbox" bind:checked={d.grid} on:change={edit} /> Grid</label>
						</div>
						<h4>Glass</h4>
						{#each glassNums as n}
							<label class="range">
								<span>{n.label}<b>{d[n.key]}{n.unit ?? ''}</b></span>
								<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={d[n.key]} on:input={e => set(n.key, +e.currentTarget.value)} />
							</label>
						{/each}
					{:else}
						<label class="check"><input type="checkbox" bind:checked={d.sideAsSub} on:change={edit} /> Title and items use the subtitle style</label>
						<p class="hint">Font, weight and case come from Subtitles in the Fonts tab.</p>
						<h4>Title</h4>
						<div class="seg">
							<button type="button" class:sel={d.brand === 'logo'} on:click={() => set('brand', 'logo')}>MAIA logo</button>
							<button type="button" class:sel={d.brand === 'text'} on:click={() => set('brand', 'text')}>Mark + text</button>
						</div>
						{#if d.brand === 'text'}
							<label class="check"><input type="checkbox" bind:checked={d.showMark} on:change={edit} /> Show the MAIA mark</label>
							{#if d.showMark}
								<label class="range"><span>Mark size<b>{d.markSize}px</b></span><input type="range" min="16" max="48" value={d.markSize} on:input={e => set('markSize', +e.currentTarget.value)} /></label>
							{/if}
							<input class="hex wide" value={d.brandText} placeholder="MIT AI Alignment" on:input={e => set('brandText', e.currentTarget.value)} />
							<label class="range"><span>Size<b>{d.sBrand}px</b></span><input type="range" min="12" max="30" value={d.sBrand} on:input={e => set('sBrand', +e.currentTarget.value)} /></label>
							{#if !d.sideAsSub}
							<select value={d.fBrand} on:change={e => set('fBrand', e.currentTarget.value)}>
								{#each fontGroups as [group, list]}<optgroup label={group}>{#each list as f}<option>{f}</option>{/each}</optgroup>{/each}
							</select>
							<label class="range"><span>Weight<b>{d.wBrand}</b></span><input type="range" min="200" max="900" step="100" value={d.wBrand} on:input={e => set('wBrand', +e.currentTarget.value)} /></label>
							<label class="range"><span>Letter spacing<b>{d.lsBrand / 1000}em</b></span><input type="range" min="-60" max="300" step="10" value={d.lsBrand} on:input={e => set('lsBrand', +e.currentTarget.value)} /></label>
							<div class="row">
								<label class="check"><input type="checkbox" bind:checked={d.upperBrand} on:change={edit} /> Uppercase</label>
							</div>
							{/if}
							<label class="check"><input type="checkbox" bind:checked={d.gradBrand} on:change={edit} /> Gradient</label>
							<span class="lab">Color</span>
							<div class="seg three">
								{#each [['ink', 'text'], ['accent', 'accent'], ['custom', 'custom']] as [v, label]}
									<button type="button" class:sel={d.brandColor === v} on:click={() => set('brandColor', v)}>{label}</button>
								{/each}
							</div>
							{#if d.brandColor === 'custom'}
								<div class="color">
									<span>Title color ({mode})</span>
									<input type="color" value={pal.brandInk} on:input={e => setPal('brandInk', e.currentTarget.value)} />
									<input class="hex" value={pal.brandInk} on:change={e => hex(e.currentTarget.value) && setPal('brandInk', e.currentTarget.value)} />
								</div>
							{/if}
						{:else}
							<label class="range"><span>Logo size<b>{d.logoSize}px</b></span><input type="range" min="20" max="64" value={d.logoSize} on:input={e => set('logoSize', +e.currentTarget.value)} /></label>
						{/if}
						<h4>Panel</h4>
						<div class="color">
							<span>Color</span>
							<input type="color" value={pal.side} on:input={e => setPal('side', e.currentTarget.value)} />
							<input class="hex" value={pal.side} on:change={e => hex(e.currentTarget.value) && setPal('side', e.currentTarget.value)} />
						</div>
						<label class="range"><span>Opacity<b>{pal.sideAlpha}%</b></span><input type="range" min="0" max="100" value={pal.sideAlpha} on:input={e => setPal('sideAlpha', +e.currentTarget.value)} /></label>
						<label class="range"><span>Rim<b>{pal.sideRim}%</b></span><input type="range" min="0" max="100" value={pal.sideRim} on:input={e => setPal('sideRim', +e.currentTarget.value)} /></label>
						{#each sideNums as n}
							<label class="range">
								<span>{n.label}<b>{d[n.key]}{n.unit ?? ''}</b></span>
								<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={d[n.key]} on:input={e => set(n.key, +e.currentTarget.value)} />
							</label>
						{/each}
						<label class="check"><input type="checkbox" bind:checked={d.floatSide} on:change={edit} /> Float off the edge</label>
						{#if d.floatSide}
							<label class="range"><span>Corner radius<b>{d.rSide}px</b></span><input type="range" min="0" max="40" value={d.rSide} on:input={e => set('rSide', +e.currentTarget.value)} /></label>
							<label class="range"><span>Gap from the edge<b>{d.sideGap}px</b></span><input type="range" min="0" max="28" value={d.sideGap} on:input={e => set('sideGap', +e.currentTarget.value)} /></label>
						{/if}
						<label class="check"><input type="checkbox" bind:checked={d.sideLines} on:change={edit} /> Divider lines</label>
						<h4>Items</h4>
						{#each itemNums as n}
							<label class="range">
								<span>{n.label}<b>{d[n.key]}{n.unit ?? ''}</b></span>
								<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={d[n.key]} on:input={e => set(n.key, +e.currentTarget.value)} />
							</label>
						{/each}
						<span class="lab">Current page highlight</span>
						<div class="seg four">
							{#each ['fill', 'glass', 'bar', 'outline'] as b}
								<button type="button" class:sel={d.pill === b} on:click={() => set('pill', b)}>{b}</button>
							{/each}
						</div>
						<h4>Count badges</h4>
						<div class="seg four">
							{#each ['solid', 'soft', 'outline', 'glass'] as v}
								<button type="button" class:sel={d.countStyle === v} on:click={() => set('countStyle', v)}>{v}</button>
							{/each}
						</div>
						<div class="seg three">
							{#each ['red', 'accent', 'custom'] as v}
								<button type="button" class:sel={d.countColor === v} on:click={() => set('countColor', v)}>{v}</button>
							{/each}
						</div>
						{#if d.countColor === 'custom'}
							<div class="color">
								<span>Badge color ({mode})</span>
								<input type="color" value={pal.count} on:input={e => setPal('count', e.currentTarget.value)} />
								<input class="hex" value={pal.count} on:change={e => hex(e.currentTarget.value) && setPal('count', e.currentTarget.value)} />
							</div>
						{/if}
						<div class="pair">
							<label class="range"><span>Size<b>{d.countSize}px</b></span><input type="range" min="12" max="26" value={d.countSize} on:input={e => set('countSize', +e.currentTarget.value)} /></label>
							<label class="range"><span>Roundness<b>{d.countRadius}px</b></span><input type="range" min="0" max="13" value={d.countRadius} on:input={e => set('countRadius', +e.currentTarget.value)} /></label>
							<label class="range"><span>Weight<b>{d.countWeight}</b></span><input type="range" min="400" max="900" step="100" value={d.countWeight} on:input={e => set('countWeight', +e.currentTarget.value)} /></label>
						</div>
						<span class="lab">Icons</span>
						<div class="seg three">
							{#each ['muted', 'accent', 'ink'] as b}
								<button type="button" class:sel={d.icons === b} on:click={() => set('icons', b)}>{b === 'ink' ? 'text' : b}</button>
							{/each}
						</div>
					{/if}
				{:else if tab === 'shape'}
					{#each shapeNums as n}
						<label class="range">
							<span>{n.label}<b>{d[n.key]}{n.unit ?? ''}</b></span>
							<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={d[n.key]} on:input={e => set(n.key, +e.currentTarget.value)} />
						</label>
					{/each}
					<div class="row">
						{#each [0, 6, 12, 20, 999] as r}
							<button type="button" class="ghost" on:click={() => ((d = { ...d, rCard: Math.min(r, 32), rNav: Math.min(r, 16), rInput: Math.min(r, 16), rSide: Math.min(r, 32), rBtn: r }), edit())}>{r === 999 ? 'Pill' : r}</button>
						{/each}
					</div>
					<p class="hint">Quick sets change every corner at once, buttons included.</p>
				{:else if tab === 'type'}
					<h4>Title</h4>
					<select value={d.fTitle} on:change={e => set('fTitle', e.currentTarget.value)}>
						{#each fontGroups as [group, list]}<optgroup label={group}>{#each list as f}<option>{f}</option>{/each}</optgroup>{/each}
					</select>
					<label class="range"><span>Size<b>{d.sTitle}px</b></span><input type="range" min="16" max="44" value={d.sTitle} on:input={e => set('sTitle', +e.currentTarget.value)} /></label>
					<label class="range"><span>Weight<b>{d.wTitle}</b></span><input type="range" min="200" max="900" step="100" value={d.wTitle} on:input={e => set('wTitle', +e.currentTarget.value)} /></label>
					<label class="range"><span>Letter spacing<b>{d.lsTitle / 1000}em</b></span><input type="range" min="-60" max="200" step="5" value={d.lsTitle} on:input={e => set('lsTitle', +e.currentTarget.value)} /></label>
					<label class="check"><input type="checkbox" bind:checked={d.gradTitle} on:change={edit} /> Gradient title</label>
					<h4>Subtitles</h4>
					<select value={d.fSub} on:change={e => set('fSub', e.currentTarget.value)}>
						{#each fontGroups as [group, list]}<optgroup label={group}>{#each list as f}<option>{f}</option>{/each}</optgroup>{/each}
					</select>
					<label class="range"><span>Weight<b>{d.wSub}</b></span><input type="range" min="300" max="900" step="50" value={d.wSub} on:input={e => set('wSub', +e.currentTarget.value)} /></label>
					<label class="check"><input type="checkbox" bind:checked={d.upperSub} on:change={edit} /> Uppercase</label>
					<h4>Text</h4>
					<select value={d.fBody} on:change={e => set('fBody', e.currentTarget.value)}>
						{#each fontGroups as [group, list]}<optgroup label={group}>{#each list as f}<option>{f}</option>{/each}</optgroup>{/each}
					</select>
					<label class="range"><span>Size<b>{d.sBody}px</b></span><input type="range" min="12" max="18" step="0.5" value={d.sBody} on:input={e => set('sBody', +e.currentTarget.value)} /></label>
					<p class="hint">The sidebar title has its own font, under Sidebar.</p>
				{:else if tab === 'flags'}
					<p class="hint">Two sample flags show while this tab is open. Real ones appear when someone has an AISF session, an event they registered for or a one-on-one in the next two days.</p>
					<div class="seg">
						<button type="button" class:sel={mode === 'light'} on:click={() => setTheme('light')}><i class="fa-solid fa-sun" aria-hidden="true"></i> Light</button>
						<button type="button" class:sel={mode === 'dark'} on:click={() => setTheme('dark')}><i class="fa-solid fa-moon" aria-hidden="true"></i> Dark</button>
					</div>
					<div class="color">
						<span>Background ({mode})</span>
						<input type="color" value={pal.flag} on:input={e => setPal('flag', e.currentTarget.value)} />
						<input class="hex" value={pal.flag} on:change={e => hex(e.currentTarget.value) && setPal('flag', e.currentTarget.value)} />
					</div>
					{#each flagNums as n}
						<label class="range">
							<span>{n.label}<b>{d[n.key]}{n.unit ?? ''}</b></span>
							<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={d[n.key]} on:input={e => set(n.key, +e.currentTarget.value)} />
						</label>
					{/each}
					<span class="lab">Edge</span>
					<div class="seg three">
						{#each [['accent', 'accent'], ['rim', 'glass rim'], ['none', 'none']] as [v, label]}
							<button type="button" class:sel={d.flagEdge === v} on:click={() => set('flagEdge', v)}>{label}</button>
						{/each}
					</div>
					<span class="lab">Where</span>
					<div class="seg three">
						{#each [['top-right', 'top right'], ['top-center', 'top middle'], ['bottom-right', 'bottom right']] as [v, label]}
							<button type="button" class:sel={d.flagSpot === v} on:click={() => set('flagSpot', v)}>{label}</button>
						{/each}
					</div>
					<span class="lab">Icon</span>
					<div class="seg three">
						{#each ['circle', 'square', 'none'] as v}
							<button type="button" class:sel={d.flagIcon === v} on:click={() => set('flagIcon', v)}>{v}</button>
						{/each}
					</div>
					<label class="check"><input type="checkbox" bind:checked={d.flagPole} on:change={edit} /> Accent bar down the left edge</label>
				{:else}
					<div class="preview">
						<button type="button" class="p-btn primary">Primary</button>
						<button type="button" class="p-btn">Secondary</button>
					</div>
					<h4>Primary style</h4>
					<div class="seg five">
						{#each ['solid', 'gradient', 'glass', 'outline', 'neon'] as b}
							<button type="button" class:sel={d.btn === b} on:click={() => set('btn', b)}>{b}</button>
						{/each}
					</div>
					{#if d.btn === 'gradient'}
						<div class="color">
							<span>Gradient end ({mode})</span>
							<input type="color" value={pal.btn2} on:input={e => setPal('btn2', e.currentTarget.value)} />
							<input class="hex" value={pal.btn2} on:change={e => hex(e.currentTarget.value) && setPal('btn2', e.currentTarget.value)} />
						</div>
					{/if}
					<h4>Secondary style</h4>
					<div class="seg three">
						{#each ['glass', 'outline', 'ghost'] as b}
							<button type="button" class:sel={d.secondary === b} on:click={() => set('secondary', b)}>{b}</button>
						{/each}
					</div>
					<h4>Shape and text</h4>
					{#each btnNums as n}
						<label class="range">
							<span>{n.label}<b>{d[n.key]}{n.unit ?? ''}</b></span>
							<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={d[n.key]} on:input={e => set(n.key, +e.currentTarget.value)} />
						</label>
					{/each}
					<label class="check"><input type="checkbox" bind:checked={d.upperBtn} on:change={edit} /> Uppercase</label>
					<h4>Text boxes</h4>
					{#each inputNums as n}
						<label class="range">
							<span>{n.label}<b>{d[n.key]}{n.unit ?? ''}</b></span>
							<input type="range" min={n.min} max={n.max} step={n.step ?? 1} value={d[n.key]} on:input={e => set(n.key, +e.currentTarget.value)} />
						</label>
					{/each}
				{/if}
			</div>

			<footer>
				<button type="button" class="ghost" title="Go back to the current version" on:click={reset}>Reset</button>
				<button type="button" class="go" on:click={copy} disabled={!on}>{copied ? 'Copied' : 'Copy CSS'}</button>
			</footer>
		</aside>
	{/if}
{/if}

<style>
	/* The panel keeps its own neutral look so it stays readable whatever is being tried. */
	.dp, .dp-fab {
		/* Dark whatever the page's theme, so the browser draws the font lists dark to match their light text. */
		color-scheme: dark;
		font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #eceaf4; letter-spacing: 0; text-transform: none;
	}
	.dp {
		position: fixed; z-index: 90; top: 10px; right: 10px; bottom: 10px; width: 306px; display: flex; flex-direction: column;
		background: rgba(18, 16, 26, 0.8); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 16px;
		-webkit-backdrop-filter: blur(24px) saturate(160%); backdrop-filter: blur(24px) saturate(160%);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 50px -20px rgba(0, 0, 0, 0.7); font-size: 13px;
	}
	.dp-fab {
		position: fixed; z-index: 90; right: 16px; bottom: 16px; width: 44px; height: 44px; border-radius: 50%;
		background: rgba(18, 16, 26, 0.75); border: 1px solid rgba(255, 255, 255, 0.18); font-size: 17px;
		-webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.6);
	}
	.dp-fab:hover { background: rgba(40, 34, 58, 0.85); }
	header { display: flex; align-items: center; gap: 8px; padding: 12px 12px 2px; }
	.title { font-weight: 650; font-size: 14px; flex: 1; }
	.title i { color: #b69cff; margin-right: 4px; }
	.now { margin: 0; padding: 0 12px 8px; color: rgba(236, 234, 244, 0.55); font-size: 12px; }
	.accent { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 6px 10px; padding: 0 12px 10px; }
	.swatches { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
	.swatch { width: 18px; height: 18px; border-radius: 50%; border: 2px solid rgba(255, 255, 255, 0.15); transition: border-color 140ms ease; }
	.swatch:hover { border-color: rgba(255, 255, 255, 0.6); }
	.swatch.sel { border-color: #fff; box-shadow: 0 0 0 1.5px rgba(18, 16, 26, 0.9) inset; }
	.swatches input[type='color'] { width: 22px; height: 22px; padding: 0; border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 50%; background: none; cursor: pointer; overflow: hidden; }
	.swatches input[type='color']::-webkit-color-swatch-wrapper { padding: 0; }
	.swatches input[type='color']::-webkit-color-swatch { border: 0; border-radius: 50%; }
	.accent .site { grid-column: 1 / 2; grid-column: 1 / -1; font-size: 12px; }
	.accent .open { grid-column: 1 / -1; justify-self: start; margin-top: -4px; font-size: 12px; color: #c9b6ff; text-decoration: none; }
	.accent .open:hover { text-decoration: underline; }
	.accent .open i { font-size: 10px; }
	.x { width: 26px; height: 26px; border-radius: 8px; color: rgba(236, 234, 244, 0.7); }
	.x:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
	.switch { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
	.switch input { accent-color: #9a70d6; }
	nav { display: grid; grid-template-columns: repeat(4, 1fr); padding: 0 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
	nav button { flex: 1; padding: 7px 0; font-size: 11.5px; color: rgba(236, 234, 244, 0.6); border-bottom: 2px solid transparent; }
	nav button.sel { color: #fff; border-bottom-color: #b69cff; }
	.body { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
	h4 { margin: 8px 0 -2px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(236, 234, 244, 0.5); }
	.lab { font-size: 12px; color: rgba(236, 234, 244, 0.8); margin-bottom: -4px; }
	.light { display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 10px; background: rgba(255, 255, 255, 0.035); }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
	.pair .range span { font-size: 11.5px; }
	.presets { display: flex; flex-direction: column; gap: 6px; }
	.preset { display: flex; align-items: center; gap: 10px; padding: 6px; border-radius: 12px; text-align: left; border: 1px solid transparent; }
	.preset:hover { background: rgba(255, 255, 255, 0.05); }
	.preset.sel { border-color: rgba(182, 156, 255, 0.6); background: rgba(154, 112, 214, 0.12); }
	.sw { flex: none; width: 52px; height: 40px; border-radius: 9px; border: 1px solid rgba(255, 255, 255, 0.12); }
	.txt { display: flex; flex-direction: column; min-width: 0; }
	.txt strong { font-weight: 600; font-size: 13px; }
	.txt small { font-size: 11.5px; color: rgba(236, 234, 244, 0.55); line-height: 1.35; }
	.color { display: grid; grid-template-columns: 1fr 30px 78px; align-items: center; gap: 8px; }
	.color input[type='color'] { width: 30px; height: 26px; padding: 0; border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 7px; background: none; cursor: pointer; }
	.color input[type='color']::-webkit-color-swatch-wrapper { padding: 2px; }
	.color input[type='color']::-webkit-color-swatch { border: 0; border-radius: 5px; }
	.hex, select { width: 100%; height: 28px; padding: 0 8px; border-radius: 7px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); color: inherit; font: 12px ui-monospace, monospace; }
	.hex.wide { font: 13px system-ui, sans-serif; }
	select { font: 13px system-ui, sans-serif; }
	select :is(option, optgroup) { background: #1b1826; }
	.range { display: flex; flex-direction: column; gap: 3px; }
	.range span { display: flex; justify-content: space-between; color: rgba(236, 234, 244, 0.8); }
	.range b { font-weight: 500; color: rgba(236, 234, 244, 0.5); font-variant-numeric: tabular-nums; }
	.range input { width: 100%; accent-color: #9a70d6; }
	.check { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; color: rgba(236, 234, 244, 0.85); }
	.check input { accent-color: #9a70d6; }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.seg { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2px; padding: 2px; border-radius: 9px; background: rgba(255, 255, 255, 0.05); }
	.seg.three { grid-template-columns: repeat(3, 1fr); }
	.seg.four { grid-template-columns: repeat(4, 1fr); }
	.seg.five { grid-template-columns: repeat(5, 1fr); }
	.seg button { padding: 5px 0; border-radius: 7px; font-size: 11.5px; text-transform: capitalize; color: rgba(236, 234, 244, 0.65); }
	.seg button i { font-size: 10px; margin-right: 3px; }
	.seg button.sel { background: rgba(255, 255, 255, 0.12); color: #fff; }
	.ghost { padding: 5px 10px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.14); font-size: 12px; color: rgba(236, 234, 244, 0.85); }
	.ghost:hover { background: rgba(255, 255, 255, 0.07); }
	.hint { margin: 0; font-size: 11.5px; color: rgba(236, 234, 244, 0.5); line-height: 1.4; }
	.preview { display: flex; gap: 10px; justify-content: center; padding: 18px 8px; border-radius: 12px; background: radial-gradient(circle at 30% 30%, rgba(154, 112, 214, 0.35), transparent 60%), radial-gradient(circle at 80% 80%, rgba(34, 211, 238, 0.25), transparent 60%), rgba(0, 0, 0, 0.3); }
	footer { display: flex; gap: 8px; padding: 10px 12px 12px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
	footer .ghost { flex: 1; }
	.go { flex: 2; padding: 6px 10px; border-radius: 8px; background: #8b63d6; color: #fff; font-weight: 600; font-size: 12.5px; }
	.go:disabled { opacity: 0.45; }
	@media (max-width: 860px) { .dp { top: auto; height: 62vh; left: 10px; width: auto; } .dp-fab { bottom: 80px; } }
</style>
