<script lang="ts">
	// Give a yes-or-no question a probability: the slider, and the button that saves it. Used on the forum's Forecasts tab and in Home's feed.
	import { db, me, placeForecast } from '../store';
	import { keepDraft, keptDraft } from '../drafts';
	import type { Question } from '../model';

	export let question: Question;

	const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
	/** A slider position not saved yet. */
	let draft = keptDraft<number | undefined>(`forecast:${question.id}`, undefined);
	$: keepDraft(`forecast:${question.id}`, draft);
	$: closed = Date.parse(question.closes) < Date.now();
	$: all = $db.forecasts.filter(f => f.questionId === question.id);
	$: mine = all.find(f => f.personId === $me?.id)?.p;
	$: current = Math.round((draft ?? mine ?? 0.5) * 100);
	function save() {
		placeForecast(question.id, draft ?? mine ?? 0.5);
		draft = undefined;
	}
</script>

<div class="control" class:unset={mine === undefined && draft === undefined}>
	<output class="p-num" for="range-{question.id}">{current}<span>%</span></output>
	<div class="track">
		<input
			id="range-{question.id}" type="range" min="1" max="99" value={current} disabled={closed}
			style="--fill: {current}%" aria-label="Your probability for: {question.title}"
			on:input={event => (draft = Number(event.currentTarget.value) / 100)}
		/>
		<div class="ends p-small p-muted"><span>No</span><span>Yes</span></div>
	</div>
	{#if !closed}
		<button title="Save your probability for this question. You can change it until it closes." type="button" class="p-btn primary" disabled={draft === undefined && mine !== undefined} on:click={save}>
			{mine !== undefined ? 'Update' : 'Forecast'}
		</button>
	{/if}
</div>
<p class="crowd p-small p-muted">{count(all.length, 'forecast')}{#if mine !== undefined && draft !== undefined}, unsaved change{/if}</p>

<style>
	.control { display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; gap: 16px; align-items: center; margin-top: 14px; }
	output { font-size: 28px; font-weight: 500; letter-spacing: -0.03em; line-height: 1; }
	output span { font-size: 15px; color: var(--maia-muted); margin-left: 1px; }
	.unset output { color: var(--maia-muted); }
	.track { position: relative; padding-top: 6px; }
	input[type='range'] {
		appearance: none; -webkit-appearance: none; display: block; width: 100%; height: 6px; border-radius: 3px; cursor: pointer;
		background: linear-gradient(to right, var(--maia-accent) var(--fill), var(--maia-border) var(--fill));
	}
	.unset input[type='range'] { background: var(--maia-border); }
	input[type='range']::-webkit-slider-thumb {
		-webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: var(--maia-card); border: 2px solid var(--maia-accent);
	}
	input[type='range']::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; background: var(--maia-card); border: 2px solid var(--maia-accent); }
	input[type='range']:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 4px; }
	input[type='range']:disabled { cursor: default; opacity: 0.6; }
	.ends { display: flex; justify-content: space-between; margin-top: 6px; }
	.crowd { margin: 10px 0 0; }
	@media (max-width: 520px) {
		.control { grid-template-columns: 64px minmax(0, 1fr); }
		.control .p-btn { grid-column: 1 / -1; }
	}
</style>
