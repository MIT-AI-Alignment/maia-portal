<script lang="ts">
	// Answers one question of a round. Yes or no: one slider. A number or a date: a best guess and an 80% confidence interval
	// around it, on one track, or typed, with the density they stand for drawn above. Letting go saves it.
	import { db, me, placeForecast } from '../store';
	import { placeOf, show, valueAt } from '../rounds';
	import { DEFAULT, scoreChance, signed } from '../scoring';
	import DensityCurve from './DensityCurve.svelte';
	import type { Question } from '../model';

	export let question: Question;

	const STEPS = 1000;
	$: ask = question.ask;
	$: mine = $db.forecasts.find(f => f.questionId === question.id && f.personId === $me?.id);
	/** Low, best guess and high, as places 0 to 1. A yes-or-no question uses the middle one alone. */
	let at: number[] = [...DEFAULT];
	/** The exact values behind them, so a typed 137 stays 137. */
	let values: number[] = [];
	let held = false;
	$: if (!held) load(mine, question);
	function load(saved: typeof mine, q: Question) {
		if (!q.ask) {
			at = [0, saved?.p ?? 0.5, 0];
			return;
		}
		values = saved ? [saved.low ?? saved.p, saved.p, saved.high ?? saved.p] : DEFAULT.map(place => valueAt(q.ask!, place));
		at = saved ? values.map(value => placeOf(q.ask, value)) : [...DEFAULT];
	}

	let problem = '';
	function save() {
		problem = (ask ? placeForecast(question.id, values[1], values[0], values[2]) : placeForecast(question.id, at[1])) ?? '';
		held = false;
	}
	/** Moving one handle past another takes the other along. The first time the best guess is placed, its range goes with it. */
	function move(index: number, value: number, whole = false) {
		held = true;
		if (whole) {
			const middle = placeOf(ask, value);
			at = [Math.max(0, middle - 0.15), middle, Math.min(1, middle + 0.15)];
			values = [valueAt(ask!, at[0]), value, valueAt(ask!, at[2])];
			return;
		}
		values[index] = value;
		values = values.map((other, i) => (i < index ? Math.min(other, value) : i > index ? Math.max(other, value) : value));
		at = values.map(one => placeOf(ask, one));
	}
	function drag(index: number, event: Event) {
		const place = Number((event.currentTarget as HTMLInputElement).value) / STEPS;
		if (ask) move(index, valueAt(ask, place), !mine && index === 1);
		else {
			held = true;
			at[1] = Math.min(0.99, Math.max(0.01, place));
		}
	}
	function type(index: number, event: Event) {
		const box = event.currentTarget as HTMLInputElement;
		const value = Number(box.value);
		if (box.value.trim() && Number.isFinite(value)) {
			move(index, Math.min(ask!.max, Math.max(ask!.min, value)), !mine && index === 1);
			save();
		}
		box.value = String(values[index]);
	}
	const NAMES = ['80% CI, low', 'Best guess', '80% CI, high'];
	const TIPS = ['The low end of your 80% confidence interval: a 10% chance the value is below this', 'The single most likely value', 'The high end of your 80% confidence interval: a 10% chance the value is above this'];
	$: handles = ask ? [0, 2, 1] : [1];
	$: spoken = (index: number) => (ask ? show(ask, values[index]) : `${Math.round(at[1] * 100)}%`);
</script>

