<script lang="ts">
	// The end of setting up for a member.
	import { onMount } from 'svelte';
	/** Whether January's announcements are still to come. */
	export let soon: boolean;
	export let onward: () => void;

	let heading: HTMLElement;
	onMount(() => heading.focus({ preventScroll: true }));
</script>

<div class="confirmed">
	<span class="mark" aria-hidden="true"></span>
	<h1 bind:this={heading} tabindex="-1">You’re confirmed as a MAIA member.</h1>
	{#if soon}<p>Be on the lookout for announcements in January.</p>{/if}
	<button type="button" class="p-btn primary" on:click={onward}>Go to the portal</button>
</div>

<style>
	.confirmed { width: min(960px, 100%); display: grid; justify-items: center; text-align: center; animation: appear 400ms ease both; }
	.mark { width: 104px; aspect-ratio: 284 / 188; background: var(--maia-accent); -webkit-mask: url(/images/brand/maia-mark.svg) center / contain no-repeat; mask: url(/images/brand/maia-mark.svg) center / contain no-repeat; }
	.confirmed h1 { margin: 32px 0 0; font-family: 'Chakra Petch', sans-serif; font-weight: 600; font-size: clamp(32px, 5vw, 48px); line-height: 1.1; text-wrap: balance; }
	.confirmed h1:focus { outline: none; }
	.confirmed p { margin: 16px 0 0; font-size: clamp(17px, 2vw, 20px); line-height: 1.4; text-wrap: balance; }
	.confirmed .p-btn { height: 48px; padding: 0 28px; margin-top: 36px; font-size: 16px; }
	@keyframes appear { from { opacity: 0; } }
	@media (prefers-reduced-motion: reduce) { .confirmed { animation: none; } }
</style>
