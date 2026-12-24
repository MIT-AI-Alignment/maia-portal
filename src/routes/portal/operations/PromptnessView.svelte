<script lang="ts">
	// How often organizers and exec do what is asked of them by its due date, for exec only (lib/portal/promptness.ts). Any column sorts.
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, me } from '$lib/portal/store';
	import { dayKey, shortDay } from '$lib/portal/format';
	import { isExample, type Person } from '$lib/portal/model';
	import { examples, termOf, type Judged, type Promptness } from '$lib/portal/promptness';

	// With no server, or in an example account, made-up results stand in.
	$: pretend = !$page.data.portal || isExample($me!.id);
	let scores: Record<string, Promptness> = {};
	let state: 'reading' | 'ready' | 'failed' = 'reading';
	async function read() {
		state = 'reading';
		if (pretend) scores = examples($db);
		else {
			const response = await fetch('/portal/api/promptness/').catch(() => null);
			if (!response?.ok) return void (state = 'failed');
			scores = ((await response.json()) as { scores: typeof scores }).scores;
		}
		state = 'ready';
	}
	onMount(read);

	type Row = { person: Person } & Promptness;
	// What each column sorts by, and whether its first click puts the highest on top. Null always goes last.
	const COLUMNS: { id: string; label: string; by: (row: Row) => string | number | null; down: boolean }[] = [
		{ id: 'person', label: 'Person', by: row => row.person.name, down: false },
		{ id: 'score', label: 'Score', by: row => row.score, down: true },
		{ id: 'onTime', label: 'On time', by: row => row.onTime, down: true },
		{ id: 'late', label: 'Late', by: row => row.late, down: true },
		{ id: 'missed', label: 'Missed', by: row => row.missed, down: true },
		{ id: 'excused', label: 'Excused', by: row => row.excused, down: true }
	];
	let sort = { id: 'person', down: false };
	const sortBy = (id: string, down: boolean) => (sort = sort.id === id ? { id, down: !sort.down } : { id, down });

	function compare(a: Row, b: Row, { id, down }: typeof sort) {
		const by = COLUMNS.find(column => column.id === id)!.by;
		const [x, y] = [by(a), by(b)];
		const order = x === y ? 0 : x === null ? 1 : y === null ? -1 : (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * (down ? -1 : 1);
		return order || a.person.name.localeCompare(b.person.name);
	}
	$: rows = $db.people.filter(p => scores[p.id]).map(person => ({ person, ...scores[person.id] })).sort((a, b) => compare(a, b, sort));

	let open = '';
	let saving = '';
	let problem = '';
	const keyOf = (item: Judged) => `${item.ask} ${item.askedAt}`;
	async function excuse(person: string, item: Judged, excused: boolean) {
		saving = keyOf(item);
		problem = '';
		const response = await fetch('/portal/api/promptness/', {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ person, ask: item.ask, askedAt: item.askedAt, excused })
		}).catch(() => null);
		if (response?.ok) scores = ((await response.json()) as { scores: typeof scores }).scores;
		else problem = 'That could not be saved. Try again.';
		saving = '';
	}
</script>

