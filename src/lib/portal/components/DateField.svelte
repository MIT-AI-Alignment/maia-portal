<script lang="ts">
	// The portal's date box: a button showing the date that opens a month in the site's own
	// menu style, in place of the browser's date picker. Value is YYYY-MM-DD.
	import { createEventDispatcher, tick } from 'svelte';
	import { dayKey } from '../format';

	export let value = '';
	export let min = '';
	export let max = '';
	export let label = 'Date';

	const dispatch = createEventDispatcher<{ change: string }>();
	const today = dayKey(new Date());
	let open = false;
	let button: HTMLButtonElement;
	let panel: HTMLDivElement;
	let place = '';
	let year = 0;
	let month = 0;

	const shown = (key: string) =>
		key ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(key + 'T00:00:00Z')) : 'Choose a date';
	$: first = new Date(Date.UTC(year, month, 1));
	$: title = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
	$: days = Array.from({ length: 42 }, (_, index) => {
		const date = new Date(Date.UTC(year, month, 1 - first.getUTCDay() + index));
		const key = date.toISOString().slice(0, 10);
		return { key, number: date.getUTCDate(), inMonth: date.getUTCMonth() === month, off: (!!min && key < min) || (!!max && key > max) };
	}).slice(0, first.getUTCDay() + new Date(Date.UTC(year, month + 1, 0)).getUTCDate() > 35 ? 42 : 35);
	$: monthKey = (delta: number) => new Date(Date.UTC(year, month + delta, 1)).toISOString().slice(0, 7);
	$: canBack = !min || monthKey(-1) >= min.slice(0, 7);
	$: canOn = !max || monthKey(1) <= max.slice(0, 7);

	async function show() {
		const start = value || (max && today > max ? max : today);
		year = Number(start.slice(0, 4));
		month = Number(start.slice(5, 7)) - 1;
		const box = button.getBoundingClientRect();
		const below = innerHeight - box.bottom;
		// Fixed to the viewport so cards cannot clip it; opens upward near the bottom edge.
		place = `left:${Math.min(box.left, innerWidth - 272)}px;` + (below < 320 && box.top > below ? `bottom:${innerHeight - box.top + 4}px` : `top:${box.bottom + 4}px`);
		open = true;
		await tick();
		(panel.querySelector<HTMLButtonElement>('.day.on, .day.today:not(:disabled)') ?? panel).focus();
	}
	function close(refocus = false) {
		if (!open) return;
		open = false;
		if (refocus) button.focus();
	}
	function step(delta: number) {
		const next = new Date(Date.UTC(year, month + delta, 1));
		year = next.getUTCFullYear();
		month = next.getUTCMonth();
	}
	function pick(key: string) {
		value = key;
		dispatch('change', key);
		close(true);
	}
	// Arrow keys move a day or a week, staying inside the allowed range.
	async function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') return close(true);
		const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
		const from = (document.activeElement as HTMLElement | null)?.dataset.day;
		if (!(event.key in moves) || !from) return;
		event.preventDefault();
		const next = new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10) + moves[event.key])).toISOString().slice(0, 10);
		if ((min && next < min) || (max && next > max)) return;
		if (next.slice(0, 7) !== monthKey(0)) step(next.slice(0, 7) > monthKey(0) ? 1 : -1);
		await tick();
		panel.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus();
	}
	// Moved to the portal root, since a card with a backdrop filter would trap a fixed child.
	function lift(node: HTMLElement) {
		(button.closest('.portal') ?? document.body).appendChild(node);
		return { destroy: () => node.remove() };
	}
	const outside = (event: Event) => {
		if (open && !panel?.contains(event.target as Node) && !button.contains(event.target as Node)) close();
	};
	const outsideScroll = (event: Event) => {
		if (!panel?.contains(event.target as Node)) close();
	};
</script>

<svelte:window on:pointerdown={outside} on:resize={() => close()} on:scroll|capture={outsideScroll} />

<button bind:this={button} type="button" class="p-input p-select date" aria-haspopup="dialog" aria-expanded={open} aria-label="{label}: {shown(value)}" on:click={() => (open ? close() : show())}>
	<span class="text" class:empty={!value}>{shown(value)}</span>
	<i class="fa-regular fa-calendar" aria-hidden="true"></i>
</button>
{#if open}
	<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
	<div class="p-menu picker" role="dialog" aria-label={label} use:lift bind:this={panel} style={place} tabindex="-1" on:keydown={keys}>
		<div class="bar">
			<strong>{title}</strong>
			<span>
				<button type="button" class="step" title="Previous month" aria-label="Previous month" disabled={!canBack} on:click={() => step(-1)}><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
				<button type="button" class="step" title="Next month" aria-label="Next month" disabled={!canOn} on:click={() => step(1)}><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
			</span>
		</div>
		<div class="grid head" aria-hidden="true">{#each ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as name}<span>{name}</span>{/each}</div>
		<div class="grid">
			{#each days as cell (cell.key)}
				<button type="button" class="day" data-day={cell.key} class:out={!cell.inMonth} class:today={cell.key === today} class:on={cell.key === value}
					disabled={cell.off} aria-pressed={cell.key === value} on:click={() => pick(cell.key)}>{cell.number}</button>
			{/each}
		</div>
		{#if (!min || today >= min) && (!max || today <= max) && value !== today}
			<button type="button" class="p-btn small quiet jump" title="Use today’s date" on:click={() => pick(today)}>Today</button>
		{/if}
	</div>
{/if}

<style>
	.date { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; cursor: pointer; }
	.date i { font-size: 13px; color: var(--maia-muted); }
	.empty { color: var(--maia-muted); }
	.picker { width: 260px; padding: 10px; gap: 6px; }
	.bar { display: flex; align-items: center; justify-content: space-between; padding: 0 2px 4px; }
	.bar strong { font-size: 14px; font-weight: 600; }
	.step { width: 28px; height: 28px; border-radius: var(--p-radius); color: var(--maia-muted); font-size: 11px; }
	.step:hover:not(:disabled) { background: var(--p-hover); color: var(--maia-ink); }
	.step:disabled { opacity: 0.35; cursor: default; }
	.grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
	.head span { text-align: center; font-size: 11px; color: var(--maia-muted); padding-bottom: 2px; }
	.day { height: 32px; border-radius: var(--p-radius); font-size: 13px; font-variant-numeric: tabular-nums; color: var(--maia-ink); transition: background-color 120ms ease, color 120ms ease; }
	.day:hover:not(:disabled) { background: var(--p-hover); }
	.day.out { color: var(--maia-muted); }
	.day.today { box-shadow: inset 0 0 0 1px var(--maia-accent); }
	.day.on { background: var(--maia-accent); color: #fff; font-weight: 600; }
	:global(.dark) .day.on { color: #14121a; }
	.day:disabled { opacity: 0.3; cursor: default; }
	.jump { align-self: flex-end; margin-top: 2px; }
</style>
