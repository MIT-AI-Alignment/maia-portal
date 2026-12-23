<script lang="ts">
	// How a number is scored, to try out: the curve an answer stands for, and an outcome to slide along it. It uses the viewer's
	// own answer to the question once there is one.
	import type { Question } from '$lib/portal/model';
	import { placeOf, show, valueAt } from '$lib/portal/rounds';
	import { density, scoreChance, scoreRange, signed } from '$lib/portal/scoring';
	import { db, me } from '$lib/portal/store';

	/** A question that asks for a number. */
	export let question: Question;
	const EXAMPLE = [0.25, 0.42, 0.68];
	const POINTS = 160;
	const HEIGHT = 84;
	$: ask = question.ask!;
	$: mine = $db.forecasts.find(f => f.questionId === question.id && f.personId === $me?.id);
	$: at = mine ? [mine.low ?? mine.p, mine.p, mine.high ?? mine.p].map(value => placeOf(ask, value)) : EXAMPLE;
	let outcome = 0.5;
	$: heights = Array.from({ length: POINTS + 1 }, (_, i) => density(at[0], at[1], at[2], i / POINTS));
	$: top = Math.max(2, ...heights) * 1.05;
	$: y = (f: number) => HEIGHT * (1 - f / top);
	$: line = heights.map((f, i) => `${i ? 'L' : 'M'}${((i / POINTS) * 100).toFixed(2)} ${y(f).toFixed(2)}`).join('');
	$: from = Math.round(at[0] * POINTS);
	$: to = Math.max(from + 1, Math.round(at[2] * POINTS));
	$: middle = `M${(from / POINTS) * 100} ${HEIGHT}${heights.slice(from, to + 1).map((f, i) => `L${(((from + i) / POINTS) * 100).toFixed(2)} ${y(f).toFixed(2)}`).join('')}L${(to / POINTS) * 100} ${HEIGHT}Z`;
	$: times = density(at[0], at[1], at[2], outcome);
	$: score = scoreRange(at[0], at[1], at[2], outcome);
	$: said = (place: number) => show(ask, valueAt(ask, place), false);
</script>

<div class="try p-small">
	<p><b>{question.title}</b><br />{mine ? 'You answered' : 'Say you answer'} {said(at[1])}, with an 80% confidence interval from {said(at[0])} to {said(at[2])}. That draws this curve: the higher it is, the more likely you say the value is. The dashed line is the default, which gives every value the same chance.</p>
	<div class="curve" style="height: {HEIGHT}px">
		<svg viewBox="0 0 100 {HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
			<path class="middle" d={middle} />
			<line x1="0" x2="100" y1={y(1)} y2={y(1)} />
			<path class="line" d={line} />
		</svg>
		<span class="at" style="left: {outcome * 100}%"></span>
		<span class="dot" style="left: {outcome * 100}%; top: {y(times)}px"></span>
	</div>
	<input type="range" min="0" max="1" step="0.005" bind:value={outcome} aria-label="What it turns out to be" aria-valuetext="{said(outcome)}, {signed(score)} points" />
	<p class="reads"><span>If it turns out to be <b class="p-num">{said(outcome)}</b>, your curve is <b class="p-num">{times.toFixed(times < 0.1 ? 2 : 1)}</b> times the default there.</span><strong class="p-num" class:lost={score < -0.05}>{signed(score)}</strong></p>
	<table>
		<tbody>
			<tr><td>10 times the default’s chance on what happened</td><td class="p-num">+10</td></tr>
			<tr><td>Twice</td><td class="p-num">+3</td></tr>
			<tr><td>The same</td><td class="p-num">0</td></tr>
			<tr><td>Half</td><td class="p-num">−3</td></tr>
			<tr><td>A tenth</td><td class="p-num">−10</td></tr>
		</tbody>
	</table>
	<p>On a yes-or-no question, 50% scores 0. Saying 80% scores {signed(scoreChance(0.8, true))} if you are right and {signed(scoreChance(0.2, true))} if you are wrong.</p>
</div>

<style>
	p { margin: 0; }
	.try { display: flex; flex-direction: column; gap: 10px; }
	.curve { position: relative; margin: 4px 8px 0; }
	svg { display: block; width: 100%; height: 100%; overflow: visible; }
	path, line { vector-effect: non-scaling-stroke; }
	.line { fill: none; stroke: var(--maia-accent); stroke-width: 2; stroke-linejoin: round; }
	.middle { fill: color-mix(in srgb, var(--maia-accent) 26%, transparent); }
	line { stroke: var(--maia-muted); stroke-width: 1; stroke-dasharray: 3 4; }
	.at { position: absolute; top: 0; bottom: -10px; width: 1px; background: var(--maia-ink); }
	.dot { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--maia-ink); }
	input { width: 100%; margin: 0; accent-color: var(--maia-accent); cursor: grab; }
	.reads { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 42px; }
	.reads strong { flex: none; min-width: 72px; text-align: right; font-size: 24px; font-weight: 600; letter-spacing: -0.02em; color: var(--maia-accent); }
	.reads strong.lost { color: var(--p-bad); }
	table { width: 100%; border-collapse: collapse; }
	td { padding: 3px 0; border-bottom: 1px solid var(--maia-border); }
	td:last-child { text-align: right; font-weight: 600; }
</style>
