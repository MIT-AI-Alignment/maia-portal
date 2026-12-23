<script lang="ts">
	// The forecasting round as a setup step: its questions one at a time, each saved as it is answered.
	import { createEventDispatcher } from 'svelte';
	import RangeForecast from '$lib/portal/components/RangeForecast.svelte';
	import RoundQuestion from '$lib/portal/components/RoundQuestion.svelte';
	import { inRound, type Round } from '$lib/portal/rounds';
	import { db, me } from '$lib/portal/store';
	import Explainer from '../forum/Explainer.svelte';

	export let round: Round;
	const dispatch = createEventDispatcher<{ close: void }>();

	$: asked = inRound($db.questions, round.id);
	$: answered = new Set($db.forecasts.filter(f => f.personId === $me?.id).map(f => f.questionId));
	// Opens on the first question without an answer.
	let index = Math.max(0, inRound($db.questions, round.id).findIndex(q => !$db.forecasts.some(f => f.questionId === q.id && f.personId === $me?.id)));
	$: question = asked[index];
	$: last = index === asked.length - 1;
	$: all = asked.every(q => answered.has(q.id));
	let how = false;
	let top: HTMLElement;
	function show(to: number) {
		index = to;
		// Questions differ in height, so the next one starts where this one did.
		if (top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
	}
	const next = () => (last ? show(asked.findIndex(q => !answered.has(q.id))) : show(index + 1));
</script>

<div class="forecasts" bind:this={top}>
	<div class="marks" role="group" aria-label="Questions">
		{#each asked as one, i (one.id)}<button type="button" class:on={answered.has(one.id)} class:now={i === index} title={one.title} aria-label="Question {i + 1}{answered.has(one.id) ? ', answered' : ''}" aria-current={i === index ? 'step' : undefined} on:click={() => show(i)}></button>{/each}
	</div>
	{#key question.id}
		<div>
			<RoundQuestion {question} />
			<RangeForecast {question} />
			{#if question.ask?.kind === 'number'}
				<button type="button" class="p-link p-small how" title="Show or hide how scoring works" aria-expanded={how} on:click={() => (how = !how)}>{how ? 'Hide how scoring works' : 'How scoring works'}</button>
				{#if how}<Explainer {question} />{/if}
			{/if}
		</div>
	{/key}
	<div class="turn">
		<button type="button" class="p-btn small" disabled={index === 0} on:click={() => show(index - 1)}>Back</button>
		<span class="p-small p-muted" aria-live="polite">{index + 1} of {asked.length}{answered.has(question.id) ? '' : '. Drag the slider to answer.'}</span>
		{#if all && last}
			<button type="button" class="p-btn small primary" on:click={() => dispatch('close')}>Done</button>
		{:else}
			<button type="button" class="p-btn small primary" disabled={!answered.has(question.id)} title={answered.has(question.id) ? undefined : 'Answer this question first'} on:click={next}>Next</button>
		{/if}
	</div>
</div>

<style>
	.forecasts { flex: 1 0 100%; min-width: 0; display: grid; gap: 16px; scroll-margin-top: 16px; }
	.marks { display: flex; gap: 4px; }
	.marks button { flex: 1; height: 24px; padding: 0; border: 0; cursor: pointer; background: linear-gradient(var(--maia-border), var(--maia-border)) center / 100% 8px no-repeat; }
	.marks button.on { background-image: linear-gradient(var(--maia-accent), var(--maia-accent)); }
	.marks button.now:not(.on) { background-image: linear-gradient(var(--maia-muted), var(--maia-muted)); }
	.marks button.now, .marks button:hover { background-size: 100% 16px; }
	.how { margin: 14px 0 8px; }
	.turn { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
</style>
