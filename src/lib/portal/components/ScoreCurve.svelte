<script lang="ts">
	// What an answer stands for and scores.
	// A number: the bell it is scored with (scoring.ts). The dashed line is where the score is 0. Pointing
	// at the bell reads off the points for that value.
	// Yes or no: the score at each probability, drawn to scale, one curve for each outcome, with a dot on both at the probability given, once there is one.
	import type { Ask } from '../model';
	import { show, valueAt } from '../rounds';
	import { LEAST_CHANCE, MOST, bell, scoreChance, scoreRange, signed } from '../scoring';
	export let ask: Ask | undefined = undefined;
	/** Low, median and high, as places 0 to 1. Yes or no uses the middle one. */
	export let at: number[];
	export let quiet = false;
	/** Where a number came out, 0 to 1, once it is known. */
	export let answer: number | undefined = undefined;
	const POINTS = 200;
	const TALL = 2.6;
	/** The room over a bell's peak for its points, and the lowest peak that fills the height. */
	const ROOM = 20;
	const LOW = 2.2;
	$: height = ask ? 96 : (MOST - LEAST_CHANCE) * TALL;
	const y = (score: number) => (MOST - score) * TALL;
	const path = (height: (x: number) => number) =>
		Array.from({ length: POINTS + 1 }, (_, i) => i / POINTS).map((x, i) => `${i ? 'L' : 'M'}${(x * 100).toFixed(2)} ${height(x).toFixed(2)}`).join('');
	const yes = path(p => y(scoreChance(p, true))), no = path(p => y(scoreChance(p, false)));

	$: f = bell(at[0], at[1], at[2]);
	$: top = Math.max(LOW, f(at[1]));
	$: up = (x: number) => height - (f(x) / top) * (height - ROOM);
	$: level = height - (height - ROOM) / top;
	$: under = `${path(up)}L100 ${height}L0 ${height}Z`;
	$: score = (x: number) => signed(scoreRange(at[0], at[1], at[2], x));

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
	{#if ask}
		<span class="mark p-num" style="top: {level}px" title="The score is 0 on this line, above 0 over it and below 0 under it">0</span>
	{:else}
		{#each [MOST, 0, LEAST_CHANCE] as mark}<span class="mark p-num" style="top: {y(mark)}px" aria-hidden="true">{mark > 0 ? '+' : mark < 0 ? '−' : ''}{Math.abs(mark)}</span>{/each}
	{/if}
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="curve" on:pointermove={point} on:pointerdown={point} on:pointerleave={() => (over = undefined)}>
		<svg viewBox="0 0 100 {height}" preserveAspectRatio="none" aria-hidden="true">
			{#if ask}
				{#if !quiet}<path class="under" d={under} />{/if}
				<line x1="0" x2="100" y1={level} y2={level} />
				<path class="line" d={path(up)} />
			{:else}
				<line x1="0" x2="100" y1={y(0)} y2={y(0)} />
				<path class="line no" d={no} />
				<path class="line" d={yes} />
			{/if}
		</svg>
		{#if !ask}
			{#each dots as dot (dot.word)}
				{#if !quiet}<span class="dot" class:no={dot.word === 'No'} style="left: {at[1] * 100}%; top: {y(dot.score)}px"></span>{/if}
				<span class="tip bare p-num" style="{beside(at[1], dot.left)}; top: {Math.min(height - 10, Math.max(8, y(dot.score)))}px">{dot.word} <b>{signed(dot.score)}</b></span>
			{/each}
		{:else if over !== undefined}
			<span class="dot" style="left: {over * 100}%; top: {up(over)}px"></span>
			<span class="tip p-num" style="{beside(over)}; top: {Math.min(height - 12, Math.max(12, up(over)))}px">{show(ask, valueAt(ask, over), false)} <b>{score(over)}</b></span>
		{:else if answer !== undefined}
			<span class="dot" style="left: {answer * 100}%; top: {up(answer)}px" title="The answer"></span>
		{:else if !quiet}
			<span class="peak p-num" style="left: {at[1] * 100}%; top: {up(at[1]) - 4}px">{score(at[1])}</span>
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
	.under { fill: color-mix(in srgb, var(--maia-accent) 14%, transparent); }
	line { stroke: var(--maia-muted); stroke-width: 1; stroke-dasharray: 3 4; opacity: 0.7; }
	.quiet .line { stroke: color-mix(in srgb, var(--maia-muted) 60%, var(--maia-border)); }
	.dot { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--maia-accent); box-shadow: 0 0 0 2px var(--maia-card); pointer-events: none; }
	.dot.no { background: color-mix(in srgb, var(--maia-ink) 70%, var(--maia-card)); }
	.tip { position: absolute; z-index: 1; transform: translateY(-50%); padding: 2px 8px; border-radius: 4px; font-size: 12px; white-space: nowrap; color: var(--maia-ink); background: var(--maia-card); box-shadow: 0 0 0 1px var(--maia-border); pointer-events: none; }
	.tip.bare { padding: 0 3px; font-size: 13px; line-height: 1.2; background: color-mix(in srgb, var(--maia-card) 75%, transparent); box-shadow: none; }
	.tip b { font-weight: 600; }
	.quiet .bare { color: var(--maia-muted); }
	.peak { position: absolute; transform: translate(-50%, -100%); font-size: 13px; font-weight: 600; line-height: 1.2; pointer-events: none; }
</style>
