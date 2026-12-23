<script lang="ts">
	// The density an answer stands for, over its question's scale. The dashed line is the uniform: where the curve is above it
	// the answer earns points, below it loses them. Pointing at the curve says what that value would score.
	import type { Ask } from '../model';
	import { show, valueAt } from '../rounds';
	import { density, scoreRange, signed } from '../scoring';
	export let ask: Ask;
	/** Low, best guess and high, as places 0 to 1. */
	export let at: number[];
	export let quiet = false;
	const POINTS = 120;
	const HEIGHT = 56;
	$: heights = Array.from({ length: POINTS + 1 }, (_, i) => density(at[0], at[1], at[2], i / POINTS));
	$: top = Math.max(2, ...heights) * 1.04;
	$: y = (f: number) => HEIGHT * (1 - f / top);
	$: line = heights.map((f, i) => `${i ? 'L' : 'M'}${((i / POINTS) * 100).toFixed(2)} ${y(f).toFixed(2)}`).join('');
	$: from = Math.round(at[0] * POINTS);
	$: to = Math.round(at[2] * POINTS);
	$: middle = `M${(from / POINTS) * 100} ${HEIGHT}` + heights.slice(from, to + 1).map((f, i) => `L${(((from + i) / POINTS) * 100).toFixed(2)} ${y(f).toFixed(2)}`).join('') + `L${(to / POINTS) * 100} ${HEIGHT}Z`;
	let over: number | undefined;
	function point(event: PointerEvent) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		over = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
	}
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="curve" class:quiet on:pointermove={point} on:pointerdown={point} on:pointerleave={() => (over = undefined)}>
	<svg viewBox="0 0 100 {HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
		<path class="middle" d={middle} />
		<line x1="0" x2="100" y1={y(1)} y2={y(1)} />
		<path class="line" d={line} />
	</svg>
	{#if over !== undefined}
		<span class="at" style="left: {over * 100}%"></span>
		<span class="tip p-num" style={over < 0.5 ? `left: calc(${over * 100}% + 8px)` : `right: calc(${(1 - over) * 100}% + 8px)`}>{show(ask, valueAt(ask, over), false)} scores {signed(scoreRange(at[0], at[1], at[2], over))}</span>
	{/if}
</div>

<style>
	.curve { position: relative; height: 56px; margin: 10px 0 0; touch-action: pan-y; }
	svg { display: block; width: 100%; height: 100%; overflow: visible; }
	path, line { vector-effect: non-scaling-stroke; }
	.line { fill: none; stroke: var(--maia-accent); stroke-width: 2; stroke-linejoin: round; }
	.middle { fill: color-mix(in srgb, var(--maia-accent) 26%, transparent); }
	line { stroke: var(--maia-muted); stroke-width: 1; stroke-dasharray: 3 4; opacity: 0.7; }
	.quiet .line { stroke: color-mix(in srgb, var(--maia-muted) 60%, var(--maia-border)); }
	.quiet .middle { fill: color-mix(in srgb, var(--maia-muted) 14%, transparent); }
	.at { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--maia-ink); pointer-events: none; }
	.tip { position: absolute; top: 0; padding: 2px 8px; border-radius: 4px; font-size: 12px; white-space: nowrap; color: var(--maia-ink); background: var(--maia-card); box-shadow: 0 0 0 1px var(--maia-border); pointer-events: none; }
</style>
