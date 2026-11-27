<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	// A normal week, in half-hours. Pick where you would meet, then drag across the
	// times you are free; drag again over them to clear. It repeats every week and is
	// what the weekly pairing and the dinner tables are built from.
	import { db, me, setAvailability } from '$lib/portal/store';
	import { DAYS, DAY_NAMES, PLACES, TIMES, clock, encode, week, type Place } from '$lib/portal/pairing';

	const LONG: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
	const BRUSHES = Object.entries(PLACES) as [Place, string][];

	$: person = $me!;
	// While dragging, the page works on its own copy; the result is saved when the pointer lifts.
	let slots = new Map<string, Place>();
	let loaded = '';
	$: if (!drag && loaded !== (person.free ?? []).join()) {
		loaded = (person.free ?? []).join();
		slots = week(person.free);
	}

	let brush: Place = 'office';
	let drag: 'paint' | 'erase' | null = null;
	// A drag covers the whole rectangle from where it began to where the pointer is, so a
	// fast sweep cannot skip cells. `before` is the week as it was when the drag began.
	let anchor = '';
	let before = new Map<string, Place>();
	const position = (slot: string) => [DAYS.indexOf(slot.slice(0, 3) as (typeof DAYS)[number]), TIMES.indexOf(slot.slice(4))];
	function sweep(to: string) {
		const [[d1, t1], [d2, t2]] = [position(anchor), position(to)];
		const next = new Map(before);
		for (let d = Math.min(d1, d2); d <= Math.max(d1, d2); d += 1) {
			for (let t = Math.min(t1, t2); t <= Math.max(t1, t2); t += 1) {
				const slot = `${DAYS[d]}-${TIMES[t]}`;
				if (drag === 'paint') next.set(slot, brush);
				else next.delete(slot);
			}
		}
		slots = next;
	}
	function start(slot: string, event: PointerEvent) {
		// Released so the cells the pointer crosses next receive it.
		(event.target as Element).releasePointerCapture?.(event.pointerId);
		drag = slots.get(slot) === brush ? 'erase' : 'paint';
		anchor = slot;
		before = new Map(slots);
		sweep(slot);
	}
	// Touch does not fire "enter" on the cells it passes over, so the cell is found by position.
	function move(event: PointerEvent) {
		if (!drag) return;
		const slot = (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.dataset.slot;
		if (slot) sweep(slot);
	}
	function finish() {
		if (!drag) return;
		drag = null;
		setAvailability({ free: encode(slots) });
	}
	function toggle(slot: string) {
		drag = slots.get(slot) === brush ? 'erase' : 'paint';
		anchor = slot;
		before = new Map(slots);
		sweep(slot);
		finish();
	}
	function clear() {
		slots = new Map();
		setAvailability({ free: [] });
	}
	$: hours = slots.size / 2;
	$: count = (place: Place) => [...slots.values()].filter(value => value === place).length / 2;
</script>

<svelte:head><title>When you can meet | MAIA portal</title></svelte:head>
<svelte:window on:pointerup={finish} on:pointercancel={finish} />

<div class="p-page wide">
	<div class="p-head">
		<div>
			<p><a class="p-link" href="/portal/meet/">Meetups</a></p>
			<h1>When you can meet<PageHelp /></h1>
		</div>
		<a title="Go back to Meetups. Your times are already saved." class="p-btn primary" href="/portal/meet/">Done</a>
	</div>

	<div class="bar">
		<div class="brushes" role="radiogroup" aria-label="Where you would meet">
			{#each BRUSHES as [place, label]}
				<button type="button" role="radio" aria-checked={brush === place} class="brush {place}" class:on={brush === place} on:click={() => (brush = place)}>
					<span class="swatch"></span>{label}<span class="p-small p-muted">{count(place)} h</span>
				</button>
			{/each}
		</div>
		<span class="p-small p-muted">{hours ? `${hours} hours a week marked` : 'Nothing marked yet'}</span>
		<button title="Remove every time you marked as free" type="button" class="p-btn quiet" disabled={!slots.size} on:click={clear}>Clear all</button>
	</div>

	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="p-card grid" class:dragging={drag} on:pointermove={move}>
		<div class="corner"></div>
		{#each DAYS as day}<div class="day">{DAY_NAMES[day]}</div>{/each}
		{#each TIMES as time}
			<div class="time" class:hour={time.endsWith('00')}>{time.endsWith('00') ? clock(time) : ''}</div>
			{#each DAYS as day}
				{@const slot = `${day}-${time}`}
				{@const place = slots.get(slot)}
				<button
					type="button" class="cell {place ?? ''}" class:hour={time.endsWith('00')} data-slot={slot} aria-pressed={!!place}
					aria-label="{LONG[day]} {clock(time)}{place ? `, ${PLACES[place]}` : ''}"
					on:pointerdown|preventDefault={event => start(slot, event)} on:keydown={event => (event.key === 'Enter' || event.key === ' ') && (event.preventDefault(), toggle(slot))}
				></button>
			{/each}
		{/each}
	</div>
</div>

<style>
	.bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
	.brushes { display: flex; flex-wrap: wrap; gap: 8px; }
	.brush {
		display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border-radius: 8px;
		border: 1px solid var(--maia-border); font-weight: 600; font-size: 14px; transition: border-color 140ms ease, background-color 140ms ease;
	}
	.brush.on { border-color: var(--maia-accent); background: color-mix(in srgb, var(--maia-accent) 12%, transparent); }
	.swatch { width: 12px; height: 12px; border-radius: 3px; background: var(--fill); }
	.office { --fill: var(--maia-accent); }
	.campus { --fill: var(--p-ok); }
	.flexible { --fill: color-mix(in srgb, var(--maia-ink) 45%, transparent); }

	.grid {
		display: grid; grid-template-columns: 64px repeat(7, minmax(0, 1fr)); padding: 8px 12px 12px 0;
		user-select: none; -webkit-user-select: none; touch-action: none;
	}
	.grid.dragging { cursor: grabbing; }
	.day { padding: 6px 0 10px; text-align: center; font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	.time { position: relative; height: 22px; padding-right: 10px; text-align: right; font-size: 12px; color: var(--maia-muted); }
	.time.hour { top: -8px; }
	.cell {
		height: 22px; border-left: 1px solid var(--maia-border); border-top: 1px dashed color-mix(in srgb, var(--maia-border) 55%, transparent);
		border-radius: 0; cursor: pointer; transition: background-color 90ms ease;
	}
	.cell.hour { border-top: 1px solid var(--maia-border); }
	.cell:hover { background: var(--p-hover); }
	.cell.office, .cell.campus, .cell.flexible { background: var(--fill); border-top-color: transparent; }
	.cell.office, .cell.campus { opacity: 0.88; }
	.cell:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: -2px; }
	@media (max-width: 700px) {
		.grid { grid-template-columns: 44px repeat(7, minmax(0, 1fr)); }
		.time { font-size: 10px; padding-right: 4px; }
	}
</style>
