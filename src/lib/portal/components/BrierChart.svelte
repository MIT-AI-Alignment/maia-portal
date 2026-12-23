<script lang="ts">
	import { runningMean, type ScoredForecast } from '../brier';
	import { shortDay } from '../format';
	import { pointLabels } from '../pointLabels';

	/** Scored forecasts, oldest resolution first. */
	export let items: ScoredForecast[];

	let width = 560;
	const height = 180;
	const pad = { left: 36, right: 18, top: 12, bottom: 24 };

	$: running = runningMean(items);
	// Scale to the worst score shown, never tighter than 0.3 so the 0.25 reference stays in view.
	$: top = Math.max(0.3, Math.ceil(Math.max(...items.map(item => item.score)) * 10) / 10);
	$: ticks = [0, 0.25, top].filter((tick, index, all) => all.indexOf(tick) === index);
	$: x = (index: number) =>
		pad.left + (items.length > 1 ? (index / (items.length - 1)) * (width - pad.left - pad.right) : (width - pad.left - pad.right) / 2);
	$: y = (value: number) => height - pad.bottom - (value / top) * (height - pad.top - pad.bottom);
	// The mean's number on every point.
	$: places = pointLabels([running.map((point, index) => ({ x: x(index), y: y(point.value), w: 27 }))], { top: 0, bottom: height - pad.bottom - 2, left: pad.left - 18, right: width })[0];
	$: path = running.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
</script>

<div bind:clientWidth={width}>
<svg {width} {height} role="img" aria-label="Brier score for each resolved question and your running mean. Lower is better.">
	{#each ticks as tick}
		<line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} class:chance={tick === 0.25} />
		<text x={pad.left - 6} y={y(tick) + 4} text-anchor="end">{tick.toFixed(2)}</text>
	{/each}
	<text x={width - pad.right} y={y(0.25) - 5} text-anchor="end">always 50%</text>
	{#each items as item, index}
		<circle class="each" cx={x(index)} cy={y(item.score)} r="3.5">
			<title>{item.question.title} You said {Math.round(item.p * 100)}%, it resolved {item.question.outcome ? 'yes' : 'no'}: {item.score.toFixed(3)}</title>
		</circle>
	{/each}
	<path d={path} />
	{#each running as point, index}
		<circle cx={x(index)} cy={y(point.value)} r="2.5"><title>Mean after {shortDay(point.at)}: {point.value.toFixed(3)}</title></circle>
		{#if places[index]}<text class="value" x={places[index]?.x} y={places[index]?.y} text-anchor="middle">{point.value.toFixed(2)}</text>{/if}
		{#if index === 0 || index === running.length - 1 || (width - pad.left - pad.right) / (running.length - 1) >= 58}
			<text x={x(index)} y={height - 6} text-anchor={index === 0 ? 'start' : index === running.length - 1 ? 'end' : 'middle'}>{shortDay(point.at)}</text>
		{/if}
	{/each}
</svg>
</div>
<p class="legend p-small p-muted">
	<span><i class="line"></i>Running mean</span>
	<span><i class="dot"></i>Each question</span>
	<span>Lower is better</span>
</p>

<style>
	div { min-width: 0; }
	svg { display: block; max-width: 100%; overflow: visible; }
	line { stroke: var(--maia-border); stroke-width: 1; }
	line.chance { stroke-dasharray: 4 4; stroke: var(--maia-muted); }
	text { font-size: 12px; font-variant-numeric: tabular-nums; fill: var(--maia-muted); }
	text.value { font-weight: 600; fill: var(--maia-ink); stroke: var(--maia-card); stroke-width: 3; stroke-linejoin: round; paint-order: stroke; }
	path { fill: none; stroke: var(--maia-accent); stroke-width: 2; stroke-linejoin: round; }
	circle { fill: var(--maia-accent); }
	circle.each { fill: none; stroke: var(--maia-muted); stroke-width: 1.25; }
	.legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 8px 0 0; }
	.legend span { display: inline-flex; align-items: center; gap: 6px; }
	.line { width: 14px; height: 2px; background: var(--maia-accent); }
	.dot { width: 8px; height: 8px; border-radius: 50%; border: 1.25px solid var(--maia-muted); }
</style>
