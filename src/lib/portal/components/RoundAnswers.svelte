<script lang="ts">
	// One question of a closed round. Until it has its answer: what you said. After that, everyone's photo at their best
	// guess, your own 80% interval under it, and the answer.
	import Avatar from './Avatar.svelte';
	import DensityCurve from './DensityCurve.svelte';
	import { db, me, peopleById } from '../store';
	import { profile } from '../profile';
	import { median } from '../brier';
	import { answerOf, placeOf, points, settled, show } from '../rounds';
	import { signed } from '../scoring';
	import type { Question } from '../model';

	export let question: Question;
	/** The people on the board, whose answers are shown. */
	export let people: string[];

	let width = 600;
	$: ask = question.ask;
	$: known = settled(question);
	$: answer = known ? (ask ? placeOf(ask, question.answer!) : question.outcome ? 1 : 0) : 0;
	$: given = $db.forecasts.filter(f => f.questionId === question.id && (known ? people.includes(f.personId) && !f.sealed : f.personId === $me?.id));
	$: mine = given.find(f => f.personId === $me?.id);
	$: middle = median(given.map(f => f.p));
	const SIZE = 24;
	/** Photos stand on the track where the guess is and stack up where they would overlap. */
	$: faces = stack(given.map(f => ({ id: f.personId, f, x: placeOf(ask, f.p) * (width - SIZE) })).sort((a, b) => a.x - b.x));
	function stack(list: { id: string; f: (typeof given)[number]; x: number }[]) {
		const ends: number[] = [];
		return list.map(item => {
			let level = ends.findIndex(end => end <= item.x);
			if (level < 0) level = ends.length;
			ends[level] = item.x + SIZE - 4;
			return { ...item, level };
		});
	}
	$: high = Math.max(1, ...faces.map(face => face.level + 1));
	const said = (f: (typeof given)[number]) => (ask ? `${show(ask, f.p)} (80% CI ${show(ask, f.low ?? f.p)} to ${show(ask, f.high ?? f.p)})` : show(undefined, f.p));
	function open(event: MouseEvent, id: string) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		profile.set({ id, x: box.left, y: box.bottom });
	}
</script>

{#if known}
<div class="said" bind:clientWidth={width} style="--h: {high * 21 + 8}px">
	<div class="faces">
		{#each faces as face (face.id)}
			{@const name = $peopleById.get(face.id)?.name ?? 'Someone'}
			<button type="button" class:me={face.id === $me?.id} style="left: {face.x}px; bottom: {face.level * 21}px" title="{name}: {said(face.f)}{known ? `, ${signed(points(question, face.f))} points` : ''}" aria-label="{name}: {said(face.f)}" on:click|stopPropagation={event => open(event, face.id)}>
				<Avatar small id={face.id} {name} />
			</button>
		{/each}
		{#if known}<span class="mark" style="left: {answer * (width - SIZE) + SIZE / 2}px"></span>{/if}
	</div>
	<div class="line">
		{#if mine && ask}<span class="mine" style="left: {placeOf(ask, mine.low ?? mine.p) * (width - SIZE) + SIZE / 2}px; width: {Math.max(4, (placeOf(ask, mine.high ?? mine.p) - placeOf(ask, mine.low ?? mine.p)) * (width - SIZE))}px" title="Your 80% confidence interval"></span>{/if}
	</div>
	<div class="ends p-small p-muted">
		{#if ask}<span>{show(ask, ask.min, false)}</span><span>{ask.over ?? show(ask, ask.max, false)}</span>{:else}<span>No</span><span>Yes</span>{/if}
	</div>
</div>
{:else if mine && ask}
	<DensityCurve {ask} at={[mine.low ?? mine.p, mine.p, mine.high ?? mine.p].map(value => placeOf(ask, value))} />
	<div class="ends base p-small p-muted"><span>{show(ask, ask.min, false)}</span><span>{ask.over ?? show(ask, ask.max, false)}</span></div>
{/if}
<dl class="p-small">
	{#if known}<div class="is"><dt>Answer</dt><dd class="p-num">{answerOf(question)}</dd></div>{/if}
	{#if known && middle !== undefined}<div><dt>Median</dt><dd class="p-num">{show(ask, middle)}</dd></div>{/if}
	{#if mine}<div><dt>You</dt><dd class="p-num">{said(mine)}</dd></div>{:else}<div><dt>You did not answer this one.</dt></div>{/if}
	{#if mine && known}<div><dt>Points</dt><dd class="p-num">{signed(points(question, mine))}</dd></div>{/if}
</dl>

<style>
	.said { margin-top: 16px; }
	.faces { position: relative; height: var(--h); }
	.faces button { position: absolute; z-index: 1; padding: 0; border: 0; background: none; border-radius: 50%; line-height: 0; cursor: pointer; box-shadow: 0 0 0 2px var(--maia-card); }
	.faces button:hover, .faces button:focus-visible { z-index: 3; box-shadow: 0 0 0 2px var(--maia-ink); outline: none; }
	.faces button.me { z-index: 2; box-shadow: 0 0 0 2px var(--maia-accent); }
	.mark { position: absolute; top: 0; bottom: -8px; width: 2px; margin-left: -1px; background: var(--p-ok); pointer-events: none; }
	.line { position: relative; height: 6px; margin-top: 4px; border-radius: 3px; background: var(--maia-border); }
	.mine { position: absolute; top: 0; height: 6px; border-radius: 3px; background: var(--maia-accent); }
	.ends { display: flex; justify-content: space-between; margin-top: 4px; }
	.base { margin-top: 0; padding-top: 4px; border-top: 1px solid var(--maia-border); }
	dl { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 10px 0 0; }
	dl div { display: flex; gap: 6px; }
	dt { color: var(--maia-muted); }
	dd { margin: 0; font-weight: 600; }
	.is dd { color: var(--p-ok); }
</style>
