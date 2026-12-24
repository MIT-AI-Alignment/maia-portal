<script lang="ts">
	// Answers one question of a round. Yes or no: one slider. A number or a date: a median and an 80% confidence interval
	// around it, on one track, or typed, with the bell it stands for drawn above. Letting go saves it.
	import { onDestroy } from 'svelte';
	import { db, me, placeForecast } from '../store';
	import { placeOf, show, valueAt } from '../rounds';
	import { DEFAULT } from '../scoring';
	import { example } from '../tours';
	import ScoreCurve from './ScoreCurve.svelte';
	import type { Question } from '../model';

	export let question: Question;

	const STEPS = 1000;
	$: ask = question.ask;
	$: mine = $db.forecasts.find(f => f.questionId === question.id && f.personId === $me?.id && !f.sealed);
	/** Low, median and high, as places 0 to 1. A yes-or-no question uses the middle one alone. */
	let at: number[] = [...DEFAULT];
	/** The values they stand for, rounded the way the question is. A typed 137 stays 137. */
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
		problem = (ask ? placeForecast(question.id, values[1], values[0], values[2]) : placeForecast(question.id, Math.round(at[1] * 100) / 100)) ?? '';
		held = false;
	}
	/** Moves a handle to a place. One moved past another takes it along, and the first time the median is placed its range goes with it. */
	function move(index: number, to: number, exact?: number) {
		held = true;
		if (!ask) {
			at = [0, Math.min(0.99, Math.max(0.01, to)), 0];
			return;
		}
		const place = Math.min(1, Math.max(0, to));
		at = !mine && index === 1 ? [Math.max(0, place - 0.15), place, Math.min(1, place + 0.15)] : at.map((other, i) => (i < index ? Math.min(other, place) : i > index ? Math.max(other, place) : place));
		const before = values;
		values = at.map((one, i) => (i === index && exact !== undefined ? exact : Math.abs(one - placeOf(ask, before[i])) < 1e-9 ? before[i] : valueAt(ask!, one)));
	}

	// --- The guide's example, on the first question of its kind while nobody has answered it. It is never saved.
	let root: HTMLElement;
	$: sample = $example && !mine && !held && $example.kind === (ask ? 'number' : 'chance') && root && root === document.querySelector(`.answer[data-kind="${$example.kind}"]`) ? $example.at : undefined;
	$: places = sample ?? at;
	$: said = sample && ask ? sample.map(place => valueAt(ask!, place)) : values;
	$: empty = !mine && !held && !sample;

	// --- What is drawn: it glides to where the handles are, so nothing jumps, and stays right under the pointer.
	let drawn: number[] = [...at];
	let frame = 0, last = 0, from = '';
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	$: follow(places, question.id);
	function follow(to: number[], id: string) {
		if (calm || typeof requestAnimationFrame !== 'function' || from !== id) {
			from = id;
			drawn = [...to];
			return;
		}
		if (!frame) {
			last = performance.now();
			frame = requestAnimationFrame(glide);
		}
	}
	function glide(now: number) {
		const passed = Math.min(50, Math.max(1, now - last));
		last = now;
		let moving = false;
		drawn = places.map((to, i) => {
			const left = to - drawn[i];
			if (Math.abs(left) < 0.0004) return to;
			moving = true;
			return drawn[i] + left * (1 - Math.exp(-passed / (sample ? 220 : i === grabbed ? 18 : 60)));
		});
		frame = moving ? requestAnimationFrame(glide) : 0;
	}
	onDestroy(() => frame && cancelAnimationFrame(frame));

	// --- Pointer: press a handle, or anywhere on the track to bring the nearest one there.
	/** How far from a handle, in pixels, a press still takes hold of it. */
	const REACH = 18;
	let track: HTMLElement;
	let grabbed = -1, over = -1, focused = -1, offset = 0;
	const placeAt = (event: PointerEvent) => { const box = track.getBoundingClientRect(); return (event.clientX - box.left) / box.width; };
	function nearest(place: number): { index: number; far: number } {
		const width = track.getBoundingClientRect().width;
		// Where handles share a place, the side pressed decides.
		const by = handles.map(index => ({ index, far: Math.abs(place - at[index]) * width, side: (index - 1) * (place - at[index]) })).sort((a, b) => (Math.abs(a.far - b.far) < 0.5 ? b.side - a.side : a.far - b.far));
		if (by[0].far <= REACH) return by[0];
		return mine ? by[0] : { index: 1, far: Math.abs(place - at[1]) * width };
	}
	function press(event: PointerEvent) {
		if (event.button || !event.isPrimary) return;
		const place = placeAt(event), near = nearest(place);
		track.setPointerCapture(event.pointerId);
		grabbed = near.index;
		held = true;
		// A handle is held where it was taken, so it does not hop to the pointer.
		offset = near.far <= REACH ? at[grabbed] - place : 0;
		if (near.far > REACH) move(grabbed, place);
	}
	function pull(event: PointerEvent) {
		if (grabbed >= 0) move(grabbed, placeAt(event) + offset);
		else if (event.pointerType === 'mouse') { const near = nearest(placeAt(event)); over = near.far <= REACH ? near.index : -1; }
	}
	function release() {
		if (grabbed < 0) return;
		grabbed = -1;
		save();
	}
	/** A finger that turned out to be scrolling the page changes nothing. */
	function drop() {
		if (grabbed < 0) return;
		grabbed = -1;
		held = false;
	}

	// --- Keyboard and screen readers: a slider for each handle, out of sight.
	let settle: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(settle));
	const saveSoon = () => { clearTimeout(settle); settle = setTimeout(save, 400); };
	const WAYS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, PageUp: 10, ArrowLeft: -1, ArrowDown: -1, PageDown: -10 };
	function key(index: number, event: KeyboardEvent) {
		const way = event.key === 'Home' ? -Infinity : event.key === 'End' ? Infinity : WAYS[event.key] * (event.shiftKey ? 10 : 1);
		if (Number.isNaN(way) || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		if (!Number.isFinite(way)) move(index, way > 0 ? 1 : 0);
		else if (!ask) move(index, Math.round(at[1] * 100 + way) / 100);
		else {
			// The next value the question can take, however close together they are.
			const step = way * 0.005, was = values[index];
			let place = at[index] + step;
			while (place > 0 && place < 1 && valueAt(ask, place) === was) place += step;
			move(index, placeOf(ask, valueAt(ask, Math.min(1, Math.max(0, place)))));
		}
		saveSoon();
	}
	function slide(index: number, event: Event) {
		move(index, Number((event.currentTarget as HTMLInputElement).value) / STEPS);
		saveSoon();
	}
	function type(index: number, event: Event) {
		const box = event.currentTarget as HTMLInputElement;
		const value = Number(box.value);
		if (box.value.trim() && Number.isFinite(value)) {
			const inside = Math.min(ask!.max, Math.max(ask!.min, value));
			move(index, placeOf(ask, inside), inside);
			save();
		}
		box.value = String(values[index]);
	}
	const NAMES = ['80% CI, low', 'Median', '80% CI, high'];
	const TIPS = ['10th percentile', '50th percentile', '90th percentile'];
	$: handles = ask ? [0, 2, 1] : [1];
	$: spoken = (index: number) => (ask ? show(ask, values[index]) : `${Math.round(at[1] * 100)}%`);
</script>

<div class="answer" bind:this={root} class:unset={empty} data-kind={ask ? 'number' : 'chance'}>
	{#if ask}
		<div class="three">
			{#each NAMES as name, index}
				<label class:best={index === 1} class:active={index === grabbed} title={TIPS[index]}>
					<span class="p-small p-muted">{name}</span>
					{#if ask.kind === 'date'}
						<strong class="p-num">{show(ask, said[index])}</strong>
					{:else}
						<span class="box p-num">{ask.before ?? ''}<input inputmode="decimal" value={said[index]} size={Math.max(2, String(said[index]).length)} on:change={event => type(index, event)} />{ask.after ?? ''}</span>
					{/if}
				</label>
			{/each}
		</div>
	{:else}
		<output class="p-num">{Math.round((sample ? drawn : at)[1] * 100)}<span>%</span></output>
	{/if}
	<ScoreCurve {ask} at={drawn} quiet={empty} />
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="track" class:holding={grabbed >= 0} class:ready={over >= 0} bind:this={track} on:pointerdown={press} on:pointermove={pull} on:pointerup={release} on:pointercancel={drop} on:pointerleave={() => (over = -1)}>
		<span class="rail"></span>
		<span class="band" style={ask ? `left: ${drawn[0] * 100}%; right: ${(1 - drawn[2]) * 100}%` : `left: 0; right: ${(1 - drawn[1]) * 100}%`}></span>
		{#each handles as index (index)}
			<span class="knob" class:best={index === 1} class:up={index === grabbed || index === over} class:focused={index === focused} style="left: {drawn[index] * 100}%"><i></i></span>
			<input
				type="range" min="0" max={STEPS} step="1" value={Math.round(at[index] * STEPS)}
				aria-label="{ask ? NAMES[index] : 'Your probability'}: {question.title}" aria-valuetext={spoken(index)}
				on:input={event => slide(index, event)} on:keydown={event => key(index, event)}
				on:focus={event => (focused = event.currentTarget.matches(':focus-visible') ? index : -1)} on:blur={() => (focused = -1)}
			/>
		{/each}
	</div>
	<div class="ends p-small p-muted">
		{#if ask}<span>{show(ask, ask.min, false)}</span><span>{ask.over ?? show(ask, ask.max, false)}</span>{:else}<span>No</span><span>Yes</span>{/if}
	</div>
	{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
</div>

<style>
	.answer { --marks: 30px; margin-top: 14px; }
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

	.active .p-muted { color: var(--maia-accent); }

	/* Tall enough for a finger. Up and down still scrolls the page. */
	.track { position: relative; height: 40px; margin: 0 12px 0 calc(var(--marks) + 12px); touch-action: pan-y; cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
	.track::before { content: ''; position: absolute; inset: 0 -12px; }
	.track.ready { cursor: grab; }
	.track.holding { cursor: grabbing; }
	/* The curve's scale and the track's are the same, from the first pixel to the last. */
	.answer :global(.curve) { margin: 0 12px; }
	.rail, .band { position: absolute; top: 18.5px; height: 3px; border-radius: 1.5px; pointer-events: none; }
	.rail { left: 0; right: 0; background: var(--maia-border); }
	.band { background: var(--maia-accent); }
	/* The median is a round knob and the interval's ends are upright grips, each set off from the track by a ring of the card's colour. */
	.knob { position: absolute; top: 20px; width: 0; height: 0; pointer-events: none; }
	.knob i { position: absolute; left: -2px; top: -6px; width: 4px; height: 12px; border-radius: 2px; background: var(--maia-accent); box-shadow: 0 0 0 2px var(--maia-card); transition: transform 160ms cubic-bezier(0.2, 0.8, 0.3, 1), background-color 160ms, box-shadow 160ms; }
	.knob.best { z-index: 1; }
	.knob.best i { left: -6px; width: 12px; border-radius: 50%; }
	.knob.up i { transform: scale(1.2); }
	.knob.focused i { box-shadow: 0 0 0 2px var(--maia-card), 0 0 0 4px var(--maia-ink); }
	.unset .band { background: color-mix(in srgb, var(--maia-muted) 45%, var(--maia-border)); }
	.unset .knob i { background: color-mix(in srgb, var(--maia-ink) 55%, var(--maia-canvas)); }
	.unset .knob.up i { background: var(--maia-accent); }
	input[type='range'] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; }
	@media (prefers-reduced-motion: reduce) { .knob i { transition: none; } }
	.ends { display: flex; justify-content: space-between; margin: 0 12px 0 calc(var(--marks) + 12px); }
</style>
