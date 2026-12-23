<script lang="ts">
	// A small line chart: one y axis, the
	// name at the end of each line when there is more than one, the number on every point, and a readout that glides after the pointer. Lines are
	// drawn as smooth curves.
	import { pointLabels } from '../pointLabels';

	export let labels: string[];
	export let series: { name: string; values: (number | null)[] }[];
	/** The y axis runs from `min` to `max`; left out, it fits the data from zero. */
	export let min = 0;
	export let max: number | undefined = undefined;
	export let format: (value: number) => string = value => String(Math.round(value * 100) / 100);
	export let height = 220;
	/** Whether the labels are written along the bottom. Off for all but the last of a few charts one above the other. */
	export let axis = true;

	// The portal's purple first, then a teal and an amber that stay apart from it in both themes.
	const PURPLE = 'var(--maia-accent)', TEAL = 'var(--p-c2)', AMBER = 'var(--p-c3)';
	/** `order` says which colour each line takes, for a chart that wants a line to keep its colour from elsewhere. */
	export let order: ('purple' | 'teal' | 'amber')[] = ['purple', 'teal', 'amber'];
	$: COLORS = order.map(name => ({ purple: PURPLE, teal: TEAL, amber: AMBER })[name]);
	/** How far in the first point stands, so that its number is clear of the axis. */
	const START = 14;
	let width = 480;
	let hover: number | null = null;
	// Where the readout last was, so it glides from there and fades in place when the pointer leaves.
	let at = 0;
	$: if (hover !== null) at = hover;
	$: at = Math.min(at, Math.max(0, labels.length - 1));

	$: shown = series.slice(0, 3);
	$: all = shown.flatMap(line => line.values).filter((value): value is number => value !== null);
	// Left to fit the data, the axis ends on a whole number that halves evenly.
	$: most = Math.max(...all, 0) || 1;
	$: top = max ?? (most > 2 ? Math.ceil(most / 2) * 2 : most);
	$: named = shown.length > 1;
	$: pad = { left: 34, right: named ? 100 : 18, top: 20, bottom: axis ? 24 : 6 };
	$: inner = Math.max(40, width - pad.left - pad.right);
	$: x = (index: number) => pad.left + (labels.length > 1 ? START + (index / (labels.length - 1)) * (inner - START) : inner / 2);
	$: y = (value: number) => height - pad.bottom - ((value - min) / (top - min || 1)) * (height - pad.top - pad.bottom);
	$: span = top - min;
	$: ticks = Number.isInteger(span) && span % 2 && span > 1 && span < 6 ? Array.from({ length: span + 1 }, (_, index) => min + index) : [min, min + span / 2, top];
	// Lines skip weeks with nothing to show rather than dropping to zero. Each unbroken run
	// is a curve through its points that never overshoots them (monotone cubic).
	$: runs = (values: (number | null)[]) => {
		const out: { x: number; y: number }[][] = [];
		let run: { x: number; y: number }[] = [];
		values.forEach((value, index) => {
			if (value === null) { if (run.length) out.push(run); run = []; }
			else run.push({ x: x(index), y: y(value) });
		});
		if (run.length) out.push(run);
		return out;
	};
	const curve = (points: { x: number; y: number }[]) => {
		if (points.length < 3) return points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
		const slope = points.slice(1).map((point, index) => (point.y - points[index].y) / (point.x - points[index].x));
		const tangent = points.map((_, index) => {
			if (index === 0) return slope[0];
			if (index === points.length - 1) return slope[index - 1];
			return slope[index - 1] * slope[index] <= 0 ? 0 : (2 * slope[index - 1] * slope[index]) / (slope[index - 1] + slope[index]);
		});
		return points.slice(1).reduce((d, point, index) => {
			const from = points[index];
			const third = (point.x - from.x) / 3;
			return `${d} C${(from.x + third).toFixed(1)},${(from.y + tangent[index] * third).toFixed(1)} ${(point.x - third).toFixed(1)},${(point.y - tangent[index + 1] * third).toFixed(1)} ${point.x.toFixed(1)},${point.y.toFixed(1)}`;
		}, `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`);
	};
	$: path = (values: (number | null)[]) => runs(values).map(curve).join(' ');
	$: floor = height - pad.bottom;
	// Names at the line ends, pushed apart so they never sit on top of each other.
	$: ends = (() => {
		const marks = shown.map((line, index) => {
			const at = line.values.findLastIndex(value => value !== null);
			return at < 0 ? null : { index, name: line.name, x: x(at), y: y(line.values[at]!) };
		}).filter((mark): mark is { index: number; name: string; x: number; y: number } => !!mark).sort((a, b) => a.y - b.y);
		for (let i = 1; i < marks.length; i++) if (marks[i].y - marks[i - 1].y < 15) marks[i].y = marks[i - 1].y + 15;
		return marks;
	})();
	// The number on every point. Only when points are too close together for that are some left out.
	$: points = shown.map(line => line.values.map((value, index) => (value === null ? null : { x: x(index), y: y(value), w: format(value).length * 7 })));
	$: places = pointLabels(points, { top: 0, bottom: floor - 2, left: pad.left - 2, right: width, named });
	// Every label that fits, which for weeks is all of them.
	$: every = Math.ceil((Math.max(...labels.map(label => label.length)) * 7 + 8) / ((inner - START) / Math.max(1, labels.length - 1)));
	function move(event: PointerEvent) {
		const box = (event.currentTarget as SVGElement).getBoundingClientRect();
		const at = labels.length > 1 ? Math.round(((event.clientX - box.left - pad.left - START) / (inner - START)) * (labels.length - 1)) : 0;
		hover = Math.min(labels.length - 1, Math.max(0, at));
	}
