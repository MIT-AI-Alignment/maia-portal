<script lang="ts">
	// The first time someone opens a project or a program: what it is and their part in it, then
	// where it talks, keeps its files and its documents, then the page guide. Guide shows it again.
	import { cubicOut, quintOut } from 'svelte/easing';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, me } from '../store';
	import { markWelcomed, spaceFor, welcomed, type Place, type Space } from '../welcome';

	/** Whether the page has a guide to go on to, and starting it. */
	export let canTour: () => boolean = () => false;
	export let onTour: () => void = () => {};
	let tours = false;

	$: space = $me ? spaceFor($db, $me, $page.url) : null;
	export let available = false;
	$: available = !!space;

	let shown: Space | null = null;
	let step = 0;
	let sheet: HTMLElement;
	/** Leaving for the page guide: the screen opens up into the page instead of just fading. */
	let into = false;
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	export function open() {
		if (!space) return;
		shown = space;
		step = 0;
		tours = canTour();
		// Keys go to the sheet, not to whatever opened it.
		setTimeout(() => sheet?.focus({ preventScroll: true }));
	}
	function close(then?: () => void) {
		into = !!then;
		if (shown) markWelcomed(shown.id);
		shown = null;
		if (then) setTimeout(then, calm ? 0 : 520);
	}
	const next = () => (step === 0 && shown?.places.length ? (step = 1) : close(tours ? onTour : undefined));
	function go(place: Place) {
		if (place.href.startsWith('/portal/')) return close(() => goto(place.href));
		window.open(place.href, '_blank', 'noopener');
	}
	const external = (place: Place) => !place.href.startsWith('/portal/');

	function key(event: KeyboardEvent) {
		if (!shown) return;
		if (event.key === 'Escape') return close();
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const typing = (event.target as HTMLElement | null)?.closest?.('a, button, input, textarea');
		if (event.key === 'ArrowRight' || (event.key === 'Enter' && !typing)) { event.preventDefault(); next(); }
		if (event.key === 'ArrowLeft' && step > 0) { event.preventDefault(); step = 0; }
		const n = Number(event.key);
		if (step === 1 && n >= 1 && n <= Math.min(9, shown.places.length)) { event.preventDefault(); go(shown.places[n - 1]); }
	}

	afterNavigate(() => {
		shown = null;
		setTimeout(() => { if (space && !welcomed(space.id)) open(); }, 450);
	});

	// Each line arrives out of a soft blur, a little after the one above it.
	const appear = (node: Element, { delay = 0, rise = 14, duration = 700 } = {}) => ({
		delay: calm ? 0 : delay, duration: calm ? 0 : duration, easing: quintOut,
		css: (t: number) => `opacity: ${t}; filter: blur(${(1 - t) * 14}px); transform: translateY(${(1 - t) * rise}px) scale(${0.97 + 0.03 * t})`
	});
	const leave = (node: Element) => ({ duration: calm ? 0 : 260, easing: cubicOut, css: (t: number) => `opacity: ${t}; filter: blur(${(1 - t) * 10}px); transform: translateY(${(t - 1) * 10}px)` });
	const layer = (node: Element, { out = false } = {}) => ({
		duration: calm ? 0 : out ? 520 : 600, easing: cubicOut,
		css: (t: number) => (out && into ? `opacity: ${t}; transform: scale(${1.06 - 0.06 * t}); filter: blur(${(1 - t) * 18}px)` : `opacity: ${t}`)
	});
	const tick = (i: number) => 160 + i * 55;
</script>

<svelte:window on:keydown={key} />

