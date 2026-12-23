<script lang="ts">
	import type { PortalEvent } from '../model';
	import { dayKey, longDay, monthShort, placeName, time } from '../format';

	export let events: PortalEvent[];
	/** Event ids to draw as "you're going". */
	export let going: Set<string> = new Set();
	/** The days being looked at, for the list under the calendar: a picked day, or the week or month shown.
	 * Null while that is the present one with no day picked, when the list is everything coming up. */
	export let range: { from: string; to: string } | null = null;

	const today = dayKey(new Date());
	const utc = (key: string) => new Date(key + 'T12:00:00Z');
	const plus = (key: string, days: number) => {
		const date = utc(key);
		date.setUTCDate(date.getUTCDate() + days);
		return date.toISOString().slice(0, 10);
	};
	const weekOf = (key: string) => plus(key, -utc(key).getUTCDay());
	const monthOf = (key: string, delta = 0) => {
		const date = utc(key);
		return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1, 12)).toISOString().slice(0, 10);
	};

	let view: 'week' | 'month' = 'week';
	/** A day in the week or month shown. */
	let at = today;
	let picked = '';

	$: from = view === 'week' ? weekOf(at) : monthOf(at);
	$: to = view === 'week' ? plus(from, 6) : plus(monthOf(at, 1), -1);
	$: range = picked ? { from: picked, to: picked } : from <= today && today <= to ? null : { from, to };
	$: days = Array.from({ length: view === 'week' ? 7 : utc(from).getUTCDay() + Number(to.slice(8)) > 35 ? 42 : 35 }, (_, index) => plus(weekOf(from), index));
	$: byDay = events.reduce((map, event) => {
		const key = dayKey(event.start);
		map.set(key, [...(map.get(key) ?? []), event]);
		return map;
	}, new Map<string, PortalEvent[]>());
	$: title = view === 'month'
		? new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(from))
		: `${monthShort(from)} ${Number(from.slice(8))} – ${from.slice(5, 7) === to.slice(5, 7) ? '' : monthShort(to) + ' '}${Number(to.slice(8))}`;
	$: most = view === 'week' ? 4 : 2;

	function step(delta: number) {
		picked = '';
		const next = view === 'week' ? plus(at, delta * 7) : monthOf(at, delta);
		// Back at the present week or month, today is the day to keep.
		at = (view === 'week' ? weekOf(next) === weekOf(today) : next === monthOf(today)) ? today : next;
	}
	function show(next: typeof view) {
		if (picked) at = picked;
		view = next;
	}
	/** Back to this week or month, with no day picked. */
	export function reset() {
		at = today;
		picked = '';
	}
	const hour = (event: PortalEvent) => time(event.start).replace(':00', '').replace(' ', '').toLowerCase();
	const about = (event: PortalEvent) => [event.title, [time(event.start), placeName(event.location)].filter(Boolean).join(', ')].filter(Boolean).join('\n');
</script>

<div class="cal {view}">
	<div class="bar">
		<h2>{title}</h2>
		<div class="nav">
			<button title="Go back to today" type="button" class="p-btn small quiet" on:click={reset}>Today</button>
			<button title="Previous {view}" type="button" class="p-btn small quiet" on:click={() => step(-1)} aria-label="Previous {view}"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
			<button title="Next {view}" type="button" class="p-btn small quiet" on:click={() => step(1)} aria-label="Next {view}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
		</div>
		<div class="views" role="group" aria-label="Calendar view">
			<button type="button" aria-pressed={view === 'week'} on:click={() => show('week')}>Week</button>
			<button type="button" aria-pressed={view === 'month'} on:click={() => show('month')}>Month</button>
		</div>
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
				class:out={view === 'month' && (key < from || key > to)}
				class:today={key === today}
				class:selected={key === picked}
				aria-label="{longDay(key)}, {list.length} event{list.length === 1 ? '' : 's'}"
				aria-pressed={key === picked}
				on:click={() => (picked = picked === key ? '' : key)}
			>
				<span class="p-num number">{Number(key.slice(8))}</span>
				{#each list.slice(0, most) as event (event.id)}
					<span class="chip" class:mine={going.has(event.id)} title={about(event)}>{#if hour(event)}<span class="p-num hour">{hour(event)}</span>{/if}<span class="what">{event.title}</span></span>
				{/each}
				{#if list.length > most}<span class="more">{list.length - most} more</span>{/if}
			</button>
		{/each}
	</div>
</div>

<style>
	.cal { container-type: inline-size; }
	.bar { display: flex; align-items: center; gap: 8px 12px; padding: 12px 10px 12px 16px; }
	.bar h2 { margin-right: auto; }
	.nav { display: flex; }
	.views { display: flex; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; }
	.views button { height: 28px; padding: 0 12px; font-size: 13px; color: var(--maia-muted); transition: background-color 140ms ease, color 140ms ease; }
	.views button:hover { color: var(--maia-ink); }
	.views button[aria-pressed='true'] { color: var(--maia-ink); font-weight: 600; background: var(--p-mark); }
	/* Days are tiles with a little space between them, so no lines cross the month. */
	.grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; padding: 0 10px; }
	.grid:not(.head) { padding-bottom: 10px; }
	.head span { padding: 0 8px 6px; font-size: 12px; font-weight: 600; color: var(--maia-muted); }
	.cell {
		display: flex; flex-direction: column; align-items: stretch; gap: 3px; min-height: 76px; padding: 5px; text-align: left;
		border-radius: 6px; background: color-mix(in srgb, var(--maia-ink) 3%, transparent); overflow: hidden;
		transition: background-color 140ms ease;
	}
	.week .cell { min-height: 112px; }
	.cell:hover { background: var(--p-hover); }
	.cell.selected { background: var(--p-mark); }
	.cell.out { opacity: 0.45; }
	.number { flex: none; font-size: 12px; width: 22px; height: 22px; display: inline-flex; align-items: center; padding-left: 3px; border-radius: 5px; }
	.today .number { justify-content: center; padding: 0; background: var(--maia-action); color: #fff; }
	.chip {
		display: block; padding: 2px 5px; border-radius: 4px; font-size: 11.5px; line-height: 1.35; color: var(--maia-ink);
		background: color-mix(in srgb, var(--maia-ink) 8%, transparent); overflow: hidden;
	}
	.chip.mine { background: var(--p-mark-strong); }
	.hour { color: var(--maia-muted); font-size: 11px; margin-right: 4px; }
	/* A week has room for whole titles, with the time on its own line. A month gives its room to the titles. */
	.week .hour { display: block; }
	.month .hour { display: none; }
	.what { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; overflow: hidden; overflow-wrap: break-word; }
	.month .what { -webkit-line-clamp: 2; line-clamp: 2; }
	.more { font-size: 11px; color: var(--maia-muted); padding-left: 5px; }
	/* On a phone each event is a dot; the list underneath has the words. */
	@container (max-width: 560px) {
		.bar { flex-wrap: wrap; }
		.grid { gap: 2px; padding: 0 8px; }
		.head span { padding: 0 0 4px; text-align: center; }
		.cell, .week .cell { flex-flow: row wrap; align-content: flex-start; justify-content: center; min-height: 44px; padding: 4px 0; background: transparent; }
		.cell .number { justify-content: center; margin: 0 8px; padding: 0; }
		.chip, .chip.mine { width: 6px; height: 6px; padding: 0; border-radius: 50%; background: var(--maia-muted); }
		.chip.mine { background: var(--maia-accent); }
		.chip *, .more { display: none; }
	}
</style>
