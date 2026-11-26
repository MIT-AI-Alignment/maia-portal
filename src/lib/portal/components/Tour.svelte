<script lang="ts">
	// Walks someone through the page they are on: one part of the screen lit at a time,
	// with a line about what it is for. Started from the Guide button in the sidebar, and
	// once on its own the first time someone opens the dashboard.
	import { tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { spring } from 'svelte/motion';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/stores';
	import { tourFor, type Step } from '../tours';

	const SEEN = 'maia-portal:guided';
	const PAD = 6;
	const WIDTH = 320;

	let steps: Step[] = [];
	let at = -1;
	let box: DOMRect | null = null;
	let card: HTMLElement;
	// The lit frame and the card are each carried by a soft spring, so they drift to the
	// next part of the page and settle, and follow it if the page is still scrolling.
	const SOFT = { stiffness: 0.045, damping: 0.42 };
	const frame = spring({ x: 0, y: 0, w: 0, h: 0 }, SOFT);
	const note = spring({ x: 0, y: 0 }, { stiffness: 0.05, damping: 0.46 });
	let placed = false;

	$: tour = tourFor($page.url.pathname, $page.url.searchParams);
	export let available = false;
	$: available = !!tour;

	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const part = (step: Step): HTMLElement | null => {
		if (!step.at.startsWith('card:')) return document.querySelector(step.at);
		const heading = [...document.querySelectorAll<HTMLElement>('.p-main h2')].find(h => h.textContent?.trim().startsWith(step.at.slice(5)));
		return heading?.closest<HTMLElement>('.p-card') ?? null;
	};
	const seen = (element: HTMLElement) => element.getClientRects().length > 0;

	export function start() {
		// Only the parts that are on the screen for this person.
		steps = (tour?.steps ?? []).filter(step => { const element = part(step); return !!element && seen(element); });
		if (steps.length) show(0);
	}
	async function show(index: number) {
		at = index;
		const element = part(steps[index]);
		if (!element) return stop();
		// Only scroll when the part is not already in view, and glide there; the light follows.
		const now = element.getBoundingClientRect();
		if (now.top < 60 || now.bottom > innerHeight - 60) element.scrollIntoView({ block: now.height > innerHeight * 0.7 ? 'start' : 'center', behavior: calm ? 'instant' : 'smooth' });
		await tick();
		place();
	}
	function place() {
		if (at < 0) return;
		const element = part(steps[at]);
		if (!element) return;
		box = element.getBoundingClientRect();
		const height = card?.offsetHeight ?? 150;
		// Under the part when there is room, above it otherwise, and always on the screen.
		const below = box.bottom + PAD + 10;
		const top = below + height < innerHeight ? below : Math.max(8, box.top - PAD - 10 - height);
		const to = { x: box.left - PAD, y: box.top - PAD, w: box.width + PAD * 2, h: box.height + PAD * 2 };
		const beside = { x: Math.max(8, Math.min(box.left, innerWidth - WIDTH - 8)), y: Math.max(8, Math.min(top, innerHeight - height - 8)) };
		// The first step appears in place; every later one travels there.
		const hard = !placed || calm;
		frame.set(to, { hard });
		note.set(beside, { hard });
		placed = true;
	}
	function stop() {
		at = -1;
		box = null;
		placed = false;
		try { localStorage.setItem(SEEN, '1'); } catch { /* not remembered */ }
	}
	const key = (event: KeyboardEvent) => {
		if (at < 0) return;
		if (event.key === 'Escape') stop();
		if (event.key === 'ArrowRight' || event.key === 'Enter') at < steps.length - 1 ? show(at + 1) : stop();
		if (event.key === 'ArrowLeft' && at > 0) show(at - 1);
	};

	afterNavigate(() => {
		if (at >= 0) stop();
		// The first visit to the dashboard starts the guide by itself.
		let first = false;
		try { first = !localStorage.getItem(SEEN); } catch { /* storage unavailable: no automatic guide */ }
		if (first && $page.url.pathname === '/portal/') setTimeout(start, 700);
	});
</script>

<svelte:window on:keydown={key} on:resize={place} on:scroll|capture={place} />

{#if at >= 0 && box}
	<div class="veil" on:click={stop} aria-hidden="true"></div>
	<div class="light" transition:fade={{ duration: 320 }} style:transform="translate3d({$frame.x}px, {$frame.y}px, 0)" style:width="{Math.max(0, $frame.w)}px" style:height="{Math.max(0, $frame.h)}px"></div>
	<div class="card" role="dialog" aria-label="Guide" bind:this={card} transition:fade={{ duration: 320 }} style:transform="translate3d({$note.x}px, {$note.y}px, 0)" style:width="{WIDTH}px">
		<!-- The old words fade out under the new ones, in the same place, so the card never jumps. -->
		<div class="stack">
			{#key at}
				<div class="words" in:fade={{ duration: calm ? 0 : 380, delay: calm ? 0 : 140 }} out:fade={{ duration: calm ? 0 : 180 }}>
					<strong>{steps[at].title}</strong>
					<p>{steps[at].text}</p>
				</div>
			{/key}
		</div>
		<div class="foot">
			<span class="dots" aria-label="Step {at + 1} of {steps.length}">{#each steps as _, index}<i class:on={index === at} class:done={index < at}></i>{/each}</span>
			<span class="go">
				<button type="button" class="p-btn small quiet" title="Close the guide. Press Guide in the sidebar to see it again." on:click={stop}>Close</button>
				{#if at > 0}<button type="button" class="p-btn small" title="Go back one step" on:click={() => show(at - 1)}>Back</button>{/if}
				<button type="button" class="p-btn small primary" title={at < steps.length - 1 ? 'Go to the next step' : 'Finish the guide'} on:click={() => (at < steps.length - 1 ? show(at + 1) : stop())}>{at < steps.length - 1 ? 'Next' : 'Done'}</button>
			</span>
		</div>
	</div>
{/if}

<style>
	.veil { position: fixed; inset: 0; z-index: 80; }
	/* The lit part glides from one place to the next; everything outside it is dimmed by its own shadow. */
	.light {
		position: fixed; left: 0; top: 0; z-index: 81; pointer-events: none; border-radius: 12px; will-change: transform, width, height;
		box-shadow:
			0 0 0 1.5px color-mix(in srgb, var(--maia-accent) 80%, transparent),
			0 0 28px 2px color-mix(in srgb, var(--maia-accent) 40%, transparent),
			inset 0 0 22px color-mix(in srgb, var(--maia-accent) 10%, transparent),
			0 0 0 9999px rgba(10, 8, 16, 0.58);
	}
	/* Tinted glass: the page shows through, blurred, under a wash of the accent colour. */
	.card {
		position: fixed; left: 0; top: 0; z-index: 82; padding: 16px 18px 14px; border-radius: 14px; will-change: transform;
		border: 1px solid color-mix(in srgb, #fff 26%, transparent);
		background:
			linear-gradient(150deg, color-mix(in srgb, var(--maia-accent) 34%, transparent), color-mix(in srgb, var(--maia-accent) 10%, transparent) 55%, transparent),
			color-mix(in srgb, var(--maia-card) 58%, transparent);
		backdrop-filter: blur(22px) saturate(1.9); -webkit-backdrop-filter: blur(22px) saturate(1.9);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 34%, transparent), inset 0 -1px 0 color-mix(in srgb, #000 10%, transparent), 0 10px 34px rgba(0, 0, 0, 0.3);
	}
	.stack { display: grid; }
	.stack > :global(*) { grid-area: 1 / 1; }
	.card strong { font-size: 15px; }
	.card p { margin: 4px 0 14px; font-size: 14px; line-height: 1.5; }
	.foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.go { display: inline-flex; gap: 6px; }
	.dots { display: inline-flex; gap: 5px; }
	.dots i { width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--maia-ink) 22%, transparent); transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1), background-color 320ms ease; }
	.dots i.done { background: color-mix(in srgb, var(--maia-accent) 55%, transparent); }
	.dots i.on { width: 18px; border-radius: 3px; background: var(--maia-accent); }
	@media (prefers-reduced-motion: reduce) { .dots i { transition: none; } }
</style>
