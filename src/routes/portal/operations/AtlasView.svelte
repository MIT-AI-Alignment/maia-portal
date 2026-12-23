<script lang="ts">
	// Admin > Atlas: what people ask Atlas and what each prompt costs in Claude API fees (lib/portal/atlasUsage.ts).
	import { onMount, tick } from 'svelte';
	import { page } from '$app/stores';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { me, peopleById } from '$lib/portal/store';
	import { isExample } from '$lib/portal/model';
	import { ago, day, shortDay, time } from '$lib/portal/format';
	import { byDay, byPerson, examples, spent, totals, type Usage } from '$lib/portal/atlasUsage';

	// With no server, or in an example account, made-up prompts stand in.
	$: pretend = !$page.data.portal || isExample($me!.id);
	let rows: Usage[] = [];
	let state: 'reading' | 'ready' | 'failed' = 'reading';
	async function read() {
		state = 'reading';
		if (pretend) rows = examples();
		else {
			const response = await fetch('/portal/api/atlas-usage/').catch(() => null);
			if (!response?.ok) return void (state = 'failed');
			rows = ((await response.json()) as { rows: Usage[] }).rows;
		}
		state = 'ready';
	}
	onMount(read);

	const SPANS = [{ value: 7, label: 'Last 7 days' }, { value: 30, label: 'Last 30 days' }, { value: 90, label: 'Last 90 days' }];
	let span = 30;
	// More days than fit scroll sideways, from today back.
	let strip: HTMLElement | undefined;
	$: if (strip && span) void tick().then(() => strip?.scrollTo({ left: strip.scrollWidth }));
	let who = 'all';
	$: days = byDay(rows, span);
	$: first = days[0].day;
	$: recent = rows.filter(row => Date.parse(row.at) >= Date.parse(`${first}T05:00:00Z`));
	$: all = totals(recent);
	$: people = byPerson(recent);
	$: most = Math.max(...days.map(one => one.cost), 0);
	$: if (who !== 'all' && !people.some(one => one.personId === who)) who = 'all';
	$: asked = recent.filter(row => row.outcome !== 'left' && (who === 'all' || row.personId === who));
	const FIRST = 25;
	let everything = false;

	let open = '';
	const count = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;
	$: nameOf = (id: string | undefined) => (id && $peopleById.get(id)?.name) || 'Someone not in the portal';
	/** How much of the input was read from the cache, which costs a twentieth, or put there, which costs double. */
	const cached = (row: Usage) => {
		const parts = [row.read && `${row.read.toLocaleString('en-US')} read from the cache`, row.written && `${row.written.toLocaleString('en-US')} saved to it`].filter(Boolean);
		return parts.length ? ` (${parts.join(', ').replace(/^(\S+) saved to it$/, '$1 saved to the cache')})` : '';
	};
	const OUTCOMES = { answered: '', reacted: 'Reacted', left: '', failed: 'Failed' };
</script>

