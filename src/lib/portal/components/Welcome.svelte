<script lang="ts">
	// The first time someone opens a project or a program: what it is and their part in it, then
	// where it talks, keeps its files and its documents, then the page guide. Guide shows it again.
	import { cubicOut } from 'svelte/easing';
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
		if (then) setTimeout(then, calm ? 0 : 200);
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

	// Plain fades: the screen and each step.
	const fade = (node: Element, { duration = 180 } = {}) => ({ duration: calm ? 0 : duration, easing: cubicOut, css: (t: number) => `opacity: ${t}` });
</script>

<svelte:window on:keydown={key} />

{#if shown}
	<div class="welcome" role="dialog" aria-modal="true" aria-label={shown.name} tabindex="-1" bind:this={sheet} transition:fade>
		<header class="top">
			{#if shown.places.length}<span class="p-small p-muted">Step {step + 1} of 2</span>{/if}
			<button type="button" class="p-btn quiet" title="Close. Guide in the sidebar shows this again." on:click={() => close()}>{step === 0 ? 'Skip' : 'Close'}</button>
		</header>

		<div class="stage">
			{#key step}
				<div class="screen" in:fade={{ duration: 220 }}>
					{#if step === 0}
						<span class="mark"><i class={shown.icon} aria-hidden="true"></i></span>
						<h1>{shown.name}</h1>
						{#if shown.about}<p class="about">{shown.about}</p>{/if}
						{#if shown.role}<p class="role">{shown.role}</p>{/if}
					{:else}
						<h1>Where things are</h1>
						<ul class="places">
							{#each shown.places as place}
								<li>
									<a href={place.href} target={external(place) ? '_blank' : undefined} rel="noopener" on:click|preventDefault={() => go(place)} title="Open {place.title}">
										<i class={place.icon} aria-hidden="true"></i>
										<span class="words"><strong>{place.title}</strong><span class="p-cut">{place.detail}</span></span>
									</a>
								</li>
							{/each}
						</ul>
					{/if}
					<button type="button" class="p-btn primary go" on:click={next}>{step === 0 && shown.places.length ? 'Continue' : tours ? 'Show me around' : 'Done'}</button>
				</div>
			{/key}
		</div>
	</div>
{/if}

<style>
	/* The whole screen, plain: the page's own background, one column of text. */
	.welcome {
		position: fixed; inset: 0; z-index: 120; outline: none; overflow: hidden;
		display: grid; grid-template-rows: auto 1fr; background: var(--maia-canvas);
	}
	.top { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px 0 24px; min-height: 48px; }
	.top .p-btn { margin-left: auto; }
	.stage { display: grid; place-items: center; min-height: 0; overflow-y: auto; padding: 24px 24px max(40px, env(safe-area-inset-bottom)); }
	.screen { width: 100%; max-width: 460px; display: flex; flex-direction: column; align-items: flex-start; }
	.mark {
		display: grid; place-items: center; width: 48px; height: 48px; margin-bottom: 24px;
		border: 1px solid var(--maia-border); border-radius: var(--p-radius, 4px); color: var(--maia-accent); font-size: 20px;
	}
	h1 { margin: 0; font-size: clamp(28px, 5vw, 36px); line-height: 1.15; text-wrap: balance; }
	.about { margin: 14px 0 0; color: var(--maia-muted); font-size: 16px; line-height: 1.55; text-wrap: pretty; }
	.role { margin: 14px 0 0; font-size: 15px; }
	.places { list-style: none; margin: 20px 0 0; padding: 0; width: 100%; border: 1px solid var(--maia-border); border-radius: var(--p-radius, 4px); }
	.places li + li { border-top: 1px solid var(--maia-border); }
	.places a { display: flex; align-items: center; gap: 14px; padding: 10px 14px; color: inherit; text-decoration: none; }
	.places a:hover { background: var(--p-hover); }
	.places i { flex: none; width: 18px; text-align: center; color: var(--maia-muted); font-size: 15px; }
	.words { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
	.words strong { font-size: 15px; font-weight: 600; }
	.words span { font-size: 13px; color: var(--maia-muted); }
	.go { margin-top: 32px; min-width: 140px; }
	@media (max-width: 640px) {
		.go { width: 100%; }
	}
</style>
