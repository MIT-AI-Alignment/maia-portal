<script lang="ts">
	// An event with no date yet (undated.ts), laid out as EventRow lays out the rest.
	import { dayKey, monthShort } from '../format';
	import { addsForAll } from '../events';
	import { editing } from '../eventEdit';
	import { me } from '../store';
	import type { Undated } from '../undated';

	export let item: Undated;
	$: details = [item.when && `${item.when} (TBA)`, ...item.notes].filter(Boolean);
</script>

<div class="fit"><div class="event">
	<div class="date" aria-hidden="true">{#if item.from}<span>{monthShort(item.from)}</span>{/if}<strong>TBA</strong></div>
	<div class="body">
		<div class="title">{item.title}</div>
		{#if details.length}<div class="p-small p-muted">{details.join(', ')}</div>{/if}
	</div>
	{#if $me && addsForAll($me)}<button type="button" class="pen" aria-label="Set the date of {item.title}" title="Set the date. It opens Add event with the name filled in." on:click={() => editing.set({ title: item.title, day: item.from ?? dayKey(new Date()), audience: item.audience })}><i class="fa-solid fa-pen" aria-hidden="true"></i></button>{/if}
</div></div>

<style>
	.event { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
	.date { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.15; color: var(--maia-muted); }
	.date span { font-size: 12px; }
	.date strong { font-size: 18px; font-weight: 600; color: var(--maia-ink); }
	.fit { container-type: inline-size; }
	@container (max-width: 480px) { .event { grid-template-columns: 44px minmax(0, 1fr) auto; } }
	.title { font-weight: 600; text-wrap: balance; }
	.pen { width: 26px; height: 26px; border-radius: var(--p-radius); font-size: 12px; color: var(--maia-muted); opacity: 0; transition: opacity 140ms ease, background-color 140ms ease, color 140ms ease; }
	.event:hover .pen, .pen:focus-visible { opacity: 1; }
	.pen:hover { background: var(--p-hover); color: var(--maia-ink); }
	@media (hover: none) { .pen { opacity: 1; } }
</style>
