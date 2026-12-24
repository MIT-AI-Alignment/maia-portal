<script lang="ts">
	// Logbook entries from any number of projects, set like a ledger: the date, who did
	// what and on which project, and the hours down the right.
	import Heart from './Heart.svelte';
	import Who from './Who.svelte';
	import { db, me } from '../store';
	import { runsAisf } from '../aisf';
	import { shortDay } from '../format';
	import { heartOf } from '../projects';
	import type { LogEntry, Project } from '../model';

	export let entries: (LogEntry & { project: Project })[];
	/** Leave the name off when every entry is the same person's. */
	export let named = true;
	/** Whether hours are given. */
	export let timed = true;
	export let step = 40;

	let shown = step;
	$: codes = new Set($db.cohorts.map(c => c.id));
	$: follows = !!$me && runsAisf($db, $me);
	// A cohort code in an entry links to that cohort, for people who can open it.
	$: words = (text: string) => text.split(/\b([A-Z]\d{2})\b/).map(part => ({ text: part, cohort: follows && codes.has(part) }));
	$: list = entries.slice(0, shown);
	// A date from another year carries the year, and the date column widens to hold it.
	$: dates = list.some(item => shortDay(item.date).includes(',')) ? '6.6em' : '3.8em';
</script>

<ul class="ledger" style:--dates={dates}>
	{#each list as item, index (item.project.id + item.id)}
		<li style:--i={Math.min(index, 14)} class:note={!!item.status}>
			<span class="when">{shortDay(item.date)}</span>
			<span class="what">{#if named}<Who id={item.authorId} /> {/if}{#each words(item.text) as part}{#if part.cohort}<a class="p-link" href="/portal/aisf/?view=attendance&cohort={part.text}" title="This cohort’s attendance">{part.text}</a>{:else}{part.text}{/if}{/each}
				<a class="where" href="/portal/projects/{item.project.id}/" title="Open this project"><i class={item.project.icon} aria-hidden="true"></i>{item.project.name}</a></span>
			{#if !item.status}<Heart on={heartOf(item.project, item)} />{/if}
			{#if timed}<span class="hours" title="Hours logged">{item.status ? '' : `${item.hours} h`}</span>{/if}
		</li>
	{:else}
		<li class="p-muted none">Nothing logged.</li>
	{/each}
</ul>
{#if entries.length > list.length}
	<div class="p-pad more"><button title="Show older entries" type="button" class="p-btn small" on:click={() => (shown += step * 2)}>Show more</button><span class="p-small p-muted">{list.length} of {entries.length}</span></div>
{/if}

<style>
	.ledger { list-style: none; margin: 0; padding: 12px 16px 14px; font-size: 15px; line-height: 1.5; color: color-mix(in srgb, var(--maia-ink) 72%, transparent); display: flex; flex-direction: column; gap: 9px; }
	.ledger li { display: flex; align-items: center; gap: 12px; animation: rise 320ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards; animation-delay: calc(var(--i) * 18ms); }
	.when { flex: none; width: var(--dates); font-size: 13px; font-weight: 600; color: var(--maia-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.what { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.where { margin-left: 8px; font-size: 13px; color: var(--maia-muted); white-space: nowrap; }
	.where i { font-size: 11px; margin-right: 5px; color: var(--maia-accent); }
	.where:hover { color: var(--maia-ink); }
	.hours { flex: none; min-width: 3em; text-align: right; font-variant-numeric: tabular-nums; color: var(--maia-ink); white-space: nowrap; }
	.none { display: block; }
	.note .what { color: var(--maia-muted); }
	.more { display: flex; align-items: center; gap: 12px; }
	@keyframes rise { from { opacity: 0; translate: 0 4px; } }
	@media (prefers-reduced-motion: reduce) { .ledger li { animation: none; } }
</style>
