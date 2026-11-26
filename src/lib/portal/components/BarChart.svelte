<script lang="ts">
	// Horizontal bars with the value written at the end of each, so long names fit and nothing depends on colour.
	export let points: { label: string; value: number }[];
	export let format: (value: number) => string = value => String(value);
	$: top = Math.max(...points.map(point => point.value), 0) || 1;
</script>

<ul class="bars">
	{#each points as point (point.label)}
		<li title="{point.label}: {format(point.value)}">
			<span class="label">{point.label}</span>
			<span class="track"><span class="fill" style="width: {Math.max(0, point.value / top) * 100}%"></span></span>
			<span class="p-num value">{format(point.value)}</span>
		</li>
	{/each}
</ul>

<style>
	.bars { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(60px, max-content) minmax(0, 1fr) auto; column-gap: 12px; row-gap: 2px; align-items: center; }
	li { display: contents; }
	.label { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; padding: 5px 0; }
	.track { display: block; height: 14px; }
	.fill { display: block; height: 100%; min-width: 2px; border-radius: 0 4px 4px 0; background: var(--maia-accent); transition: width 300ms cubic-bezier(0.2, 0.8, 0.2, 1); }
	li:hover .fill { filter: brightness(1.12); }
	li:hover .label { color: var(--maia-accent); }
	.value { font-size: 14px; text-align: right; }
	@media (max-width: 520px) { .label { max-width: 120px; } }
</style>
