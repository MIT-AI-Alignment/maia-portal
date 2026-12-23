<script lang="ts">
	// The two scoring rules (scoring.ts), written for someone who knows probability, with the density an answer stands for and an
	// outcome to slide along it. The curve is the viewer's own answer to the question once there is one.
	import type { Question } from '$lib/portal/model';
	import { placeOf, show, valueAt } from '$lib/portal/rounds';
	import { density, scoreRange, signed } from '$lib/portal/scoring';
	import { db, me } from '$lib/portal/store';

	/** Whose curve is drawn, when it asks for a number. */
	export let question: Question | undefined;
	/** Only the rule this question is scored by. */
	export let one = false;
	const EXAMPLE = [0.25, 0.42, 0.68];
	const POINTS = 160;
	const HEIGHT = 84;
	$: ask = question?.ask;
	$: mine = $db.forecasts.find(f => f.questionId === question?.id && f.personId === $me?.id);
	$: at = mine && ask ? [mine.low ?? mine.p, mine.p, mine.high ?? mine.p].map(value => placeOf(ask, value)) : EXAMPLE;
	let outcome = 0.5;
	$: heights = Array.from({ length: POINTS + 1 }, (_, i) => density(at[0], at[1], at[2], i / POINTS));
	$: top = Math.max(2, ...heights) * 1.05;
	$: y = (f: number) => HEIGHT * (1 - f / top);
	$: line = heights.map((f, i) => `${i ? 'L' : 'M'}${((i / POINTS) * 100).toFixed(2)} ${y(f).toFixed(2)}`).join('');
	$: from = Math.round(at[0] * POINTS);
	$: to = Math.max(from + 1, Math.round(at[2] * POINTS));
	$: middle = `M${(from / POINTS) * 100} ${HEIGHT}${heights.slice(from, to + 1).map((f, i) => `L${(((from + i) / POINTS) * 100).toFixed(2)} ${y(f).toFixed(2)}`).join('')}L${(to / POINTS) * 100} ${HEIGHT}Z`;
	$: f = density(at[0], at[1], at[2], outcome);
	$: score = scoreRange(at[0], at[1], at[2], outcome);
	$: x = ask ? show(ask, valueAt(ask, outcome), false) : '';
</script>