{#if state === 'failed'}
	<section class="p-card p-pad">
		<p class="p-error" role="alert">What Atlas cost could not be read just now.</p>
		<button type="button" class="p-btn" title="Read it again" on:click={read}>Try again</button>
	</section>
{:else if state === 'ready'}
	<div class="p-stack">
		<section class="p-card">
			<header><h2>Cost</h2><span class="pick"><Select small bind:value={span} options={SPANS} label="Period" /></span></header>
			<div class="cost">
				<dl>
					<div class="lead"><dt>Average per prompt</dt><dd class="p-num">{all.asked.prompts ? spent(all.asked.average) : 'None yet'}</dd></div>
					<div><dt>Prompts</dt><dd class="p-num">{all.asked.prompts.toLocaleString('en-US')}</dd></div>
					<div><dt>Total</dt><dd class="p-num">{spent(all.cost)}</dd></div>
					{#if all.left.prompts}<div title="Atlas reads every message in #exec-atlas to see whether it is for it. These are in the total and not in the average."><dt>Read, not answered</dt><dd class="p-num">{all.left.prompts.toLocaleString('en-US')} <span>{spent(all.left.cost)}</span></dd></div>{/if}
				</dl>
				<div class="days">
					<div class="bars" class:upright={span > 7} bind:this={strip} role="img" aria-label="Cost by day, {shortDay(first)} to today. The highest day was {spent(most)}.">
						{#each days as one, index (one.day)}
							<div class="bar" title="{day(one.day)}: {spent(one.cost)} for {count(one.prompts, 'prompt')}">{#if one.cost}<b class="p-num">{spent(one.cost)}</b>{/if}<span style:height="calc((100% - {span === 7 ? 40 : 74}px) * {most ? one.cost / most : 0})"></span><i class="p-num" class:month={span > 7 && (index === 0 || one.day.endsWith('-01'))}>{span === 7 ? shortDay(one.day) : Number(one.day.slice(8))}{#if span > 7 && (index === 0 || one.day.endsWith('-01'))}<em>{shortDay(one.day).split(' ')[0]}</em>{/if}</i></div>
						{/each}
					</div>
				</div>
			</div>
		</section>

		{#if people.length}
			<section class="p-card">
				<header><h2>By person</h2></header>
				<div class="p-table-wrap">
					<table class="p-table people">
						<thead><tr><th>Person</th><th>Prompts</th><th>Average</th><th>Total</th></tr></thead>
						<tbody>
							{#each people as one (one.personId ?? '')}
								<tr><td><Who id={one.personId} fallback="Not in the portal" /></td><td class="p-num">{one.prompts}</td><td class="p-num">{spent(one.average)}</td><td class="p-num">{spent(one.cost)}</td></tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/if}

		<section class="p-card">
			<header>
				<h2>Prompts</h2>
				{#if people.length > 1}<span class="pick"><Select small bind:value={who} label="Person" options={[{ value: 'all', label: 'Everyone' }, ...people.flatMap(one => (one.personId ? [{ value: one.personId, label: nameOf(one.personId) }] : []))]} /></span>{/if}
			</header>
			<ul class="p-list">
				{#each everything ? asked : asked.slice(0, FIRST) as row (row.id)}
					<li>
						<button type="button" class="row" aria-expanded={open === row.id} title={open === row.id ? 'Close this prompt' : 'Open this prompt'} on:click={() => (open = open === row.id ? '' : row.id)}>
							<span class="words" class:p-cut={open !== row.id} class:p-muted={!row.prompt}>{row.prompt ?? row.place}</span>
							<span class="by p-cut p-small p-muted">{nameOf(row.personId)}{row.prompt ? `, ${row.place}` : ''}</span>
							<span class="outcome p-small" class:p-bad={row.outcome === 'failed'} class:p-muted={row.outcome !== 'failed'}>{OUTCOMES[row.outcome]}</span>
							<span class="at p-small p-muted" title="{day(row.at)}, {time(row.at)}">{ago(row.at)}</span>
							<span class="price p-num">{spent(row.cost)}</span>
							<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
						</button>
						{#if open === row.id}
							<dl class="detail p-small">
								<div><dt>From</dt><dd><Who id={row.personId} fallback="Someone not in the portal" />, {day(row.at)}, {time(row.at)}</dd></div>
								<div><dt>Calls to Claude</dt><dd class="p-num">{row.calls}</dd></div>
								<div><dt>Input tokens</dt><dd class="p-num">{(row.input + row.written + row.read).toLocaleString('en-US')}{cached(row)}</dd></div>
								<div><dt>Output tokens</dt><dd class="p-num">{row.output.toLocaleString('en-US')}</dd></div>
							</dl>
						{/if}
					</li>
				{:else}
					<li class="p-muted">No prompts in this period. Prompts are counted from December 22, 2026.</li>
				{/each}
			</ul>
			{#if !everything && asked.length > FIRST}<div class="p-pad"><button type="button" class="p-btn small" title="Show every prompt in this period" on:click={() => (everything = true)}>Show all {asked.length}</button></div>{/if}
		</section>
	</div>
{:else}
	<p class="p-muted">Reading…</p>
{/if}

<style>
	.pick { margin-left: auto; }
	/* The average is what the page is for, so it is the one large figure. The days run beside it. */
	.cost { display: grid; align-items: center; grid-template-columns: auto minmax(0, 1fr); gap: 32px; padding: 16px; }
	.cost dl { display: grid; grid-template-columns: repeat(2, auto); gap: 14px 28px; margin: 0; align-content: start; }
	.cost .lead { grid-column: 1 / -1; }
	.cost dt { font-size: 13px; color: var(--maia-muted); white-space: nowrap; }
	.cost dd { margin: 2px 0 0; font-size: 17px; font-weight: 600; white-space: nowrap; }
	.cost dd span { font-size: 13px; font-weight: 400; color: var(--maia-muted); }
	.cost .lead dd { font-size: 34px; line-height: 1.15; }
	.days { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
	.bars { flex: 1; min-height: 180px; display: flex; align-items: stretch; gap: 0; overflow-x: auto; }
	.bar i { position: relative; align-self: stretch; flex: none; height: 36px; padding-top: 5px; border-top: 1px solid var(--maia-border); font-size: 11px; font-style: normal; line-height: 1.2; text-align: center; white-space: nowrap; color: var(--maia-muted); }
	.bar em { display: block; font-style: normal; color: var(--maia-ink); }
	.bars.upright .bar { min-width: 20px; }
	/* Every day has its cost over its bar and its date under it. The cost is on end when bars are narrower than it. */
	.bar b { flex: none; margin-bottom: 4px; font-size: 12px; font-weight: 600; line-height: 1; }
	.bars.upright b { font-size: 11px; writing-mode: vertical-rl; transform: rotate(180deg); }
	.bar { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
	.bar:hover { background: var(--p-hover); }
	.bar span { flex: 0 1 auto; display: block; width: calc(100% - 4px); max-width: 28px; border-radius: 3px 3px 0 0; background: var(--maia-accent); }
	.people th:first-child, .people td:first-child { text-align: left; }
	.p-list > li:has(> .row) { padding: 0; }
	.row {
		display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 1.6fr) 56px 84px 52px 12px; align-items: center; gap: 14px;
		width: 100%; padding: 10px 16px; font-size: 14px; text-align: left;
	}
	.row:hover { background: var(--p-hover); }
	.row:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: -2px; }
	.words { min-width: 0; white-space: pre-line; overflow-wrap: anywhere; }
	.words.p-cut { white-space: nowrap; }
	.at, .price { text-align: right; white-space: nowrap; }
	.price { font-weight: 600; }
	.row i { align-self: center; font-size: 10px; color: var(--maia-muted); transition: transform 180ms ease; }
	.row[aria-expanded='true'] i { transform: rotate(180deg); }
	.detail { display: grid; gap: 6px; margin: 0; padding: 2px 16px 14px; }
	.detail div { display: grid; grid-template-columns: 116px minmax(0, 1fr); gap: 14px; }
	.detail dt { color: var(--maia-muted); }
	.detail dd { margin: 0; }
	@media (max-width: 760px) {
		.cost { grid-template-columns: minmax(0, 1fr); gap: 20px; }
		.row { grid-template-columns: minmax(0, 1fr) auto auto 12px; gap: 2px 12px; }
		.words { grid-column: 1 / 3; }
		.price { grid-column: 3; grid-row: 1; }
		.row i { grid-column: 4; grid-row: 1; }
		.by { grid-column: 1; grid-row: 2; }
		.outcome { grid-column: 2; grid-row: 2; }
		.at { grid-column: 3; grid-row: 2; }
	}
	@media (prefers-reduced-motion: reduce) { .row i { transition: none; } }
</style>