{#if state === 'failed'}
	<section class="p-card p-pad">
		<p class="p-error" role="alert">Promptness could not be read just now.</p>
		<button type="button" class="p-btn" title="Read it again" on:click={read}>Try again</button>
	</section>
{:else if state === 'ready'}
	<section class="p-card">
		<header><h2>Promptness, {termOf(dayKey(new Date()))}</h2><span class="p-muted">{rows.length} {rows.length === 1 ? 'person' : 'people'}</span></header>
		<div class="p-table-wrap">
			<table class="p-table">
				<thead>
					<tr>
						{#each COLUMNS as column (column.id)}
							<th aria-sort={sort.id === column.id ? (sort.down ? 'descending' : 'ascending') : 'none'}>
								<button type="button" title="Sort by {column.label.toLowerCase()}" on:click={() => sortBy(column.id, column.down)}>{column.label}<i class="fa-solid {sort.down ? 'fa-chevron-down' : 'fa-chevron-up'}" class:on={sort.id === column.id} aria-hidden="true"></i></button>
							</th>
						{/each}
						<th><span class="p-sr">What was asked</span></th>
					</tr>
				</thead>
				<tbody>
					{#each rows as row (row.person.id)}
						{@const shown = open === row.person.id}
						<tr>
							<td><Who id={row.person.id} /></td>
							<td class="p-num">{#if row.score === null}<span class="p-muted">Not enough yet</span>{:else}<strong>{row.score}</strong>{/if}</td>
							<td>{row.onTime}</td><td>{row.late}</td><td>{row.missed}</td><td>{row.excused}</td>
							<td><button type="button" class="p-btn small toggle" title="{shown ? 'Hide' : 'Show'} what {row.person.name} was asked" aria-expanded={shown} on:click={() => { open = shown ? '' : row.person.id; problem = ''; }}>{shown ? 'Hide' : 'Show'}</button></td>
						</tr>
						{#if shown}
							<tr class="more"><td colspan={COLUMNS.length + 1}>
								<ul>
									{#each row.asks as item (keyOf(item))}
										<li>
											<span class="what">{item.what}</span>
											<span class="p-muted">Due {shortDay(item.due)}</span>
											<span class="p-muted">{item.why ?? (item.done ? `Done ${shortDay(item.done)}` : 'Not done')}</span>
											<strong class={item.outcome.replace(' ', '').toLowerCase()}>{item.outcome}</strong>
											<span class="act">
												{#if !pretend && item.byExec}<button type="button" class="p-btn small" title="Count this again" disabled={!!saving} on:click={() => excuse(row.person.id, item, false)}>Count</button>
												{:else if !pretend && (item.outcome === 'Late' || item.outcome === 'Missed')}<button type="button" class="p-btn small" title="Leave this out of the score" disabled={!!saving} on:click={() => excuse(row.person.id, item, true)}>Excuse</button>{/if}
											</span>
										</li>
									{/each}
								</ul>
								{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
							</td></tr>
						{/if}
					{:else}
						<tr><td colspan={COLUMNS.length + 1} class="p-muted">No scores yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}

<style>
	/* On a phone the table scrolls sideways and the names stay put. */
	@media (max-width: 640px) {
		tr:not(.more) > :is(th, td):first-child:not([colspan]) { position: sticky; left: 0; z-index: 1; background: color-mix(in srgb, var(--maia-card) 30%, var(--maia-canvas)); }
	}
	/* The arrow's room is kept in every heading, and matched on the left, so labels stay centred and nothing shifts. */
	th button { display: inline-flex; align-items: center; gap: 6px; font: inherit; color: inherit; white-space: nowrap; }
	th:not(:first-child) button { padding-left: 16px; }
	th button:hover, th[aria-sort$='ending'] button { color: var(--maia-ink); }
	th i { width: 10px; font-size: 10px; color: var(--maia-accent); visibility: hidden; }
	th i.on { visibility: visible; }
	.toggle { min-width: 58px; }
	.p-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
	.more td { padding: 0; text-align: left; background: color-mix(in srgb, var(--maia-ink) 5%, transparent); }
	ul { list-style: none; margin: 0; padding: 6px 18px 10px; }
	li { display: grid; grid-template-columns: minmax(0, 2.6fr) 1fr 1.4fr 0.8fr 84px; align-items: center; gap: 14px; min-height: 42px; }
	.late, .missed { color: var(--p-bad); }
	.excused { color: var(--maia-muted); font-weight: 500; }
	.act { text-align: right; }
	.more .p-error { padding: 0 18px 10px; margin: 0; }
	@media (max-width: 640px) {
		li { grid-template-columns: 1fr 1fr; gap: 2px 12px; padding: 8px 0; max-width: calc(100vw - 72px); }
		.what { grid-column: 1 / -1; white-space: normal; }
		li > :nth-child(3) { text-align: right; }
	}
</style>