<div class="answer" class:unset={!mine && !held}>
	{#if ask}
		<div class="three">
			{#each NAMES as name, index}
				<label class:best={index === 1} title={TIPS[index]}>
					<span class="p-small p-muted">{name}</span>
					{#if ask.kind === 'date'}
						<strong class="p-num">{show(ask, values[index])}</strong>
					{:else}
						<span class="box p-num">{ask.before ?? ''}<input inputmode="decimal" value={values[index]} size={Math.max(2, String(values[index]).length)} on:change={event => type(index, event)} />{ask.after ?? ''}</span>
					{/if}
				</label>
			{/each}
		</div>
	{:else}
		<output class="p-num">{Math.round(at[1] * 100)}<span>%</span></output>
	{/if}
	{#if ask}<DensityCurve {ask} {at} quiet={!mine && !held} />{/if}
	<div class="track" class:under={ask}>
		<span class="rail"></span>
		<span class="band" style={ask ? `left: ${at[0] * 100}%; right: ${(1 - at[2]) * 100}%` : `left: -9px; right: ${(1 - at[1]) * 100}%`}></span>
		{#each handles as index (index)}
			<input
				type="range" min="0" max={STEPS} step="1" value={Math.round(at[index] * STEPS)} class:best={index === 1}
				aria-label="{ask ? NAMES[index] : 'Your probability'}: {question.title}" aria-valuetext={spoken(index)}
				on:input={event => drag(index, event)} on:change={save} on:click={() => { if (!mine) save(); }}
			/>
		{/each}
	</div>
	<div class="ends p-small p-muted">
		{#if ask}<span>{show(ask, ask.min, false)}</span><span>{ask.over ?? show(ask, ask.max, false)}</span>{:else}<span title="What you score if the answer is no">No <b class="p-num">{signed(scoreChance(at[1], false))}</b></span><span title="What you score if the answer is yes">Yes <b class="p-num">{signed(scoreChance(at[1], true))}</b></span>{/if}
	</div>
	{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
</div>

<style>
	.answer { margin-top: 14px; }
	output { display: block; font-size: 28px; font-weight: 500; letter-spacing: -0.03em; line-height: 1; }
	output span { font-size: 15px; color: var(--maia-muted); margin-left: 1px; }
	.three { display: grid; grid-template-columns: 1fr 1.3fr 1fr; align-items: end; gap: 8px; }
	.three label { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.three label:nth-child(2) { align-items: center; }
	.three label:last-child { align-items: flex-end; }
	.box, strong { font-size: 15px; font-weight: 500; white-space: nowrap; line-height: 1.5; }
	.best :is(.box, strong) { font-size: 20px; font-weight: 600; }
	/* The size attribute counts characters; this keeps the box as narrow as its number. */
	.box input {
		width: auto; min-width: 0; max-width: 8ch; field-sizing: content; padding: 0 1px; margin: 0; border: 0; border-bottom: 1px dashed var(--maia-muted); border-radius: 0; background: transparent;
		color: inherit; font: inherit; font-variant-numeric: tabular-nums; text-align: center;
	}
	.box input:focus { outline: none; border-bottom: 1px solid var(--maia-accent); }
	.unset :is(output, .box, strong) { color: var(--maia-muted); }

	.track { position: relative; height: 28px; margin: 8px 9px 0; }
	/* The curve's scale and the track's are the same, from the first pixel to the last. */
	.track.under { margin-top: -7px; }
	.answer :global(.curve) { margin-left: 9px; margin-right: 9px; }
	.rail, .band { position: absolute; top: 11px; height: 6px; border-radius: 3px; pointer-events: none; }
	.rail { left: -9px; right: -9px; background: var(--maia-border); }
	.band { background: color-mix(in srgb, var(--maia-accent) 60%, var(--maia-border)); }
	.unset .band { background: color-mix(in srgb, var(--maia-muted) 45%, var(--maia-border)); }
	/* Three sliders lie on one track; only their handles take the pointer. */
	input[type='range'] {
		appearance: none; -webkit-appearance: none; position: absolute; left: -9px; width: calc(100% + 18px); top: 0; height: 28px; margin: 0; background: none; pointer-events: none;
	}
	input[type='range']::-webkit-slider-runnable-track { height: 28px; background: none; }
	input[type='range']::-moz-range-track { height: 28px; background: none; }
	input[type='range']::-webkit-slider-thumb {
		-webkit-appearance: none; pointer-events: auto; cursor: grab; width: 18px; height: 28px; border: 0;
		background: linear-gradient(var(--maia-ink), var(--maia-ink)) center / 4px 16px no-repeat;
	}
	input[type='range']::-moz-range-thumb {
		pointer-events: auto; cursor: grab; width: 18px; height: 28px; border: 0; border-radius: 0;
		background: linear-gradient(var(--maia-ink), var(--maia-ink)) center / 4px 16px no-repeat;
	}
	input[type='range'].best::-webkit-slider-thumb { background: radial-gradient(circle, var(--maia-card) 0 5.5px, var(--maia-accent) 6px 8.5px, transparent 9px); }
	input[type='range'].best::-moz-range-thumb { background: radial-gradient(circle, var(--maia-card) 0 5.5px, var(--maia-accent) 6px 8.5px, transparent 9px); }
	input[type='range']::-webkit-slider-thumb:active { cursor: grabbing; }
	input[type='range']:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 1px; border-radius: 6px; }
	.ends { display: flex; justify-content: space-between; }
	.ends b { margin-left: 4px; font-weight: 600; color: var(--maia-ink); }
</style>
