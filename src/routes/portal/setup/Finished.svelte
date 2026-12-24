<script lang="ts">
	// The end of setting up. The page before it has already welcomed them (back).
	import { onMount } from 'svelte';
	import type { Ending } from '$lib/portal/setup';
	export let ending: Ending;
	export let first: string;
	export let onward: () => void;

	let heading: HTMLElement;
	onMount(() => heading.focus({ preventScroll: true }));
</script>

<div class="finished">
	<span class="mark" aria-hidden="true"></span>
	<h1 bind:this={heading} tabindex="-1">{ending.kind === 'new' ? 'You’re now confirmed as a MAIA member.' : `You’re all set, ${first}.`}</h1>
	{#if ending.soon}<p>Be on the lookout for announcements in January.</p>{/if}
	<button type="button" class="p-btn primary" on:click={onward}>Go to the portal</button>
</div>

<style>
	.finished { width: min(960px, 100%); display: grid; justify-items: center; text-align: center; animation: appear 400ms ease both; }
	.mark { width: 104px; aspect-ratio: 284 / 188; background: var(--maia-accent); -webkit-mask: url(/images/brand/maia-mark.svg) center / contain no-repeat; mask: url(/images/brand/maia-mark.svg) center / contain no-repeat; }
	.finished h1 { margin: 32px 0 0; font-family: 'Chakra Petch', sans-serif; font-weight: 600; font-size: clamp(32px, 5vw, 48px); line-height: 1.1; text-wrap: balance; }
	.finished h1:focus { outline: none; }
	.finished p { margin: 16px 0 0; font-size: clamp(17px, 2vw, 20px); line-height: 1.4; text-wrap: balance; }
	.finished .p-btn { height: 48px; padding: 0 28px; margin-top: 36px; font-size: 16px; }
	@keyframes appear { from { opacity: 0; } }
	@media (prefers-reduced-motion: reduce) { .finished { animation: none; } }
</style>
