<script lang="ts">
	import type { PortalEvent } from '../model';
	import { dayKey, longDay, monthOf, placeName, plusDays, time, weekOf } from '../format';

	export let events: PortalEvent[];
	/** Event ids to draw as "you're going". */
	export let going: Set<string> = new Set();
	/** The day it opens on. */
	export let start = dayKey(new Date());
	/** How much the list beside the calendar shows. The month is always drawn; a week is marked in it. */
	export let view: 'week' | 'month' | 'all' = 'all';
	/** The days to list: a picked day, or the week or month. Null is everything. */
	export let range: { from: string; to: string } | null = null;

	const today = dayKey(new Date());
	const VIEWS = [['week', 'Week'], ['month', 'Month'], ['all', 'All']] as const;
	/** A day in the week or month shown. */
	let at = start;
	let picked = '';

	$: first = monthOf(at);
	$: last = plusDays(monthOf(at, 1), -1);
	$: week = weekOf(at);
	$: range = picked ? { from: picked, to: picked } : view === 'week' ? { from: week, to: plusDays(week, 6) } : view === 'month' ? { from: first, to: last } : null;
	// Six rows always, so the page does not jump from one month to the next.
	$: days = Array.from({ length: 42 }, (_, index) => plusDays(weekOf(first), index));
	$: byDay = events.reduce((map, event) => {
		const key = dayKey(event.start);
		map.set(key, [...(map.get(key) ?? []), event]);
		return map;
	}, new Map<string, PortalEvent[]>());
	$: title = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(first + 'T12:00:00Z'));
	$: unit = view === 'week' ? 'week' : 'month';

	function step(delta: number) {
		picked = '';
		const next = view === 'week' ? plusDays(at, delta * 7) : monthOf(at, delta);
		// Back at the present month, today is the day to keep.
		at = view !== 'week' && next === monthOf(today) ? today : next;
	}
	function show(next: typeof view) {
		picked = '';
		view = next;
	}
	function pick(key: string) {
		picked = picked === key ? '' : key;
		at = key;
	}
	function reset() {
		at = today;
		picked = '';
	}
	const about = (event: PortalEvent) => [event.title, [time(event.start), placeName(event.location)].filter(Boolean).join(', ')].filter(Boolean).join('\n');
</script>

<div class="views" role="group" aria-label="Events to list">
	{#each VIEWS as [key, label]}<button type="button" aria-pressed={view === key && !picked} on:click={() => show(key)}>{label}</button>{/each}
</div>
<div class="bar">
	<h2>{title}</h2>
	<button title="Go back to today" type="button" class="p-btn small quiet" on:click={reset}>Today</button>
	<button title="Previous {unit}" type="button" class="p-btn small quiet" on:click={() => step(-1)} aria-label="Previous {unit}"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
	<button title="Next {unit}" type="button" class="p-btn small quiet" on:click={() => step(1)} aria-label="Next {unit}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
</div>
<div class="grid head" aria-hidden="true">
	{#each ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as name}<span>{name}</span>{/each}
</div>
<div class="grid">
	{#each days as key (key)}
		{@const list = byDay.get(key) ?? []}
		<button
			type="button"
			class="cell"
			class:out={key < first || key > last}
			class:marked={view === 'week' && !picked && weekOf(key) === week}
			class:today={key === today}
			class:selected={key === picked}
			title={list.map(about).join('\n\n') || undefined}
			aria-label="{longDay(key)}, {list.length} event{list.length === 1 ? '' : 's'}"
			aria-pressed={key === picked}
			on:click={() => pick(key)}
		>
			<span class="p-num number">{Number(key.slice(8))}</span>
			<span class="dots">{#each list.slice(0, 3) as event (event.id)}<span class:mine={going.has(event.id)}></span>{/each}</span>
		</button>
	{/each}
</div>

<style>
	.views { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; margin: 12px 12px 0; padding: 2px; border: 1px solid var(--maia-border); border-radius: 6px; }
	.views button { height: 28px; border-radius: 4px; font-size: 13px; color: var(--maia-muted); transition: background-color 140ms ease, color 140ms ease; }
	.views button:hover { color: var(--maia-ink); }
	.views button[aria-pressed='true'] { color: var(--maia-ink); font-weight: 600; background: var(--p-mark); }
	.bar { display: flex; align-items: center; padding: 10px 8px 6px 18px; }
	.bar h2 { margin-right: auto; }
	.grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); row-gap: 2px; padding: 0 12px; }
	.grid:not(.head) { padding-bottom: 12px; }
	.head span { padding-bottom: 4px; font-size: 11.5px; text-align: center; color: var(--maia-muted); }
	.cell { display: flex; flex-direction: column; align-items: center; gap: 3px; height: 40px; padding-top: 4px; border-radius: 6px; transition: background-color 140ms ease; }
	.cell:hover { background: var(--p-hover); }
	/* The week listed is one band across the month. */
	.cell.marked { border-radius: 0; background: var(--p-mark); }
	.cell.marked:nth-child(7n + 1) { border-radius: 6px 0 0 6px; }
	.cell.marked:nth-child(7n) { border-radius: 0 6px 6px 0; }
	.cell.selected { background: var(--p-mark-strong); }
	.out .number, .out .dots { opacity: 0.4; }
	.number { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 22px; border-radius: 5px; font-size: 13px; }
	.today .number { background: var(--maia-action); color: #fff; opacity: 1; }
	.dots { display: flex; gap: 3px; height: 5px; }
	.dots span { width: 5px; height: 5px; border-radius: 50%; background: var(--maia-muted); }
	.dots .mine { background: var(--maia-accent); }
</style>
