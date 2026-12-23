<script lang="ts">
	// Walks someone through the page they are on: one part of the screen lit at a time,
	// with a line about what it is for. Started from the Guide button in the sidebar, and
	// once on its own the first time someone opens home, and a forecast set (`guided` in welcome.ts). That first time it runs to
	// the end: there is no Close until it has been done once.
	import { onDestroy, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { spring } from 'svelte/motion';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/stores';
	import { dismissNotice, me } from '../store';
	import { example, toursFor, type Step } from '../tours';
	import { guideKey, guided } from '../welcome';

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

	$: tours = toursFor($page.url.pathname, $page.url.searchParams);
	export let available = false;
	$: available = tours.length > 0;

	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const part = (step: Step): HTMLElement | null => {
		if (!step.at.startsWith('card:')) return document.querySelector(step.at);
		const heading = [...document.querySelectorAll<HTMLElement>('.p-main h2')].find(h => h.textContent?.trim().startsWith(step.at.slice(5)));
		return heading?.closest<HTMLElement>('.p-card') ?? null;
	};
	const seen = (element: HTMLElement) => element.getClientRects().length > 0;

	// Only the parts that are on the screen for this person, from the first guide that has any.
	const shown = () => tours.map(tour => tour.steps.filter(step => { const element = part(step); return !!element && seen(element); })).find(list => list.length) ?? [];
	/** Whether the page on show has anything to walk through. */
	export const ready = () => shown().length > 0;
	// The guide being done for the first time, noted once it is finished.
	let first = '';
	export function start(guide = '') {
		steps = shown();
		first = guide;
		if (steps.length) show(0);
		else finish();
	}
	function finish() {
		if (first) dismissNotice(guideKey(first));
		stop();
	}
	async function show(index: number) {
		at = index;
		example.set(steps[index].answer);
		const element = part(steps[index]);
		if (!element) return finish();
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
		example.set(undefined);
		box = null;
		placed = false;
		first = '';
	}
	const key = (event: KeyboardEvent) => {
		if (at < 0) return;
		if (event.key === 'Escape' && !first) stop();
		if (event.key === 'ArrowRight' || event.key === 'Enter') at < steps.length - 1 ? show(at + 1) : finish();
		if (event.key === 'ArrowLeft' && at > 0) show(at - 1);
	};

	const opens = (url: URL) => (url.pathname === '/portal/' ? 'home' : url.pathname === '/portal/forum/' && url.searchParams.has('set') ? 'forecasts' : '');

	// Leaving for the setup page takes the guide off the screen: one about to start must not start there.
	let soon: ReturnType<typeof setTimeout>;
	onDestroy(() => { clearTimeout(soon); example.set(undefined); });
	afterNavigate(() => {
		clearTimeout(soon);
		if (at >= 0) stop();
		// The first visit to home, and to a forecast set still open to answers, starts the guide by itself.
		const guide = opens($page.url);
		if (!guide || !$me || guided($me, guide)) return;
		// Looking through someone's account it stays shut, but for the forecasts of an example account, which can be tried out.
		if ($page.data.portal?.viewingAs && (guide === 'home' || $page.data.portal.readOnly)) return;
		soon = setTimeout(() => { if (at < 0 && opens($page.url) === guide && (guide === 'home' || document.querySelector('.p-main .answer'))) start(guide); }, 700);
	});
</script>

<svelte:window on:keydown={key} on:resize={place} on:scroll|capture={place} />

{#if at >= 0 && box}
	<div class="veil" on:click={() => first || stop()} aria-hidden="true"></div>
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
			<span class="p-small p-muted p-num">{at + 1} of {steps.length}</span>
			<span class="go">
				{#if !first}<button type="button" class="p-btn small quiet" title="Close the guide. Press Guide in the sidebar to see it again." on:click={stop}>Close</button>{/if}
				{#if at > 0}<button type="button" class="p-btn small" title="Go back one step" on:click={() => show(at - 1)}>Back</button>{/if}
				<button type="button" class="p-btn small primary" title={at < steps.length - 1 ? 'Go to the next step' : 'Finish the guide'} on:click={() => (at < steps.length - 1 ? show(at + 1) : finish())}>{at < steps.length - 1 ? 'Next' : 'Done'}</button>
			</span>
		</div>
	</div>
{/if}

<style>
	.veil { position: fixed; inset: 0; z-index: 80; }
	/* The part being described gets a thin outline, and everything outside it is dimmed by its shadow. */
	.light {
		position: fixed; left: 0; top: 0; z-index: 81; pointer-events: none; border-radius: var(--p-radius); will-change: transform, width, height;
		box-shadow: 0 0 0 1.5px var(--maia-accent), 0 0 0 9999px rgba(10, 8, 16, 0.5);
	}
	/* A plain card, like every other card in the portal. */
	.card {
		position: fixed; left: 0; top: 0; z-index: 82; padding: 14px 16px 12px; border-radius: var(--p-radius); will-change: transform;
		border: 1px solid var(--maia-border); background: var(--maia-card);
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
	}
	.stack { display: grid; }
	.stack > :global(*) { grid-area: 1 / 1; }
	.card strong { font-size: 15px; }
	.card p { margin: 4px 0 14px; font-size: 14px; line-height: 1.5; }
	.foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.go { display: inline-flex; gap: 6px; }
</style>
