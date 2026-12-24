<script lang="ts">
	// The forecasting round as a setup step: its questions one at a time, each saved as it is answered.
	import { createEventDispatcher } from 'svelte';
	import RangeForecast from '$lib/portal/components/RangeForecast.svelte';
	import RoundQuestion from '$lib/portal/components/RoundQuestion.svelte';
	import { inRound, type Round } from '$lib/portal/rounds';
	import { db, me } from '$lib/portal/store';
	import Scoring from '../forum/Scoring.svelte';

	export let round: Round;
	const dispatch = createEventDispatcher<{ close: void; later: void }>();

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
			<button type="button" class="p-link p-small how" title="Show or hide how this question is scored" aria-expanded={how} on:click={() => (how = !how)}>{how ? 'Hide scoring details' : 'Scoring details'}</button>
			{#if how}<Scoring only={question.ask ? 'number' : 'chance'} />{/if}
		</div>
	{/key}
	<div class="turn">
		<button type="button" class="p-btn small" disabled={index === 0} on:click={() => show(index - 1)}>Back</button>
		<span class="p-small p-muted" aria-live="polite">{index + 1} of {asked.length}{answered.has(question.id) ? '' : ', not answered'}</span>
		<span class="on">
			{#if !(all && last)}<button type="button" class="p-btn small" class:primary={!all} disabled={!answered.has(question.id)} title={answered.has(question.id) ? undefined : 'Answer this question first'} on:click={next}>Next</button>{/if}
			{#if all}<button type="button" class="p-btn small primary" on:click={() => dispatch('close')}>Done</button>{/if}
		</span>
	</div>
	{#if !all}<button type="button" class="p-btn small later" title="Your answers so far are saved" on:click={() => dispatch('later')}>I’ll finish later</button>{/if}
</div>

<style>
	.forecasts { flex: 1 0 100%; min-width: 0; display: grid; gap: 16px; scroll-margin-top: 16px; }
	.marks { display: flex; gap: 4px; }
	.marks button { flex: 1; height: 24px; padding: 0; border: 0; cursor: pointer; background: linear-gradient(var(--maia-border), var(--maia-border)) center / 100% 8px no-repeat; }
	.marks button.on { background-image: linear-gradient(var(--maia-accent), var(--maia-accent)); }
	/* The one that is open is told apart by colour alone: every bar keeps one height. */
	.marks button.now { background-image: linear-gradient(var(--maia-ink), var(--maia-ink)); }
	.marks button:hover:not(.now) { opacity: 0.7; }
	.how { margin: 14px 0 8px; }
	.later { justify-self: end; }
	.on { display: inline-flex; gap: 6px; }
	.turn { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
</style>
