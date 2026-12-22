<script lang="ts">
	// The heart on a project update, an event, a forum post or logged work: how many people hearted it, and who on hover. Pressing it adds or
	// takes back yours.
	import { db, heart, heartPulse, me, peopleById } from '../store';
	import type { Project, Pulse } from '../model';

	/** A project update, or `on`: `event:<id>`, `post:<id>`, `question:<id>` or `log:<project>/<entry>`. */
	export let project: Project | undefined = undefined;
	export let item: Pulse | undefined = undefined;
	export let on = '';

	$: hearts = (item ? item.hearts : $db.hearts?.[on]) ?? [];
	$: what = item ? 'update' : on.startsWith('post:') ? 'post' : on.startsWith('question:') ? 'question' : on.startsWith('log:') ? 'work' : 'event';
	const press = () => (project && item ? heartPulse(project.id, item.due) : heart(on));
	$: mine = !!$me && hearts.includes($me.id);
	$: names = hearts.map(id => (id === $me?.id ? 'You' : $peopleById.get(id)?.name ?? 'Someone')).sort((a, b) => Number(b === 'You') - Number(a === 'You') || a.localeCompare(b));
</script>

{#if item || $db.hearts}
<button type="button" class="heart" aria-pressed={mine} aria-label="Heart this {what}{hearts.length ? `, ${hearts.length} so far` : ''}" title={names.length ? names.join(', ') : `Heart this ${what}`} on:click={press}>
	<i class="{mine ? 'fa-solid' : 'fa-regular'} fa-heart" aria-hidden="true"></i>{#if hearts.length}<span class="p-num">{hearts.length}</span>{/if}
</button>
{/if}

<style>
	.heart { position: relative; display: inline-flex; align-items: center; gap: 5px; font-size: 13px; line-height: 1; color: var(--maia-accent); }
	/* A finger-sized target without a taller row. */
	.heart::after { content: ''; position: absolute; inset: -10px -8px; }
	.heart:hover i { scale: 1.12; }
	.heart i { transition: scale 160ms ease; }
	.heart:active i { scale: 1.25; }
	@media (prefers-reduced-motion: reduce) { .heart i { transition: none; } }
</style>
