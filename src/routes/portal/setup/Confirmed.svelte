<script lang="ts">
	// The end of setting up for a member. The MAIA mark is one unbroken line, so it is drawn as one, across the page.
	import { onMount } from 'svelte';
	export let first: string;
	export let firstTerm: string | undefined = undefined;
	export let onward: () => void;

	let heading: HTMLElement;
	onMount(() => heading.focus({ preventScroll: true }));
	// The points of static/images/brand/maia-mark.svg, in its own order.
	const LINE = '245.0271,52.5792 180,227.4208 114.9729,52.5792 112.1855,227.4208 245.0271,52.5792 44.3774,227.4208 114.9729,52.5792 315.6226,227.4208 245.0271,52.5792 247.8145,227.4208 114.9729,52.5792';
</script>

<div class="confirmed">
	<svg viewBox="38 50 284 180" aria-hidden="true">
		<defs>
			<linearGradient id="confirmed-ink" gradientUnits="userSpaceOnUse" x1="0" y1="52" x2="0" y2="228">
				<stop class="top" offset="0" /><stop class="foot" offset="0.88" />
			</linearGradient>
			<clipPath id="confirmed-ends"><rect x="0" y="52.58" width="360" height="174.84" /></clipPath>
		</defs>
		<polyline points={LINE} pathLength="1" clip-path="url(#confirmed-ends)" />
	</svg>
	<div class="words">
		<h1 bind:this={heading} tabindex="-1">Welcome to MAIA, {first}</h1>
		<p>You’re confirmed as a member{firstTerm ? `, starting ${firstTerm}` : ''}.</p>
		<button type="button" class="p-btn primary" on:click={onward}>Go to the portal</button>
	</div>
</div>

<style>
	.confirmed { width: min(1080px, 100%); display: grid; justify-items: center; text-align: center; }
	svg { display: block; width: min(100%, 100vh, 860px); height: auto; overflow: visible; }
	polyline { fill: none; stroke: url(#confirmed-ink); stroke-width: 3.4; stroke-linejoin: miter; stroke-miterlimit: 8; stroke-linecap: square; stroke-dasharray: 1; animation: draw 2200ms cubic-bezier(0.6, 0, 0.25, 1) both; }
	.top { stop-color: color-mix(in srgb, var(--maia-accent) 72%, var(--maia-ink)); }
	.foot { stop-color: var(--maia-accent); stop-opacity: 0; }
	/* The feet of the mark fade out behind the words. */
	.words { position: relative; margin-top: clamp(-96px, -7vw, -20px); display: grid; justify-items: center; animation: rise 600ms 1500ms ease both; }
	.confirmed h1 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-weight: 600; font-size: clamp(38px, 7.2vw, 84px); line-height: 1; letter-spacing: -0.02em; text-wrap: balance; overflow-wrap: anywhere; }
	.confirmed h1:focus { outline: none; }
	.words p { margin: 20px 0 0; font-size: clamp(17px, 2vw, 22px); line-height: 1.35; text-wrap: balance; }
	.words .p-btn { height: 48px; padding: 0 28px; margin-top: 36px; font-size: 16px; }
	@keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
	@keyframes rise { from { opacity: 0; } }
	@media (prefers-reduced-motion: reduce) { polyline, .words { animation: none; } }
</style>
