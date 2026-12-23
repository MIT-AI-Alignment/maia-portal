<script lang="ts">
	// The two scoring rules (scoring.ts), for someone who knows probability.
	import 'katex/dist/katex.min.css';
	import { FORMULAS as F } from '$lib/portal/formulas';

	/** Only the rule for this kind of question. */
	export let only: 'chance' | 'number' | undefined = undefined;
</script>

<!-- The formulas are our own, typeset ahead of time (scripts/formulas.mjs). -->
<!-- eslint-disable svelte/no-at-html-tags -->
<div class="rules p-small">
	{#if only !== 'number'}
		<section>
			<h3>Yes or no</h3>
			{@html F.chance}
			<p>{@html F.q} is the probability you gave to what happened. {@html F.chances}.</p>
		</section>
	{/if}
	{#if only !== 'chance'}
		<section>
			<h3>Numbers</h3>
			{@html F.number}
			<p>{@html F.x} is the answer’s place on the question’s scale, from 0 to 1. {@html F.f} is a bell curve on that scale, peaking at your median {@html F.m}, with 80% of its area in your interval. {@html F.sigma} is larger on the longer side of the interval. {@html F.numbers}.</p>
		</section>
	{/if}
	<p>The default scores 0. Your expected score is highest when you report what you believe.</p>
</div>

<style>
	.rules { display: grid; gap: 16px; max-width: 60ch; }
	section { min-width: 0; }
	p { margin: 0; }
	.rules h3 { margin: 0; font-family: inherit; font-size: 14px; font-weight: 600; text-transform: none; letter-spacing: 0; }
	.rules :global(.katex-display) { margin: 12px 0; }
	.rules :global(.katex) { font-size: 1.1em; white-space: nowrap; }
	.rules :global(.katex-display > .katex) { font-size: 1.3em; }
</style>
