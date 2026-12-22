<script lang="ts">
	// The heart on a project update, an event or a forum post: how many people hearted it, and who on hover. Pressing it adds or
	// takes back yours.
	import { db, heart, heartPulse, me, peopleById } from '../store';
	import type { Project, Pulse } from '../model';

	/** A project update, or `on`: `event:<id>`, `post:<id>` or `question:<id>`. */
	export let project: Project | undefined = undefined;
	export let item: Pulse | undefined = undefined;
	export let on = '';

	$: hearts = (item ? item.hearts : $db.hearts?.[on]) ?? [];
	$: what = item ? 'update' : on.startsWith('post:') ? 'post' : on.startsWith('question:') ? 'question' : 'event';
	const press = () => (project && item ? heartPulse(project.id, item.due) : heart(on));
	$: mine = !!$me && hearts.includes($me.id);
	$: names = hearts.map(id => (id === $me?.id ? 'You' : $peopleById.get(id)?.name ?? 'Someone')).sort((a, b) => Number(b === 'You') - Number(a === 'You') || a.localeCompare(b));
</script>

<button type="button" class="heart" class:on={mine} aria-pressed={mine} aria-label="Heart this {what}{hearts.length ? `, ${hearts.length} so far` : ''}" title={names.length ? names.join(', ') : `Heart this ${what}`} on:click={press}>
	<i class="{mine ? 'fa-solid' : 'fa-regular'} fa-heart" aria-hidden="true"></i>{#if hearts.length}<span class="p-num">{hearts.length}</span>{/if}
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
