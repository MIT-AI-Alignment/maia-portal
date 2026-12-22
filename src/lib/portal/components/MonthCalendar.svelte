<script lang="ts">
	import type { PortalEvent } from '../model';
	import { dayKey, time } from '../format';

	export let events: PortalEvent[];
	/** Selected day as YYYY-MM-DD; bind to show that day's events elsewhere. */
	export let selected: string = dayKey(new Date());
	/** Event ids to draw as "you're going". */
	export let going: Set<string> = new Set();
	export let compact = false;

	const today = dayKey(new Date());
	let year = Number(today.slice(0, 4));
	let month = Number(today.slice(5, 7)) - 1;

	$: byDay = events.reduce((map, event) => {
		const key = dayKey(event.start);
		map.set(key, [...(map.get(key) ?? []), event]);
		return map;
	}, new Map<string, PortalEvent[]>());

	$: first = new Date(Date.UTC(year, month, 1));
	$: days = Array.from({ length: 42 }, (_, index) => {
		const date = new Date(Date.UTC(year, month, 1 - first.getUTCDay() + index));
		return { key: date.toISOString().slice(0, 10), number: date.getUTCDate(), inMonth: date.getUTCMonth() === month };
	}).slice(0, first.getUTCDay() + new Date(Date.UTC(year, month + 1, 0)).getUTCDate() > 35 ? 42 : 35);
	$: title = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);

	function step(delta: number) {
		const next = new Date(Date.UTC(year, month + delta, 1));
		year = next.getUTCFullYear();
		month = next.getUTCMonth();
	}
	function goToday() {
		year = Number(today.slice(0, 4));
		month = Number(today.slice(5, 7)) - 1;
		selected = today;
	}
</script>

<div class="cal" class:compact>
	<div class="p-row bar">
		<h2>{title}</h2>
		<div>
			<button title="Jump back to this month and today" type="button" class="p-btn small quiet" on:click={goToday}>Today</button>
			<button title="Previous month" type="button" class="p-btn small quiet" on:click={() => step(-1)} aria-label="Previous month"><i class="fa-solid fa-chevron-left"></i></button>
			<button title="Next month" type="button" class="p-btn small quiet" on:click={() => step(1)} aria-label="Next month"><i class="fa-solid fa-chevron-right"></i></button>
		</div>
	</div>
	<div class="grid head" aria-hidden="true">
		{#each ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as name}<span>{compact ? name[0] : name}</span>{/each}
	</div>
	<div class="grid">
		{#each days as cell (cell.key)}
			{@const list = byDay.get(cell.key) ?? []}
			<button
				type="button"
				class="cell"
				class:out={!cell.inMonth}
				class:today={cell.key === today}
				class:selected={cell.key === selected}
				aria-label="{cell.key}, {list.length} events"
				aria-pressed={cell.key === selected}
				on:click={() => (selected = cell.key)}
			>
				<span class="p-num number">{cell.number}</span>
				{#if compact}
					{#if list.length}<span class="dots">{#each list.slice(0, 3) as event}<i class:mine={going.has(event.id)}></i>{/each}</span>{/if}
				{:else}
					{#each list.slice(0, 3) as event}
						<span class="chip" class:mine={going.has(event.id)}>
							{#if time(event.start)}<span class="p-num">{time(event.start).replace(':00', '').replace(' ', '').toLowerCase()}</span>{/if}
							{event.title}
						</span>
					{/each}
					{#if list.length > 3}<span class="more">+{list.length - 3} more</span>{/if}
				{/if}
			</button>
		{/each}
	</div>
</div>

<style>
	.bar { padding: 12px 16px; }
	.grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
	/* Days are tiles with a little space between them, so no lines cross the month. */
	.grid { gap: 4px; padding: 0 10px; }
	.grid:not(.head) { padding-bottom: 10px; }
	.head span { padding: 6px 8px; font-size: 12px; font-weight: 600; color: var(--maia-muted); }
	.compact .head span { padding: 6px 0; text-align: center; }
	.cell {
		display: flex; flex-direction: column; gap: 2px; min-height: 92px; padding: 6px; text-align: left;
		border-radius: 6px; background: color-mix(in srgb, var(--maia-ink) 3%, transparent); overflow: hidden;
	}
	.cell:hover { background: var(--p-hover); }
	.cell.selected { background: color-mix(in srgb, var(--maia-accent) 10%, transparent); }
	.cell.out .number { color: var(--maia-muted); opacity: 0.55; }
	.number { font-size: 12px; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; border-radius: 5px; }
	.today .number { background: var(--maia-action); color: #fff; }
	.chip {
		font-size: 11.5px; line-height: 1.35; padding: 1px 5px; border-radius: 4px; white-space: nowrap; overflow: hidden;
		text-overflow: ellipsis; background: color-mix(in srgb, var(--maia-ink) 7%, transparent); color: var(--maia-ink);
	}
	.chip .p-num { color: var(--maia-muted); margin-right: 2px; font-size: 10.5px; }
	.chip.mine { background: var(--p-mark); }
	.more { font-size: 11px; color: var(--maia-muted); padding-left: 6px; }
	.compact .grid { gap: 2px; }
	.compact .cell { min-height: 40px; align-items: center; padding: 4px 0; background: transparent; }
	.dots { display: flex; gap: 3px; }
	.dots i { width: 5px; height: 5px; border-radius: 50%; background: var(--maia-muted); }
	.dots i.mine { background: var(--maia-accent); }
	@media (max-width: 700px) {
		.cal:not(.compact) .cell { min-height: 56px; }
		.cal:not(.compact) .chip { font-size: 0; width: 14px; height: 5px; padding: 0; border-radius: 2px; background: color-mix(in srgb, var(--maia-ink) 25%, transparent); }
		.cal:not(.compact) .chip.mine { background: var(--maia-accent); }
		.cal:not(.compact) .chip .p-num, .cal:not(.compact) .more { display: none; }
	}
</style>