<div class="rules p-small">
	{#if !one || !ask}
		<section>
			<h3>Yes or no: Brier score</h3>
			<p class="f"><i>S</i> = 10 [1 − 4 (1 − <i>q</i>)²]</p>
			<p><i>q</i> is the probability you gave the outcome. <i>S</i> is 0 at <i>q</i> = ½ and runs from −30 to 10. The rule is strictly proper: if you believe <i>p</i> and report <i>q</i>,</p>
			<p class="e">E[<i>S</i>] = 10 − 40 [(<i>q</i> − <i>p</i>)² + <i>p</i>(1 − <i>p</i>)]</p>
			<p>which is maximized at <i>q</i> = <i>p</i>.</p>
		</section>
	{/if}
	{#if !one || ask}
		<section>
			<h3>Numbers: log score</h3>
			<p class="f"><i>S</i> = 10 log₁₀ [<i>f</i>(<i>x</i>) / <i>u</i>(<i>x</i>)]</p>
			<p><i>x</i> is the outcome on the question’s scale, mapped to [0, 1] (in logs for dollars and hours). Your low, median and high <i>l</i>, <i>m</i>, <i>h</i> are the 10th, 50th and 90th percentiles of <i>f</i>, the density of</p>
			<p class="e"><i>m</i> + <i>aw</i> + <i>b</i> [√(<i>w</i>² + <i>ε</i>²) − <i>ε</i>], <i>ε</i> = ¼</p>
			<p>where <i>w</i> = −1, 0, 1 give <i>l</i>, <i>m</i>, <i>h</i>, which fixes <i>a</i> and <i>b</i>. <i>w</i> = <i>c</i> [2Φ(<i>sZ</i>) − 1] with <i>Z</i> standard normal and <i>s</i> set so that P(<i>w</i> &lt; 1) = 0.9. It is uniform at <i>c</i> = 5/4 and tends to a normal as <i>c</i> grows. If |<i>w</i>| ≤ <i>r</i> just covers [0, 1], <i>c</i> = 5/4 + 5/4 max(0, <i>r</i> − 5/4). <i>f</i> has one peak for every answer, and can leave some probability outside [0, 1].</p>
			<p>The default is the uniform <i>u</i> = 1, so it always scores 0. Doubling <i>f</i>(<i>x</i>) adds 3 points.</p>
			{#if question && ask}
				<div class="try">
					<p class="p-muted">{question.title} {mine ? 'Your' : 'An example'} <i>f</i>:</p>
					<div class="curve" style="height: {HEIGHT}px">
						<svg viewBox="0 0 100 {HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
							<path class="middle" d={middle} />
							<line x1="0" x2="100" y1={y(1)} y2={y(1)} />
							<path class="line" d={line} />
						</svg>
						<span class="u" style="top: {y(1)}px"><i>u</i></span>
						<span class="at" style="left: {outcome * 100}%"></span>
						<span class="dot" style="left: {outcome * 100}%; top: {y(f)}px"></span>
					</div>
					<input type="range" min="0" max="1" step="0.005" bind:value={outcome} aria-label="Outcome" aria-valuetext="{x}, {signed(score)} points" />
					<p class="reads p-num"><span><i>x</i> = {x}</span><span><i>f</i>(<i>x</i>) = {f.toFixed(f < 0.1 ? 2 : 1)}</span><strong class:lost={score < -0.05}><i>S</i> = {signed(score)}</strong></p>
				</div>
			{/if}
			<p>With <i>D</i> the KL divergence in base 10, if you believe <i>p</i> and report <i>f</i>,</p>
			<p class="e">E[<i>S</i>] = 10 [<i>D</i>(<i>p</i> ‖ <i>u</i>) − <i>D</i>(<i>p</i> ‖ <i>f</i>)]</p>
			<p>which is maximized at <i>f</i> = <i>p</i>, up to these limits: <i>f</i> includes 1% uniform, so <i>S</i> ≥ −20, and <i>S</i> is capped at 10. The interval extends at least 0.05 + 0.1<i>d</i> to each side of the median, where <i>d</i> is its extent on the other side. An outcome off the scale scores as the nearer end.</p>
		</section>
	{/if}
	{#if !one}<p>Your total is the sum of <i>S</i> over all the questions.</p>{/if}
</div>

<style>
	.rules { display: grid; gap: 18px; max-width: 75ch; }
	section { display: grid; gap: 8px; min-width: 0; }
	p { margin: 0; }
	h3 { margin: 0; font-family: inherit; font-size: 14px; font-weight: 600; text-transform: none; letter-spacing: 0; }
	.f { font-size: 17px; }
	.f, .e { white-space: nowrap; }
	.e { font-size: 15px; }
	.try { display: grid; gap: 8px; margin: 4px 0; }
	.curve { position: relative; margin: 4px 8px 0; }
	svg { display: block; width: 100%; height: 100%; overflow: visible; }
	path, line { vector-effect: non-scaling-stroke; }
	.line { fill: none; stroke: var(--maia-accent); stroke-width: 2; stroke-linejoin: round; }
	.middle { fill: color-mix(in srgb, var(--maia-accent) 26%, transparent); }
	line { stroke: var(--maia-muted); stroke-width: 1; stroke-dasharray: 3 4; }
	.u { position: absolute; right: 0; translate: 0 -100%; line-height: 1.3; color: var(--maia-muted); }
	.at { position: absolute; top: 0; bottom: -10px; width: 1px; background: var(--maia-ink); }
	.dot { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--maia-ink); }
	input { width: 100%; margin: 0; accent-color: var(--maia-accent); cursor: grab; }
	.reads { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; font-size: 15px; }
	.reads strong { min-width: 84px; text-align: right; font-weight: 600; color: var(--maia-accent); }
	.reads strong.lost { color: var(--p-bad); }
</style>
