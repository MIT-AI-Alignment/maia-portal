<script lang="ts">
	import { shortDay } from '../format';

	/** Running mean Brier score after each resolved question. */
	export let points: { at: string; value: number }[];

	const width = 560;
	const height = 170;
	const pad = { left: 36, right: 12, top: 10, bottom: 24 };
	const top = 0.5; // Scores above 0.5 are clipped to the top edge.

	$: x = (index: number) =>
		pad.left + (points.length > 1 ? (index / (points.length - 1)) * (width - pad.left - pad.right) : (width - pad.left - pad.right) / 2);
	const y = (value: number) => pad.top + (Math.min(value, top) / top) * (height - pad.top - pad.bottom);
	$: path = points.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
</script>

<svg viewBox="0 0 {width} {height}" role="img" aria-label="Your mean Brier score after each resolved question; lower is better">
	{#each [0, 0.25, 0.5] as tick}
		<line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} class:chance={tick === 0.25} />
		<text x={pad.left - 6} y={y(tick) + 4} text-anchor="end">{tick.toFixed(2)}</text>
	{/each}
	<text x={width - pad.right} y={y(0.25) - 5} text-anchor="end">always 50%</text>
	<path d={path} />
	{#each points as point, index}
		<circle cx={x(index)} cy={y(point.value)} r="3"><title>{shortDay(point.at)}: {point.value.toFixed(3)}</title></circle>
		{#if index === 0 || index === points.length - 1}
			<text x={x(index)} y={height - 6} text-anchor={index === 0 ? 'start' : 'end'}>{shortDay(point.at)}</text>
		{/if}
	{/each}
</svg>

<style>
	svg { width: 100%; height: auto; display: block; }
	line { stroke: var(--maia-border); stroke-width: 1; }
	line.chance { stroke-dasharray: 4 4; stroke: var(--maia-muted); }
	text { font: 11px 'IBM Plex Mono', monospace; fill: var(--maia-muted); }
	path { fill: none; stroke: var(--maia-accent); stroke-width: 2; stroke-linejoin: round; }
	circle { fill: var(--maia-accent); }
</style>
