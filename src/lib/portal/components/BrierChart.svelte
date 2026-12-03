<script lang="ts">
	import { runningMean, type ScoredForecast } from '../brier';
	import { shortDay } from '../format';

	/** Scored forecasts, oldest resolution first. */
	export let items: ScoredForecast[];

	const width = 560;
	const height = 180;
	const pad = { left: 36, right: 12, top: 12, bottom: 24 };

	$: running = runningMean(items);
	// Scale to the worst score shown, never tighter than 0.3 so the 0.25 reference stays in view.
	$: top = Math.max(0.3, Math.ceil(Math.max(...items.map(item => item.score)) * 10) / 10);
	$: ticks = [0, 0.25, top].filter((tick, index, all) => all.indexOf(tick) === index);
	$: x = (index: number) =>
		pad.left + (items.length > 1 ? (index / (items.length - 1)) * (width - pad.left - pad.right) : (width - pad.left - pad.right) / 2);
	$: y = (value: number) => height - pad.bottom - (value / top) * (height - pad.top - pad.bottom);
	$: path = running.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
</script>

<svg viewBox="0 0 {width} {height}" role="img" aria-label="Brier score for each resolved question and your running mean. Lower is better.">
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
		{#if index === 0 || index === running.length - 1}
			<text x={x(index)} y={height - 6} text-anchor={index === 0 ? 'start' : 'end'}>{shortDay(point.at)}</text>
		{/if}
	{/each}
</svg>
<p class="legend p-small p-muted">
	<span><i class="line"></i>Running mean</span>
	<span><i class="dot"></i>Each question</span>
	<span>Lower is better</span>
</p>

<style>
	svg { width: 100%; height: auto; display: block; }
	line { stroke: var(--maia-border); stroke-width: 1; }
	line.chance { stroke-dasharray: 4 4; stroke: var(--maia-muted); }
	text { font: 11px 'IBM Plex Mono', monospace; fill: var(--maia-muted); }
	path { fill: none; stroke: var(--maia-accent); stroke-width: 2; stroke-linejoin: round; }
	circle { fill: var(--maia-accent); }
	circle.each { fill: none; stroke: var(--maia-muted); stroke-width: 1.25; }
	.legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 8px 0 0; }
	.legend span { display: inline-flex; align-items: center; gap: 6px; }
	.line { width: 14px; height: 2px; background: var(--maia-accent); }
	.dot { width: 8px; height: 8px; border-radius: 50%; border: 1.25px solid var(--maia-muted); }
</style>
