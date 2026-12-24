<script lang="ts">
	// A bar for each day with its figure over it, for Admin: what Atlas cost (AtlasView) and visits (LoginsView).
	import { tick } from 'svelte';
	import { day, shortDay } from '$lib/portal/format';

	export let days: { day: string; value: number; label: string; title: string }[];
	export let label: string;
	// More days than fit scroll sideways, from today back.
	let strip: HTMLElement | undefined;
	$: if (strip && days.length) void tick().then(() => strip?.scrollTo({ left: strip.scrollWidth }));
	$: week = days.length <= 7;
	$: most = Math.max(...days.map(one => one.value), 0);
</script>

<div class="days">
	<div class="bars" class:upright={!week} bind:this={strip} role="img" aria-label={label}>
		{#each days as one, index (one.day)}
			<div class="bar" title="{day(one.day)}: {one.title}">{#if one.value}<b class="p-num">{one.label}</b>{/if}<span style:height="calc((100% - {week ? 40 : 74}px) * {most ? one.value / most : 0})"></span><i class="p-num" class:month={!week && (index === 0 || one.day.endsWith('-01'))}>{week ? shortDay(one.day) : Number(one.day.slice(8))}{#if !week && (index === 0 || one.day.endsWith('-01'))}<em>{shortDay(one.day).split(' ')[0]}</em>{/if}</i></div>
		{/each}
	</div>
</div>

<style>
	.days { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
	.bars { flex: 1; min-height: 180px; display: flex; align-items: stretch; gap: 0; overflow-x: auto; }
	.bar i { position: relative; align-self: stretch; flex: none; height: 36px; padding-top: 5px; border-top: 1px solid var(--maia-border); font-size: 11px; font-style: normal; line-height: 1.2; text-align: center; white-space: nowrap; color: var(--maia-muted); }
	.bar em { display: block; font-style: normal; color: var(--maia-ink); }
	.bars.upright .bar { min-width: 20px; }
	/* Every day has its figure over its bar and its date under it. The figure is on end when bars are narrower than it. */
	.bar b { flex: none; margin-bottom: 4px; font-size: 12px; font-weight: 600; line-height: 1; }
	.bars.upright b { font-size: 11px; writing-mode: vertical-rl; transform: rotate(180deg); }
	.bar { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
	.bar:hover { background: var(--p-hover); }
	.bar span { flex: 0 1 auto; display: block; width: calc(100% - 4px); max-width: 28px; border-radius: 3px 3px 0 0; background: var(--maia-accent); }
</style>