</script>

<div class="chart" bind:clientWidth={width}>
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<svg {width} {height} role="img" aria-label="{shown.map(line => line.name).join(', ')} by {labels[0]} to {labels.at(-1)}" on:pointermove={move} on:pointerleave={() => (hover = null)}>
		{#each ticks as tick}
			<line class="grid" x1={pad.left} x2={pad.left + inner} y1={y(tick)} y2={y(tick)} />
			<text x={pad.left - 8} y={y(tick) + 4} text-anchor="end">{format(tick)}</text>
		{/each}
		{#each labels as label, index}
			{#if axis && index % every === 0}<text x={x(index)} y={height - 6} text-anchor="middle">{label}</text>{/if}
		{/each}
		<line class="cross" class:on={hover !== null} x1="0" x2="0" y1={pad.top} y2={floor} style:transform="translateX({x(at)}px)" />
		{#each shown as line, index}
			<path class="line" d={path(line.values)} stroke={COLORS[index]} pathLength="1" style:animation-delay="{index * 120}ms" />
			<!-- One dot per line rides along it to the week under the pointer. -->
			{#if line.values[at] !== null && line.values[at] !== undefined}
				<circle class="dot" class:on={hover !== null} r="5" fill={COLORS[index]} style:transform="translate({x(at)}px, {y(line.values[at] ?? 0)}px)" />
			{/if}
		{/each}
		{#each points as line, s}
			{#each line as point, index}{#if point && places[s][index]}<circle class="point" cx={point.x} cy={point.y} r="3.5" fill={COLORS[s]} />{/if}{/each}
		{/each}
		{#each points as line, s}
			{#each line as point, index}{@const place = places[s][index]}{#if place}<text class="value" x={place.x} y={place.y} text-anchor="middle" style:fill={named ? `color-mix(in srgb, ${COLORS[s]} 70%, var(--maia-ink))` : 'var(--maia-ink)'}>{format(shown[s].values[index] ?? 0)}</text>{/if}{/each}
		{/each}
		{#if named}{#each ends as mark}<text class="end" x={mark.x + 12} y={mark.y + 4} style:fill="color-mix(in srgb, {COLORS[mark.index]} 70%, var(--maia-ink))">{mark.name}</text>{/each}{/if}
	</svg>
	<div class="tip" class:on={hover !== null} style:transform="translateX({Math.min(x(at) + 14, width - 164)}px)" aria-hidden={hover === null}>
		<strong>{labels[at]}</strong>
		{#each shown as line, index}
			<span><span class="key" style="background: {COLORS[index]}"></span>{line.name}<b class="p-num">{line.values[at] === null || line.values[at] === undefined ? 'none' : format(line.values[at] ?? 0)}</b></span>
		{/each}
	</div>
</div>

<style>
	.chart { position: relative; min-width: 0; --p-c2: #1f9e8f; --p-c3: #c98a2b; --glide: 260ms cubic-bezier(0.22, 1, 0.36, 1); }
	:global(.dark) .chart { --p-c2: #4fd1bf; --p-c3: #e6b25a; }
	svg { display: block; touch-action: pan-y; overflow: visible; }
	text { font-size: 12px; fill: var(--maia-muted); font-variant-numeric: tabular-nums; }
	.end { font-size: 13px; font-weight: 600; }
	/* Edged in the card's colour, so a line passing behind a number does not run through it. */
	.value { font-weight: 600; stroke: var(--maia-card); stroke-width: 3; stroke-linejoin: round; paint-order: stroke; }
	.point { stroke: var(--maia-card); stroke-width: 1.5; }
	.grid { stroke: var(--maia-border); stroke-width: 1; stroke-dasharray: 2 4; }
	.cross { stroke: color-mix(in srgb, var(--maia-ink) 35%, transparent); stroke-width: 1; opacity: 0; transition: transform var(--glide), opacity 200ms ease; }
	.cross.on { opacity: 1; }
	/* Each line draws itself in from the left. */
	.line { fill: none; stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 900ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
	.dot { stroke: var(--maia-card); stroke-width: 2.5; opacity: 0; transition: transform var(--glide), opacity 200ms ease; }
	.dot.on { opacity: 1; }
	@keyframes draw { to { stroke-dashoffset: 0; } }
	.tip span { display: flex; align-items: center; gap: 6px; }
	.key { flex: none; width: 10px; height: 10px; border-radius: 50%; }
	/* The readout that follows the pointer from week to week. */
	.tip {
		position: absolute; top: 28px; left: 0; z-index: 2; min-width: 150px; display: flex; flex-direction: column; gap: 3px; padding: 9px 12px; border-radius: var(--p-radius, 4px);
		border: 1px solid var(--maia-border); background: var(--maia-card);
		font-size: 13px; pointer-events: none; opacity: 0; transition: transform var(--glide), opacity 200ms ease;
	}
	.tip.on { opacity: 1; }
	.tip strong { font-weight: 600; }
	.tip b { margin-left: auto; padding-left: 12px; font-weight: 600; }
	@media (prefers-reduced-motion: reduce) {
		.line { animation: none; stroke-dashoffset: 0; }
		.cross, .dot, .tip { transition: opacity 200ms ease; }
	}
</style>