{#if shown}
	<div class="welcome" role="dialog" aria-modal="true" aria-label={shown.name} tabindex="-1" bind:this={sheet} in:layer out:layer={{ out: true }}>
		<div class="aurora" aria-hidden="true"><span></span><span></span><span></span></div>

		<header class="top">
			<div class="bars" aria-label="Step {step + 1} of {shown.places.length ? 2 : 1}">
				<span class:on={step >= 0}></span>{#if shown.places.length}<span class:on={step >= 1}></span>{/if}
			</div>
			<button type="button" class="skip" title="Close. Guide in the sidebar shows this again." on:click={() => close()}>{step === 0 ? 'Skip' : 'Close'}</button>
		</header>

		<div class="stage">
			{#key step}
				<div class="screen" out:leave>
					{#if step === 0}
						<div class="hello">
							<div class="mark" in:appear={{ delay: 120, rise: 0, duration: 1000 }}>
								<span class="halo" aria-hidden="true"></span>
								<span class="tile"><i class={shown.icon} aria-hidden="true"></i></span>
							</div>
							<h2 in:appear={{ delay: 380 }}>{shown.name}</h2>
							{#if shown.about}<p class="about" in:appear={{ delay: 520 }}>{shown.about}</p>{/if}
							{#if shown.role}<p class="role" in:appear={{ delay: 660 }}>{shown.role}</p>{/if}
						</div>
					{:else}
						<div class="where">
							<h2 in:appear={{ delay: 60 }}>Where things are</h2>
							<ul>
								{#each shown.places as place, i}
									<li in:appear={{ delay: tick(i), rise: 10 }}>
										<a href={place.href} target={external(place) ? '_blank' : undefined} rel="noopener" on:click|preventDefault={() => go(place)} title="Open {place.title}">
											<span class="glyph"><i class={place.icon} aria-hidden="true"></i></span>
											<span class="words"><strong>{place.title}</strong><span class="p-cut">{place.detail}</span></span>
											{#if i < 9}<kbd aria-hidden="true">{i + 1}</kbd>{/if}
										</a>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
				</div>
			{/key}
		</div>

		<footer class="foot">
			{#key step}
				<div class="act" in:appear={{ delay: step === 0 ? 820 : tick(shown.places.length), rise: 8 }}>
					<button type="button" class="go" on:click={next}>{step === 0 && shown.places.length ? 'Continue' : tours ? 'Show me around' : 'Done'}<kbd class="enter" aria-hidden="true">Return</kbd></button>
				</div>
			{/key}
		</footer>
	</div>
{/if}

<style>
	/* The whole screen, not a box: the page goes soft and dark behind, light drifts through it. */
	.welcome {
		position: fixed; inset: 0; z-index: 120; outline: none; overflow: hidden;
		display: grid; grid-template-rows: auto 1fr auto;
		background: color-mix(in srgb, var(--maia-canvas) 90%, transparent);
		-webkit-backdrop-filter: blur(36px) saturate(1.5); backdrop-filter: blur(36px) saturate(1.5);
	}
	.aurora { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
	.aurora span { position: absolute; width: 60vmax; height: 60vmax; border-radius: 50%; filter: blur(90px); opacity: 0.32; will-change: transform; }
	.aurora span:nth-child(1) { left: -18vmax; top: -24vmax; background: var(--maia-accent); animation: drift-a 26s ease-in-out infinite alternate; }
	.aurora span:nth-child(2) { right: -22vmax; top: 8vmax; background: var(--p-s1); opacity: 0.2; animation: drift-b 32s ease-in-out infinite alternate; }
	.aurora span:nth-child(3) { left: 12vmax; bottom: -34vmax; background: #d8609f; opacity: 0.18; animation: drift-c 38s ease-in-out infinite alternate; }
	@keyframes drift-a { to { transform: translate(14vmax, 10vmax) scale(1.1); } }
	@keyframes drift-b { to { transform: translate(-12vmax, 14vmax) scale(0.9); } }
	@keyframes drift-c { to { transform: translate(10vmax, -12vmax) scale(1.15); } }

	.top { position: relative; display: flex; justify-content: center; align-items: center; padding: 22px 24px 0; min-height: 40px; }
	.bars { display: flex; gap: 6px; }
	.bars span { width: 36px; height: 3px; border-radius: 2px; background: color-mix(in srgb, var(--maia-ink) 16%, transparent); overflow: hidden; position: relative; }
	.bars span::after { content: ''; position: absolute; inset: 0; background: var(--maia-ink); transform: scaleX(0); transform-origin: left; transition: transform 600ms cubic-bezier(0.2, 0.8, 0.2, 1); }
	.bars span.on::after { transform: scaleX(1); }
	.skip {
		position: absolute; right: 20px; top: 16px; padding: 6px 12px; border: 0; border-radius: 999px; background: none;
		font: inherit; font-size: 14px; color: var(--maia-muted); cursor: pointer;
	}
	.skip:hover { color: var(--maia-ink); background: var(--p-hover); }

	.stage { display: grid; place-items: center; min-height: 0; overflow-y: auto; padding: 0 24px; }
	.stage > .screen { grid-area: 1 / 1; width: 100%; max-width: 560px; }

	.hello { display: flex; flex-direction: column; align-items: center; text-align: center; }
	.mark { position: relative; width: 104px; height: 104px; margin-bottom: 36px; }
	/* The one flourish: the symbol sits on a slow turning ring of light. */
	.halo {
		position: absolute; inset: -30px; border-radius: 50%; filter: blur(26px); opacity: 0.9;
		background: conic-gradient(from 0deg, var(--maia-accent), var(--p-s1), #e46fb0, var(--maia-accent));
		animation: turn 9s linear infinite;
	}
	.tile {
		position: relative; display: grid; place-items: center; width: 100%; height: 100%; border-radius: 30px;
		background: linear-gradient(155deg, color-mix(in srgb, var(--maia-accent) 66%, #fff) 0%, var(--maia-accent) 55%, color-mix(in srgb, var(--maia-accent) 68%, #000) 100%);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 18px 40px -12px color-mix(in srgb, var(--maia-accent) 70%, transparent);
		color: #fff; font-size: 42px;
	}
	@keyframes turn { to { transform: rotate(1turn); } }
	@media (prefers-reduced-motion: reduce) { .halo, .aurora span { animation: none; } }
	.hello h2 { margin: 0; font-size: clamp(34px, 6vw, 56px); line-height: 1.05; font-weight: 600; letter-spacing: -0.02em; text-transform: none; text-wrap: balance; }
	.about { margin: 18px 0 0; max-width: 38ch; color: var(--maia-muted); font-size: 18px; line-height: 1.5; text-wrap: pretty; }
	.role {
		margin: 26px 0 0; padding: 6px 14px; border-radius: 999px; font-size: 14px;
		background: color-mix(in srgb, var(--maia-accent) 14%, transparent); color: var(--maia-accent);
	}
	:global(.dark) .role { color: color-mix(in srgb, var(--maia-accent) 55%, #fff); }

	.where h2 { margin: 0 0 22px; text-align: center; font-size: clamp(28px, 4.4vw, 40px); line-height: 1.1; font-weight: 600; letter-spacing: -0.02em; text-transform: none; }
	.where ul { list-style: none; margin: 0 auto; padding: 0; max-width: 460px; display: flex; flex-direction: column; gap: 4px; }
	.where a {
		display: flex; align-items: center; gap: 14px; padding: 10px 12px; border-radius: 14px;
		color: inherit; text-decoration: none; transition: background 140ms, transform 140ms;
	}
	.where a:hover, .where a:focus-visible { background: color-mix(in srgb, var(--maia-card) 70%, transparent); outline: none; }
	.where a:active { transform: scale(0.985); }
	.where a:focus-visible { box-shadow: 0 0 0 2px var(--maia-accent); }
	.glyph {
		flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; font-size: 17px;
		background: color-mix(in srgb, var(--maia-card) 80%, transparent); color: var(--maia-ink);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--maia-border) 60%, transparent);
	}
	.words { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
	.words strong { font-size: 15px; font-weight: 600; }
	.words span { font-size: 13px; color: var(--maia-muted); }
	kbd {
		flex: none; min-width: 22px; height: 22px; padding: 0 6px; display: inline-grid; place-items: center; border-radius: 6px; font: inherit; font-size: 12px;
		color: var(--maia-muted); border: 1px solid color-mix(in srgb, var(--maia-border) 80%, transparent);
	}

	.foot { display: flex; justify-content: center; padding: 20px 24px max(36px, env(safe-area-inset-bottom)); }
	.act { display: flex; flex-direction: column; align-items: center; gap: 12px; }
	.go {
		min-width: 220px; height: 48px; padding: 0 28px; border: 0; border-radius: 999px; cursor: pointer;
		font: inherit; font-size: 16px; font-weight: 600; color: #fff; background: var(--maia-action);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 10px 30px -10px color-mix(in srgb, var(--maia-action) 80%, transparent);
		transition: transform 140ms, filter 140ms;
	}
	.go:hover { filter: brightness(1.08); }
	.go:active { transform: scale(0.97); }
	.go:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 3px; }
	.go { display: inline-flex; align-items: center; justify-content: center; gap: 12px; }
	.go .enter { color: rgba(255, 255, 255, 0.75); border-color: rgba(255, 255, 255, 0.3); font-weight: 500; }

	@media (max-width: 640px) {
		.mark { width: 88px; height: 88px; margin-bottom: 28px; }
		.tile { border-radius: 26px; font-size: 36px; }
		.about { font-size: 16px; }
		.go { width: 100%; min-width: 0; }
		.act { width: 100%; }
		kbd { display: none; }
	}
	@media (hover: none) { kbd { display: none; } }
</style>
