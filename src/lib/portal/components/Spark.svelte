<script lang="ts">
	// Hours week by week as a row of small bars, oldest on the left. A week with nothing keeps a faint stub.
	export let values: number[];
	export let label = 'Hours each week';
	const W = 7, GAP = 3, H = 22;
	$: top = Math.max(1, ...values);
	$: total = values.reduce((sum, value) => sum + value, 0);
</script>

<svg class="spark" width={values.length * (W + GAP) - GAP} height={H} viewBox="0 0 {values.length * (W + GAP) - GAP} {H}" role="img" aria-label="{label}: {values.join(', ')}">
	<title>{label}, last {values.length} weeks: {total} h</title>
	{#each values as value, index}
		{@const h = value ? Math.max(3, (value / top) * H) : 2}
		<rect x={index * (W + GAP)} y={H - h} width={W} height={h} rx="2" class:none={!value} class:now={index === values.length - 1} style:--i={index} />
	{/each}
</svg>

<style>
	.spark { display: block; overflow: visible; }
	rect { fill: color-mix(in srgb, var(--maia-accent) 62%, transparent); transform-origin: bottom; transform-box: fill-box; animation: grow 420ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards; animation-delay: calc(var(--i) * 30ms); }
	rect.now { fill: var(--maia-accent); }
	rect.none { fill: color-mix(in srgb, var(--maia-ink) 14%, transparent); }
	@keyframes grow { from { transform: scaleY(0); } }
	@media (prefers-reduced-motion: reduce) { rect { animation: none; } }
</style>
