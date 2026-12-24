<script lang="ts">
	// Admin > Logins: visits to the portal by day, and when each person last opened it (lib/portal/visits.ts, server/portal/seen.ts).
	import { onMount } from 'svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import DayBars from './DayBars.svelte';
	import { db } from '$lib/portal/store';
	import { ROLES } from '$lib/portal/model';
	import { ago, day, shortDay, time } from '$lib/portal/format';
	import { COUNTED_FROM, byDay, byPerson, type Visits } from '$lib/portal/visits';

	/** When each person last opened the portal, by person id. */
	export let seen: Record<string, string>;
	$: logins = $db.people.filter(p => seen[p.id]).sort((a, b) => seen[b.id].localeCompare(seen[a.id]));

	let rows: Visits[] = [];
	let state: 'reading' | 'ready' | 'failed' = 'reading';
	async function read() {
		state = 'reading';
		const response = await fetch('/portal/api/visits/').catch(() => null);
		if (!response?.ok) return void (state = 'failed');
		rows = ((await response.json()) as { rows: Visits[] }).rows;
		state = 'ready';
	}
	onMount(read);

	const SPANS = [{ value: 7, label: 'Last 7 days' }, { value: 30, label: 'Last 30 days' }, { value: 90, label: 'Last 90 days' }];
	let span = 30;
	$: days = byDay(rows, span);
	$: first = days[0].day;
	$: visits = byPerson(rows, first);
	$: total = days.reduce((n, one) => n + one.visits, 0);
	$: most = Math.max(...days.map(one => one.visits), 0);
	const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
	const said = (one: { day: string; visits: number; people: number }) => `${count(one.visits, one.day < COUNTED_FROM ? 'sign-in' : 'visit')} from ${count(one.people, 'person', 'people')}`;
</script>

<div class="p-stack">
	<section class="p-card">
		<header><h2>Visits</h2><span class="pick"><Select small bind:value={span} options={SPANS} label="Period" /></span></header>
		{#if state === 'failed'}
			<div class="p-pad">
				<p class="p-error" role="alert">Visits could not be read just now.</p>
				<button type="button" class="p-btn" title="Read them again" on:click={read}>Try again</button>
			</div>
		{:else if state === 'ready'}
			<div class="visits">
				<dl>
					<div><dt>People</dt><dd class="p-num">{visits.size.toLocaleString('en-US')}</dd></div>
					<div><dt>Visits</dt><dd class="p-num">{total.toLocaleString('en-US')}</dd></div>
				</dl>
				<DayBars days={days.map(one => ({ day: one.day, value: one.visits, label: one.visits.toLocaleString('en-US'), title: said(one) }))} label="Visits by day, {shortDay(first)} to today. The highest day had {most}." />
			</div>
			<p class="note p-small p-muted">Opening the portal after 30 minutes away counts as a visit.{#if first < COUNTED_FROM}{' '}Before {shortDay(COUNTED_FROM)}, only sign-ins were kept, so those days are lower than they really were.{/if}</p>
		{:else}
			<p class="p-pad p-muted">Reading…</p>
		{/if}
	</section>

	<section class="p-card">
		<header><h2>Most recent logins</h2><span class="p-muted">{logins.length} {logins.length === 1 ? 'person has' : 'people have'} signed in</span></header>
		<div class="p-table-wrap">
			<table class="p-table logins">
				<thead><tr><th>Person</th><th>Role</th><th>Last login</th>{#if state === 'ready'}<th>Visits, {SPANS.find(one => one.value === span)?.label.toLowerCase()}</th>{/if}</tr></thead>
				<tbody>
					{#each logins as p (p.id)}
						<tr><td><Who id={p.id} /></td><td class="p-muted">{ROLES[p.role].label}</td><td title="{day(seen[p.id])}, {time(seen[p.id])}">{ago(seen[p.id])}</td>{#if state === 'ready'}<td class="p-num">{visits.get(p.id) ?? 0}</td>{/if}</tr>
					{:else}
						<tr><td colspan="4" class="p-muted">Nobody has signed in yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</div>

<style>
	.pick { margin-left: auto; }
	.visits { display: grid; align-items: center; grid-template-columns: auto minmax(0, 1fr); gap: 32px; padding: 16px 16px 8px; }
	.visits dl { display: grid; gap: 14px; margin: 0; }
	.visits dt { font-size: 13px; color: var(--maia-muted); }
	.visits dd { margin: 2px 0 0; font-size: 34px; font-weight: 600; line-height: 1.15; }
	.note { margin: 0; padding: 0 16px 14px; }
	.logins :is(th, td) { text-align: left; }
	@media (max-width: 760px) {
		.visits { grid-template-columns: minmax(0, 1fr); gap: 20px; }
		.visits dl { grid-template-columns: repeat(2, auto); justify-content: start; gap: 28px; }
	}
</style>
