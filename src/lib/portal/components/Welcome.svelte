<script lang="ts">
	// The first time someone opens a project or a program: what it is and their part in it, then
	// where it talks, keeps its files and its documents, then the page guide. Guide shows it again.
	import { fade, fly, scale } from 'svelte/transition';
	import { backOut, cubicOut } from 'svelte/easing';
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
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const narrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches;

	export function open() {
		if (!space) return;
		shown = space;
		step = 0;
		tours = canTour();
		// Keys go to the sheet, not to whatever opened it.
		setTimeout(() => sheet?.focus({ preventScroll: true }));
	}
	function close(then?: () => void) {
		if (shown) markWelcomed(shown.id);
		shown = null;
		if (then) setTimeout(then, calm ? 0 : 280);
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
	const rise = (node: Element) => (narrow() ? fly(node, { y: 380, duration: calm ? 0 : 420, easing: cubicOut, opacity: 1 }) : scale(node, { start: 0.94, duration: calm ? 0 : 380, easing: cubicOut }));
</script>

<svelte:window on:keydown={key} />

{#if shown}
	<div class="veil" transition:fade={{ duration: calm ? 0 : 260 }} on:click={() => close()} aria-hidden="true"></div>
	<div class="sheet" role="dialog" aria-modal="true" aria-label={shown.name} tabindex="-1" bind:this={sheet} transition:rise>
		<div class="stage">
			{#key step}
				<div class="screen" in:fly={{ x: step ? 24 : -24, duration: calm ? 0 : 360, delay: calm ? 0 : 90, easing: cubicOut }} out:fade={{ duration: calm ? 0 : 120 }}>
					{#if step === 0}
						<div class="hello">
							<div class="mark" in:scale={{ start: 0.5, duration: calm ? 0 : 700, delay: calm ? 0 : 120, easing: backOut }}>
								<span class="halo" aria-hidden="true"></span>
								<span class="tile"><i class={shown.icon} aria-hidden="true"></i></span>
							</div>
							<h2>{shown.name}</h2>
							{#if shown.about}<p class="about">{shown.about}</p>{/if}
							{#if shown.role}<p class="role">{shown.role}</p>{/if}
						</div>
					{:else}
						<div class="where">
							<h2>Where things are</h2>
							<ul>
								{#each shown.places as place, i}
									<li>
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
		<footer>
			<span class="dots" aria-label="Step {step + 1} of {shown.places.length ? 2 : 1}">
				<span class:on={step === 0}></span>{#if shown.places.length}<span class:on={step === 1}></span>{/if}
			</span>
			<span class="go">
				<button type="button" class="p-btn quiet" title="Close. Guide in the sidebar shows this again." on:click={() => close()}>{step === 0 ? 'Skip' : 'Close'}</button>
				<button type="button" class="p-btn primary" on:click={next}>
					{step === 0 && shown.places.length ? 'Continue' : tours ? 'Show me around' : 'Done'}
				</button>
			</span>
		</footer>
	</div>
{/if}

<style>
	.veil {
		position: fixed; inset: 0; z-index: 90;
		background: color-mix(in srgb, var(--maia-canvas) 40%, rgba(10, 6, 18, 0.35));
		-webkit-backdrop-filter: blur(10px) saturate(1.2); backdrop-filter: blur(10px) saturate(1.2);
	}
	.sheet {
		position: fixed; z-index: 91; left: 50%; top: 50%; translate: -50% -50%;
		width: min(440px, calc(100vw - 32px)); max-height: min(620px, calc(100vh - 48px));
		display: flex; flex-direction: column;
		border-radius: 22px; border: 1px solid color-mix(in srgb, var(--maia-border) 70%, transparent);
		background: color-mix(in srgb, var(--maia-card) 86%, transparent);
		-webkit-backdrop-filter: blur(28px) saturate(1.6); backdrop-filter: blur(28px) saturate(1.6);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 22%, transparent), 0 30px 80px -20px rgba(20, 8, 40, 0.45), 0 2px 8px rgba(20, 8, 40, 0.12);
		overflow: hidden; outline: none;
	}
	.stage { display: grid; flex: 1; min-height: 0; overflow-y: auto; }
	.stage > .screen { grid-area: 1 / 1; min-width: 0; }

	.hello { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 44px 32px 8px; }
	/* The one flourish: the symbol sits on a slow turning ring of light. */
	.mark { position: relative; width: 76px; height: 76px; margin-bottom: 22px; }
	.halo {
		position: absolute; inset: -18px; border-radius: 50%; filter: blur(18px); opacity: 0.85;
		background: conic-gradient(from 0deg, var(--maia-accent), var(--p-s1), #e46fb0, var(--maia-accent));
		animation: turn 9s linear infinite;
	}
	.tile {
		position: relative; display: grid; place-items: center; width: 100%; height: 100%; border-radius: 22px;
		background: linear-gradient(155deg, color-mix(in srgb, var(--maia-accent) 70%, #fff) 0%, var(--maia-accent) 55%, color-mix(in srgb, var(--maia-accent) 70%, #000) 100%);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 8px 24px -6px color-mix(in srgb, var(--maia-accent) 60%, transparent);
		color: #fff; font-size: 30px;
	}
	@keyframes turn { to { transform: rotate(1turn); } }
	@media (prefers-reduced-motion: reduce) { .halo { animation: none; } }
	.hello h2 { margin: 0; font-size: 28px; line-height: 1.15; font-weight: 500; text-transform: none; letter-spacing: 0; text-wrap: balance; }
	.about { margin: 10px 0 0; max-width: 34ch; color: var(--maia-muted); font-size: 15px; line-height: 1.5; text-wrap: pretty; }
	.role {
		margin: 18px 0 0; padding: 4px 12px; border-radius: 999px; font-size: 13px;
		background: color-mix(in srgb, var(--maia-accent) 13%, transparent); color: var(--maia-accent);
	}
	:global(.dark) .role { color: color-mix(in srgb, var(--maia-accent) 60%, #fff); }

	.where { padding: 26px 14px 6px; }
	.where h2 { margin: 0 12px 12px; font-size: 18px; font-weight: 600; }
	.where ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
	.where a {
		display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 12px;
		color: inherit; text-decoration: none; transition: background 120ms;
	}
	.where a:hover, .where a:focus-visible { background: var(--p-hover); outline: none; }
	.where a:focus-visible { box-shadow: 0 0 0 2px var(--maia-accent); }
	.glyph {
		flex: none; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; font-size: 15px;
		background: color-mix(in srgb, var(--maia-ink) 7%, transparent); color: var(--maia-ink);
	}
	.words { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
	.words strong { font-size: 14px; font-weight: 600; }
	.words span { font-size: 13px; color: var(--maia-muted); }
	kbd {
		flex: none; min-width: 22px; height: 22px; display: grid; place-items: center; border-radius: 6px; font: inherit; font-size: 12px;
		color: var(--maia-muted); border: 1px solid var(--maia-border); background: color-mix(in srgb, var(--maia-card) 60%, transparent);
	}

	footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px 20px; }
	.dots { display: inline-flex; gap: 6px; }
	.dots span { width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--maia-ink) 20%, transparent); transition: width 240ms cubic-bezier(0.2, 0.8, 0.2, 1), background 240ms; }
	.dots span.on { width: 18px; border-radius: 3px; background: var(--maia-accent); }
	.go { display: inline-flex; gap: 8px; }

	/* On a phone it is a sheet from the bottom of the screen. */
	@media (max-width: 640px) {
		.sheet { left: 0; right: 0; top: auto; bottom: 0; translate: none; width: auto; max-height: calc(100vh - 40px); border-radius: 22px 22px 0 0; border-bottom: none; padding-bottom: env(safe-area-inset-bottom); }
		.hello { padding-top: 36px; }
		kbd { display: none; }
		footer .go { flex: 1; justify-content: flex-end; }
	}
	@media (hover: none) { kbd { display: none; } }
</style>
