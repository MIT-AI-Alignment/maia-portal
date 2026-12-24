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
			<p>If {@html F.q} is the probability you gave to the outcome that happened, your score is</p>
			{@html F.chance}
			<p>This is a rescaled Brier score. A forecast of 50% scores 0, full confidence in the right outcome scores {@html F.most}, and full confidence in the wrong one scores {@html F.worst}.</p>
		</section>
	{/if}
	{#if only !== 'chance'}
		<section>
			<h3>Numbers</h3>
			<p>Your median {@html F.m} and 80% confidence interval {@html F.interval} define a probability density {@html F.f} on the question’s scale, which is mapped to run from 0 to 1:</p>
			{@html F.curve}
			<p>The density is two halves of normal curves, joined at {@html F.m}, where it peaks. The width of each half is proportional to its side of the interval, so if {@html F.b} is further from {@html F.m} than {@html F.a} is, the density falls more slowly on the right. The constant {@html F.k} is set so that 80% of the area lies between {@html F.a} and {@html F.b}. The total area is 1, so a narrower interval gives a higher peak.</p>
			<p>If the outcome is {@html F.x}, your score is</p>
			{@html F.number}
			<p>The graph on each question plots {@html F.S} against {@html F.x}. The logarithm of a normal curve is a parabola, so your score falls with the square of the distance from {@html F.m}. It levels off at the minimum, {@html F.least}, because 1% of the density is spread evenly over the scale. The maximum is {@html F.most}.</p>
			<p>The dashed line is a score of 0, where {@html F.level}. The default interval covers 80% of the scale, so {@html F.level} everywhere and every outcome scores 0.</p>
		</section>
	{/if}
	<p>{only ? 'This rule is' : 'Both rules are'} proper: your expected score is highest when you report what you believe.</p>
</div>

<style>
	.rules { display: grid; gap: 18px; max-width: 60ch; }
	section { min-width: 0; }
	p { margin: 0; }
	h3 + p { margin-top: 6px; }
	section p + p { margin-top: 10px; }
	.rules h3 { margin: 0; font-family: inherit; font-size: 14px; font-weight: 600; text-transform: none; letter-spacing: 0; }
	.rules :global(.katex-display) { margin: 12px 0; }
	.rules :global(.katex) { font-size: 1.1em; white-space: nowrap; }
	.rules :global(.katex-display > .katex) { font-size: 1.3em; }
</style>
