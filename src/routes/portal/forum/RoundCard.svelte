<script lang="ts">
	// One set of forecasts on the Forecasts tab: how far you are with it and who has started. The whole card opens it.
	import Faces from '$lib/portal/components/Faces.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { shortDay } from '$lib/portal/format';
	import { closing, forecasters, inRound, roundBoard, settled, type Round } from '$lib/portal/rounds';
	import { signed } from '$lib/portal/scoring';
	import { db, me } from '$lib/portal/store';

	export let round: Round;
	const FACES = 10;
	$: asked = inRound($db.questions, round.id);
	$: mine = new Set($db.forecasts.filter(f => f.personId === $me?.id).map(f => f.questionId));
	$: done = asked.filter(q => mine.has(q.id)).length;
	$: started = forecasters(round.id, $db.questions, $db.forecasts);
	$: closed = Date.parse(round.closes) < Date.now();
	$: scored = asked.some(settled);
	$: due = asked.filter(q => !settled(q) && q.settles).map(q => q.settles!).sort()[0];
	$: board = scored ? roundBoard(round.id, $db.questions, $db.forecasts) : [];
	$: place = board.find(row => row.personId === $me?.id);
	$: when = !closed ? `closes ${closing(round)}` : due ? `scored on ${shortDay(due)}` : 'scored';
</script>

<li class="p-card">
	<div class="top"><h2><a href="/portal/forum/?tab=forecasts&set={round.id}" title="Open the questions">{round.name}</a></h2><span class="over"><Heart on="round:{round.id}" /></span></div>
	{#if round.by}<p class="p-small p-muted by">Curated by <span class="over"><Who id={round.by.id} fallback={round.by.name} /></span></p>{/if}
	<p class="p-small p-muted">{asked.length} questions, {when}</p>
	<div class="steps" aria-hidden="true">{#each asked as question (question.id)}<i class:on={mine.has(question.id)}></i>{/each}</div>
	<p class="p-small">{#if place}You are {place.rank} of {board.length}, with {signed(place.points)} points{:else}{done} of {asked.length} answered{/if}</p>
	<div class="who">
		<Faces small peek ids={started.slice(0, FACES)} />
		<span class="p-small p-muted">{started.length} {started.length === 1 ? 'forecaster' : 'forecasters'}</span>
	</div>
</li>

<style>
	li { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 18px 20px; }
	li:hover { border-color: var(--maia-accent); }
	h2 { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.25; text-transform: none; letter-spacing: -0.01em; }
	h2 a { color: inherit; text-decoration: none; }
	h2 a::after { content: ''; position: absolute; inset: 0; }
	h2 a:focus-visible { outline: none; }
	li:has(h2 a:focus-visible) { outline: 2px solid var(--maia-accent); outline-offset: 2px; }
	p { margin: 0; }
	.top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
	/* Above the link that covers the card. */
	.over { position: relative; z-index: 1; }
	.top + p { margin-top: -6px; }
	.by + p { margin-top: -8px; }
	.steps { display: flex; gap: 4px; }
	.steps i { flex: 1; height: 8px; background: var(--maia-border); }
	.steps i.on { background: var(--maia-accent); }
	.who { display: flex; align-items: center; gap: 10px; min-height: 24px; }
</style>
