<script lang="ts">
	// What an answer scores, drawn to scale: every question uses the same height for a point, and the dashed line is 0.
	// A number: the score at each value the question could come to. Pointing at the curve reads one off.
	// Yes or no: the score at each probability, one curve for each outcome, with a dot on both at the probability given.
	import type { Ask } from '../model';
	import { show, valueAt } from '../rounds';
	import { LEAST_CHANCE, LEAST_RANGE, MOST, scoreChance, scoreRange, signed } from '../scoring';
	export let ask: Ask | undefined = undefined;
	/** Low, median and high, as places 0 to 1. Yes or no uses the middle one. */
	export let at: number[];
	export let quiet = false;
	const POINTS = 200;
	const TALL = 2.6;
	$: least = ask ? LEAST_RANGE : LEAST_CHANCE;
	$: height = (MOST - least) * TALL;
	const y = (score: number) => (MOST - score) * TALL;
	const zero = y(0);
	const path = (score: (x: number) => number) => Array.from({ length: POINTS + 1 }, (_, i) => `${i ? 'L' : 'M'}${((i / POINTS) * 100).toFixed(2)} ${y(score(i / POINTS)).toFixed(2)}`).join('');
	$: line = ask ? path(x => scoreRange(at[0], at[1], at[2], x)) : path(p => scoreChance(p, true));
	$: area = `${line}L100 ${zero}L0 ${zero}Z`;
	const no = path(p => scoreChance(p, false));
	$: dots = [
		{ word: 'Yes', score: scoreChance(at[1], true), left: at[1] > 0.75 },
		{ word: 'No', score: scoreChance(at[1], false), left: at[1] >= 0.25 }
	];
	let over: number | undefined;
	function point(event: PointerEvent) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		over = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
	}
	/** Beside a place on the curve, on the side with more room. */
	const beside = (x: number, left = x > 0.5) => (left ? `right: calc(${(1 - x) * 100}% + 9px)` : `left: calc(${x * 100}% + 9px)`);
</script>

<div class="plot" class:quiet style="height: {height}px">
	{#each [MOST, 0, least] as score}<span class="mark p-num" style="top: {y(score)}px" aria-hidden="true">{score > 0 ? '+' : score < 0 ? '−' : ''}{Math.abs(score)}</span>{/each}
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="curve" on:pointermove={point} on:pointerdown={point} on:pointerleave={() => (over = undefined)}>
		<svg viewBox="0 0 100 {height}" preserveAspectRatio="none" aria-hidden="true">
			{#if ask}
				<svg x="0" y="0" width="100" height={zero} viewBox="0 0 100 {zero}" preserveAspectRatio="none"><path class="won" d={area} /></svg>
				<svg x="0" y={zero} width="100" height={height - zero} viewBox="0 {zero} 100 {height - zero}" preserveAspectRatio="none"><path class="lost" d={area} /></svg>
			{/if}
			<line x1="0" x2="100" y1={zero} y2={zero} />
			{#if !ask}<path class="line no" d={no} />{/if}
			<path class="line" d={line} />
		</svg>
		{#if !ask}
			<span class="at" style="left: {at[1] * 100}%"></span>
			{#each dots as dot (dot.word)}
				<span class="dot" class:no={dot.word === 'No'} style="left: {at[1] * 100}%; top: {y(dot.score)}px"></span>
				<span class="tip bare p-num" style="{beside(at[1], dot.left)}; top: {Math.min(height - 10, Math.max(8, y(dot.score)))}px">{dot.word} <b>{signed(dot.score)}</b></span>
			{/each}
		{:else if over !== undefined}
			<span class="at" style="left: {over * 100}%"></span>
			<span class="dot" style="left: {over * 100}%; top: {y(scoreRange(at[0], at[1], at[2], over))}px"></span>
			<span class="tip p-num" style="{beside(over)}; top: {Math.min(height - 10, Math.max(10, y(scoreRange(at[0], at[1], at[2], over))))}px">{show(ask, valueAt(ask, over), false)} <b>{signed(scoreRange(at[0], at[1], at[2], over))}</b></span>
		{:else if !quiet}
			<span class="tip bare p-num" style="{beside(at[1])}; top: {Math.max(8, y(scoreRange(at[0], at[1], at[2], at[1])))}px"><b>{signed(scoreRange(at[0], at[1], at[2], at[1]))}</b></span>
		{/if}
	</div>
</div>

<style>
	.plot { position: relative; margin-top: 14px; padding-left: var(--marks, 30px); }
	.mark { position: absolute; left: 0; transform: translateY(-50%); font-size: 12px; line-height: 1; color: var(--maia-muted); }
	.curve { position: relative; height: 100%; touch-action: pan-y; }
	svg { display: block; width: 100%; height: 100%; }
	.curve > svg { overflow: visible; }
	path, line { vector-effect: non-scaling-stroke; }
	.line { fill: none; stroke: var(--maia-accent); stroke-width: 2; stroke-linejoin: round; }
	.line.no { stroke: var(--maia-ink); stroke-opacity: 0.55; }
	.won { fill: color-mix(in srgb, var(--maia-accent) 30%, transparent); }
	.lost { fill: color-mix(in srgb, var(--p-bad) 16%, transparent); }
	line { stroke: var(--maia-muted); stroke-width: 1; stroke-dasharray: 3 4; opacity: 0.7; }
	.quiet .line { stroke: color-mix(in srgb, var(--maia-muted) 60%, var(--maia-border)); }
	.at { position: absolute; top: 0; bottom: 0; width: 1px; background: color-mix(in srgb, var(--maia-ink) 40%, transparent); pointer-events: none; }
	.dot { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--maia-accent); pointer-events: none; }
	.dot.no { background: var(--maia-ink); }
	.tip { position: absolute; z-index: 1; transform: translateY(-50%); padding: 2px 8px; border-radius: 4px; font-size: 12px; white-space: nowrap; color: var(--maia-ink); background: var(--maia-card); box-shadow: 0 0 0 1px var(--maia-border); pointer-events: none; }
	.tip.bare { padding: 0 3px; font-size: 13px; line-height: 1.2; background: color-mix(in srgb, var(--maia-card) 75%, transparent); box-shadow: none; }
	.tip b { font-weight: 600; }
	.quiet .bare { color: var(--maia-muted); }
</style>
