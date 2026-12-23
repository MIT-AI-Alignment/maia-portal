<script lang="ts">
	// One question of a closed round: what you said, never what anyone else did. Once it has its answer, that and your points.
	import ScoreCurve from './ScoreCurve.svelte';
	import { db, me } from '../store';
	import { answerOf, placeOf, points, settled, show } from '../rounds';
	import { signed } from '../scoring';
	import type { Question } from '../model';

	export let question: Question;

	$: ask = question.ask;
	$: known = settled(question);
	$: mine = $db.forecasts.find(f => f.questionId === question.id && f.personId === $me?.id && !f.sealed);
	$: said = !mine ? '' : ask ? `${show(ask, mine.p)} (80% CI ${show(ask, mine.low ?? mine.p)} to ${show(ask, mine.high ?? mine.p)})` : show(undefined, mine.p);
</script>

{#if mine && ask}
	<ScoreCurve {ask} at={[mine.low ?? mine.p, mine.p, mine.high ?? mine.p].map(value => placeOf(ask, value))} answer={known ? placeOf(ask, question.answer ?? 0) : undefined} />
	<div class="ends p-small p-muted"><span>{show(ask, ask.min, false)}</span><span>{ask.over ?? show(ask, ask.max, false)}</span></div>
{/if}
<dl class="p-small">
	{#if known}<div class="is"><dt>Answer</dt><dd class="p-num">{answerOf(question)}</dd></div>{/if}
	{#if mine}<div><dt>You</dt><dd class="p-num">{said}</dd></div>{:else}<div><dt>You did not answer this one.</dt></div>{/if}
	{#if mine && known}<div><dt>Points</dt><dd class="p-num">{signed(points(question, mine))}</dd></div>{/if}
</dl>

<style>
	.ends { display: flex; justify-content: space-between; margin: 4px 0 0 30px; padding-top: 4px; border-top: 1px solid var(--maia-border); }
	dl { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 10px 0 0; }
	dl div { display: flex; gap: 6px; }
	dt { color: var(--maia-muted); }
	dd { margin: 0; font-weight: 600; }
	.is dd { color: var(--p-ok); }
</style>
