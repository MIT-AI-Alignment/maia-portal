<script lang="ts">
	// The heart on a project's Status: how many people hearted it, and who on hover. Pressing it adds or takes back yours.
	import { heartPulse, me, peopleById } from '../store';
	import type { Project, Pulse } from '../model';

	export let project: Project;
	export let item: Pulse;

	$: hearts = item.hearts ?? [];
	$: on = !!$me && hearts.includes($me.id);
	$: names = hearts.map(id => (id === $me?.id ? 'You' : $peopleById.get(id)?.name ?? 'Someone')).sort((a, b) => Number(b === 'You') - Number(a === 'You') || a.localeCompare(b));
</script>

<button type="button" class="heart" class:on aria-pressed={on} aria-label="Heart this status{hearts.length ? `, ${hearts.length} so far` : ''}" title={names.length ? names.join(', ') : 'Heart this status'} on:click={() => heartPulse(project.id, item.due)}>
	<i class="{on ? 'fa-solid' : 'fa-regular'} fa-heart" aria-hidden="true"></i>{#if hearts.length}<span class="p-num">{hearts.length}</span>{/if}
</button>

<style>
	.heart { position: relative; display: inline-flex; align-items: center; gap: 5px; font-size: 13px; line-height: 1; color: var(--maia-muted); transition: color 140ms ease; }
	/* A finger-sized target without a taller row. */
	.heart::after { content: ''; position: absolute; inset: -10px -8px; }
	.heart:hover, .heart.on { color: var(--maia-accent); }
	.heart i { transition: scale 160ms ease; }
	.heart:active i { scale: 1.25; }
	@media (prefers-reduced-motion: reduce) { .heart i { transition: none; } }
</style>
