<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	// A normal week, in half-hours. Pick where you would meet, then drag across the times you are
	// free; start a drag on a time already marked that way to clear instead. It repeats every week
	// and is what the weekly pairing and the dinner tables are built from.
	import { me, setAvailability } from '$lib/portal/store';
	import { confirm } from '$lib/portal/confirm';
	import { DAYS, PLACES, TIMES, clock, encode, week, type Place } from '$lib/portal/pairing';

	const LONG: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
	const SHORT: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
	const BRUSHES = Object.entries(PLACES) as [Place, string][];
	const D = DAYS.length;
	const T = TIMES.length;
	// One cell per day and half-hour, in reading order: index = time * D + day.
	const at = (day: number, time: number) => time * D + day;
	const slotOf = (i: number) => `${DAYS[i % D]}-${TIMES[Math.floor(i / D)]}`;
	/** The half-hour after a start time, as "1430" → "1500". */
	const after = (hhmm: string) => { const m = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2)) + 30; return `${String(Math.floor(m / 60)).padStart(2, '0')}${m % 60 ? '30' : '00'}`; };
	const span = (from: string, to: string) => {
		const [a, b] = [clock(from), clock(after(to))];
		// "2 – 4:30 pm" rather than "2 pm – 4:30 pm" when both are on the same side of noon.
		return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} to ${b}` : `${a} to ${b}`;
	};

	$: person = $me!;
	let cells: (Place | null)[] = Array(D * T).fill(null);
	let loaded = '';
	// What is saved, unless a drag is under way (then the page keeps its own copy until the pointer lifts).
	$: if (!drag && loaded !== (person.free ?? []).join()) {
		loaded = (person.free ?? []).join();
		const saved = week(person.free);
		cells = Array.from({ length: D * T }, (_, i) => saved.get(slotOf(i)) ?? null);
	}
	const save = () => {
		const map = new Map<string, Place>();
		cells.forEach((place, i) => place && map.set(slotOf(i), place));
		const free = encode(map);
		loaded = free.join();
		setAvailability({ free });
	};

	let brush: Place = 'office';
	let gridEl: HTMLDivElement;
	// A drag paints (or clears) the whole rectangle from where it began to the cell under the pointer,
	// so a fast sweep cannot skip cells. `before` is the week as it was when the drag began.
	type Drag = { id: number; mode: 'paint' | 'erase'; from: [number, number]; to: [number, number]; before: (Place | null)[]; box: DOMRect; colW: number; rowH: number };
	let drag: Drag | null = null;
	let hover = -1;
	let frame = 0;
	let pending: PointerEvent | null = null;

	// The cell under a point, from the grid's geometry; outside the grid it is the nearest cell.
	function cellAt(x: number, y: number, d: Drag): [number, number] {
		const day = Math.min(D - 1, Math.max(0, Math.floor((x - d.box.left) / d.colW)));
		const time = Math.min(T - 1, Math.max(0, Math.floor((y - d.box.top) / d.rowH)));
		return [day, time];
	}
	function measure() {
		const first = gridEl.querySelector<HTMLElement>('[data-i="0"]')!.getBoundingClientRect();
		const last = gridEl.querySelector<HTMLElement>(`[data-i="${D * T - 1}"]`)!.getBoundingClientRect();
		const box = new DOMRect(first.left, first.top, last.right - first.left, last.bottom - first.top);
		return { box, colW: box.width / D, rowH: box.height / T };
	}
	function sweep() {
		if (!drag) return;
		const [d1, t1] = drag.from, [d2, t2] = drag.to;
		const next = drag.before.slice();
		for (let d = Math.min(d1, d2); d <= Math.max(d1, d2); d += 1)
			for (let t = Math.min(t1, t2); t <= Math.max(t1, t2); t += 1) next[at(d, t)] = drag.mode === 'paint' ? brush : null;
		cells = next;
	}
	function down(event: PointerEvent) {
		// Only the main button, and only one finger at a time.
		if (drag || (event.pointerType === 'mouse' && event.button !== 0) || !event.isPrimary) return;
		const i = Number((event.target as HTMLElement).dataset.i);
		if (Number.isNaN(i)) return;
		event.preventDefault();
		gridEl.setPointerCapture(event.pointerId);
		const geometry = measure();
		const from: [number, number] = [i % D, Math.floor(i / D)];
		drag = { id: event.pointerId, mode: cells[i] === brush ? 'erase' : 'paint', from, to: from, before: cells.slice(), ...geometry };
		sweep();
	}
	// Moves are handled once a frame, and only when the pointer reaches a new cell.
	function moved(event: PointerEvent) {
		if (drag && event.pointerId !== drag.id) return;
		pending = event;
		if (!frame) frame = requestAnimationFrame(() => {
			frame = 0;
			const e = pending!;
			if (drag) {
				const to = cellAt(e.clientX, e.clientY, drag);
				hover = at(...to);
				if (to[0] !== drag.to[0] || to[1] !== drag.to[1]) { drag.to = to; sweep(); }
			} else {
				const i = Number((e.target as HTMLElement).dataset?.i);
				hover = Number.isNaN(i) ? -1 : i;
			}
		});
	}
	function up(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.id) return;
		const changed = cells.some((place, i) => place !== drag!.before[i]);
		drag = null;
		if (changed) save();
	}
	// Esc while dragging puts the week back as it was.
	function cancel() {
		if (!drag) return;
		cells = drag.before;
		drag = null;
	}
	function keys(event: KeyboardEvent) {
		const i = Number((event.target as HTMLElement).dataset.i);
		if (Number.isNaN(i)) return;
		const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -D, ArrowDown: D };
		if (event.key in moves) {
			const j = i + moves[event.key];
			const sameRow = event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? Math.floor(j / D) === Math.floor(i / D) : true;
			if (j >= 0 && j < D * T && sameRow) { event.preventDefault(); gridEl.querySelector<HTMLElement>(`[data-i="${j}"]`)?.focus(); hover = j; }
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			cells[i] = cells[i] === brush ? null : brush;
			save();
		}
	}
	// Importing a calendar: its regular commitments are found on this device, then taken out of the
	// times marked free, or everything around them is marked free.
	let importing = false;
	let address = '';
	let busy: Set<string> | null = null;
	let importError = '';
	let reading = false;
	async function read(calendar: Promise<string>) {
		importError = '';
		busy = null;
		reading = true;
		try {
			const { busySlots } = await import('$lib/portal/busy');
			busy = busySlots(await calendar);
		} catch (problem) {
			importError = (problem as { shown?: string })?.shown || 'That could not be read as a calendar.';
		}
		reading = false;
	}
	const fromFile = (event: Event) => {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (file) read(file.text());
	};
	const fromAddress = () => read(fetch('/portal/api/calendar/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) })
		.then(async response => {
			if (!response.ok) throw { shown: (await response.json().catch(() => null))?.message };
			return response.text();
		}));
	$: clash = busy ? cells.filter((place, i) => place && busy!.has(slotOf(i))).length / 2 : 0;
	function apply(fill: boolean) {
		cells = cells.map((place, i) => (busy!.has(slotOf(i)) ? null : fill ? (place ?? brush) : place));
		save();
		importing = false;
		busy = null;
		address = '';
	}

	async function clear() {
		if (!(await confirm({ title: 'Clear every time?', text: 'This removes all the times you marked as free.', yes: 'Clear all', danger: true }))) return;
		cells = Array(D * T).fill(null);
		save();
	}

	// Marked times read as blocks: a cell knows whether the cells above and below it are the same place.
	$: same = (i: number, j: number) => j >= 0 && j < D * T && cells[i] !== null && cells[j] === cells[i];
	// Each block's hours, shown on its first cell when the block is at least an hour long.
	$: labels = cells.map((place, i) => {
		if (!place || same(i, i - D)) return '';
		let end = i;
		while (same(end, end + D)) end += D;
		return end - i >= D ? span(TIMES[Math.floor(i / D)], TIMES[Math.floor(end / D)]) : '';
	});
	$: hoverDay = hover >= 0 ? hover % D : -1;
	$: hoverTime = hover >= 0 ? Math.floor(hover / D) : -1;
	// The rectangle being dragged, in words, for the label beside the pointer.
	$: range = drag ? (() => {
		const [d1, t1] = drag.from, [d2, t2] = drag.to;
		const [da, db] = [Math.min(d1, d2), Math.max(d1, d2)];
		const days = da === db ? SHORT[DAYS[da]] : `${SHORT[DAYS[da]]} to ${SHORT[DAYS[db]]}`;
		return `${drag.mode === 'erase' ? 'Clear ' : ''}${days}, ${span(TIMES[Math.min(t1, t2)], TIMES[Math.max(t1, t2)])}`;
	})() : '';
	$: chip = drag ? `left:${(drag.to[0] + 0.5) * drag.colW}px;top:${(drag.to[1] + (drag.to[1] >= drag.from[1] ? 1 : 0)) * drag.rowH}px` : '';
	$: inSweep = (i: number) => {
		if (!drag) return false;
		const [d, t] = [i % D, Math.floor(i / D)];
		return d >= Math.min(drag.from[0], drag.to[0]) && d <= Math.max(drag.from[0], drag.to[0]) && t >= Math.min(drag.from[1], drag.to[1]) && t <= Math.max(drag.from[1], drag.to[1]);
	};
	$: hours = cells.filter(Boolean).length / 2;
	$: count = (place: Place) => cells.filter(value => value === place).length / 2;
</script>

<svelte:head><title>When you can meet | MAIA portal</title></svelte:head>
<svelte:window on:keydown={event => event.key === 'Escape' && cancel()} on:blur={cancel} />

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
		<span class="p-small p-muted">{hours ? `${hours} ${hours === 1 ? 'hour' : 'hours'} a week marked` : 'Drag across the times you are free'}</span>
		<span class="tools">
			<button title="Fill in your times around what is on your own calendar" type="button" class="p-btn" aria-expanded={importing} on:click={() => (importing = !importing)}>Import a calendar</button>
			<button title="Remove every time you marked as free" type="button" class="p-btn quiet" disabled={!hours} on:click={clear}>Clear all</button>
		</span>
	</div>

	{#if importing}
		<section class="p-card import">
			<header><h2>Import a calendar</h2><button title="Close without changing your times" type="button" class="p-btn small quiet" on:click={() => ((importing = false), (busy = null))}>Cancel</button></header>
			<div class="p-pad p-stack">
				<p class="p-small p-muted">Only what repeats over the next four weeks counts as busy. Your calendar is read to find those times and is not saved.</p>
				<div class="ways">
					<form class="p-field" on:submit|preventDefault={fromAddress}>
						<span>iCal address of a Google, Outlook or iCloud calendar</span>
						<div class="line">
							<input class="p-input" type="url" bind:value={address} required aria-label="iCal address" />
							<button title="Read this calendar" type="submit" class="p-btn" disabled={reading}>Read</button>
						</div>
					</form>
					<label class="p-field">
						<span>Or a calendar file (.ics)</span>
						<input class="p-input file" type="file" accept=".ics,text/calendar" on:change={fromFile} />
					</label>
				</div>
				{#if importError}<p class="p-error" role="alert">{importError}</p>{/if}
				{#if busy}
					<div class="found">
						<p>{busy.size ? `${busy.size / 2} busy hours a week found${clash ? `, ${clash} of them in times you marked free` : ''}.` : 'Nothing that repeats between 8 am and 10 pm was found.'}</p>
						{#if busy.size}
							<div class="line">
								<button title="Mark every time you are not busy as free, at the place picked above, and clear the busy times" type="button" class="p-btn primary" on:click={() => apply(true)}>Mark the rest free</button>
								<button title="Keep the times you marked, minus the ones your calendar has taken" type="button" class="p-btn" disabled={!clash} on:click={() => apply(false)}>Only clear busy times</button>
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</section>
	{/if}

	<div class="p-card frame">
		<div class="days" aria-hidden="true">
			<span></span>
			{#each DAYS as day, d}<span class:lit={d === hoverDay}>{SHORT[day]}</span>{/each}
		</div>
		<div class="body">
			<div class="times" aria-hidden="true">
				{#each TIMES as time, t}<span class:lit={t === hoverTime}>{time.endsWith('00') ? clock(time) : ''}</span>{/each}
			</div>
			<!-- svelte-ignore a11y-no-static-element-interactions -->
			<div class="grid" class:dragging={drag} class:erasing={drag?.mode === 'erase'} bind:this={gridEl}
				on:pointerdown={down} on:pointermove={moved} on:pointerup={up} on:pointercancel={cancel} on:lostpointercapture={up}
				on:pointerleave={() => !drag && (hover = -1)}>
				{#each cells as place, i (i)}
					<button
						type="button" data-i={i} tabindex={i === 0 ? 0 : -1}
						class="cell {place ?? ''}" class:hour={Math.floor(i / D) % 2 === 0} class:joinUp={same(i, i - D)} class:joinDown={same(i, i + D)}
						class:sweep={inSweep(i)} class:lit={i === hover}
						aria-pressed={!!place} aria-label="{LONG[DAYS[i % D]]} {clock(TIMES[Math.floor(i / D)])}{place ? `, ${PLACES[place]}` : ''}"
						on:keydown={keys}
					>{#if labels[i]}<span class="label">{labels[i]}</span>{/if}</button>
				{/each}
				{#if drag}<span class="chip" style={chip}>{range}</span>{/if}
			</div>
		</div>
	</div>
	<p class="p-small p-muted hint">Drag to mark, or start on a marked time to clear. Esc cancels a drag. Arrow keys and Enter work too.</p>
</div>

<style>
	.tools { display: inline-flex; gap: 8px; }
	.import { margin-bottom: 16px; max-width: 760px; }
	.import p { margin: 0; }
	.ways { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 16px; align-items: end; }
	.line { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
	.line .p-input { flex: 1; min-width: 0; }
	.file { padding: 3px 6px; }
	.found { display: flex; flex-direction: column; gap: 10px; padding-top: 12px; border-top: 1px solid var(--maia-border); }
	@media (max-width: 700px) { .ways { grid-template-columns: minmax(0, 1fr); } }

	.bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
	.brushes { display: flex; flex-wrap: wrap; gap: 8px; }
	.brush {
		display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border-radius: 8px;
		border: 1px solid var(--maia-border); font-weight: 600; font-size: 14px; transition: border-color 140ms ease, background-color 140ms ease;
	}
	.brush:hover { border-color: color-mix(in srgb, var(--fill) 60%, var(--maia-border)); }
	.brush.on { border-color: var(--fill); background: color-mix(in srgb, var(--fill) 14%, transparent); }
	.swatch { width: 12px; height: 12px; border-radius: 3px; background: var(--fill); }
	.office { --fill: var(--maia-accent); }
	.campus { --fill: var(--p-ok); }
	.flexible { --fill: color-mix(in srgb, var(--maia-ink) 50%, transparent); }

	.frame { padding: 8px 14px 14px 0; }
	.days { display: grid; grid-template-columns: 64px repeat(7, minmax(0, 1fr)); }
	.days span { padding: 6px 0 10px; text-align: center; font-size: 13px; font-weight: 600; color: var(--maia-muted); transition: color 120ms ease; }
	.body { display: grid; grid-template-columns: 64px minmax(0, 1fr); }
	.times { display: grid; grid-template-rows: repeat(28, 22px); }
	.times span { position: relative; top: -8px; padding-right: 10px; text-align: right; font-size: 12px; color: var(--maia-muted); transition: color 120ms ease; }
	.lit { color: var(--maia-ink) !important; }

	.grid {
		position: relative; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-template-rows: repeat(28, 22px);
		user-select: none; -webkit-user-select: none; touch-action: none; cursor: cell;
		border-right: 1px solid var(--maia-border); border-bottom: 1px solid var(--maia-border);
	}
	.cell {
		position: relative; min-width: 0; border-left: 1px solid var(--maia-border);
		border-top: 1px dashed color-mix(in srgb, var(--maia-border) 55%, transparent); border-radius: 0; cursor: inherit;
		transition: background-color 100ms ease, border-radius 120ms ease;
	}
	.cell.hour { border-top: 1px solid var(--maia-border); }
	.cell.lit:not(.office, .campus, .flexible) { background: var(--p-hover); }
	.cell:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: -2px; z-index: 2; }
	/* Marked times: soft fills that join into rounded blocks, inset from the lines so each day reads as a column. */
	.cell.office, .cell.campus, .cell.flexible { border-top-color: transparent; }
	.cell.office::before, .cell.campus::before, .cell.flexible::before {
		content: ''; position: absolute; inset: 1px 3px; border-radius: 6px;
		/* Solid (mixed with the card), so where cells join the fills overlap without a seam. */
		background: color-mix(in srgb, var(--fill) 30%, var(--maia-card)); border: 1px solid color-mix(in srgb, var(--fill) 70%, var(--maia-card));
		transition: border-radius 120ms ease, background-color 120ms ease;
	}
	.cell.joinUp::before { top: -1px; border-top-left-radius: 0; border-top-right-radius: 0; border-top-color: transparent; }
	.cell.joinDown::before { bottom: -1px; border-bottom-left-radius: 0; border-bottom-right-radius: 0; border-bottom-color: transparent; }
	.cell.lit::before { background: color-mix(in srgb, var(--fill) 42%, var(--maia-card)); }
	.label {
		position: absolute; z-index: 1; top: 4px; left: 9px; right: 6px; font-size: 11px; font-weight: 600; line-height: 1.2;
		color: var(--maia-ink); text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;
	}
	/* The rectangle being dragged: outlined, and dimmed when it will clear. */
	.cell.sweep { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--maia-accent) 55%, transparent); }
	.erasing .cell.sweep::before { background: color-mix(in srgb, var(--fill) 10%, var(--maia-card)); border-style: dashed; }
	.erasing .cell.sweep { background: color-mix(in srgb, var(--p-bad) 8%, transparent); }
	.grid.dragging { cursor: crosshair; }
	.chip {
		position: absolute; z-index: 5; transform: translate(-50%, 6px); padding: 4px 9px; border-radius: 6px; white-space: nowrap; pointer-events: none;
		font-size: 12px; font-weight: 600; color: var(--maia-ink); background: var(--maia-card); border: 1px solid var(--maia-border);
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
	}
	.hint { margin: 10px 0 0; }
	@media (max-width: 700px) {
		.body { grid-template-columns: 40px minmax(0, 1fr); }
		.days { grid-template-columns: 40px repeat(7, minmax(0, 1fr)); }
		.times span { font-size: 10px; padding-right: 4px; }
		.label { display: none; }
	}
	@media (prefers-reduced-motion: reduce) { .cell, .cell::before { transition: none; } }
</style>
