<script lang="ts">
	// Everyone's promptness out of 100, for exec, with what it is made of. Any column sorts.
	import Who from '$lib/portal/components/Who.svelte';
	import { db } from '$lib/portal/store';
	import { ROLES, type Person } from '$lib/portal/model';
	import { span } from '$lib/portal/responsiveness';
	import type { Promptness } from '$lib/portal/promptness';

	export let scores: Record<string, Promptness>;

	type Row = { person: Person } & Promptness;
	// What each column sorts by, and whether its first click puts the highest on top. Null always goes last.
	const COLUMNS: { id: string; label: string; by: (row: Row) => string | number | null; down: boolean }[] = [
		{ id: 'person', label: 'Person', by: row => row.person.name, down: false },
		{ id: 'score', label: 'Score', by: row => row.score, down: true },
		{ id: 'role', label: 'Role', by: row => ROLES[row.person.role].label, down: false },
		{ id: 'hours', label: 'Median response', by: row => row.hours, down: false },
		{ id: 'late', label: 'Late to AISF', by: row => (row.sessions ? row.late / row.sessions : null), down: true }
	];
	let sort = { id: 'score', down: true };
	const sortBy = (id: string, down: boolean) => (sort = sort.id === id ? { id, down: !sort.down } : { id, down });

	function compare(a: Row, b: Row, { id, down }: typeof sort) {
		const by = COLUMNS.find(column => column.id === id)!.by;
		const [x, y] = [by(a), by(b)];
		const order = x === y ? 0 : x === null ? 1 : y === null ? -1 : (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * (down ? -1 : 1);
		return order || a.person.name.localeCompare(b.person.name);
	}
	$: rows = $db.people.filter(p => scores[p.id]).map(person => ({ person, ...scores[person.id] })).sort((a, b) => compare(a, b, sort));
</script>

<section class="p-card">
	<header><h2>Promptness</h2><span class="p-muted">{rows.length} {rows.length === 1 ? 'person' : 'people'}</span></header>
	<div class="p-table-wrap">
		<table class="p-table">
			<thead>
				<tr>
					{#each COLUMNS as column (column.id)}
						<th aria-sort={sort.id === column.id ? (sort.down ? 'descending' : 'ascending') : 'none'}>
							<button type="button" title="Sort by {column.label.toLowerCase().replace('aisf', 'AISF')}" on:click={() => sortBy(column.id, column.down)}>{column.label}<i class="fa-solid {sort.down ? 'fa-chevron-down' : 'fa-chevron-up'}" class:on={sort.id === column.id} aria-hidden="true"></i></button>
						</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.person.id)}
					<tr>
						<td><Who id={row.person.id} /></td>
						<td class="p-num">{#if row.score === null}<span class="p-muted">Not enough yet</span>{:else}<strong>{row.score}</strong>{/if}</td>
						<td class="p-muted">{ROLES[row.person.role].label}</td>
						<td>{row.hours === null ? '' : span(row.hours)}</td>
						<td>{row.sessions ? `${row.late} of ${row.sessions}` : ''}</td>
					</tr>
				{:else}
					<tr><td colspan={COLUMNS.length} class="p-muted">No scores yet.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<style>
	/* On a phone the table scrolls sideways and the names stay put. */
	@media (max-width: 640px) {
		:is(th, td):first-child { position: sticky; left: 0; z-index: 1; background: color-mix(in srgb, var(--maia-card) 30%, var(--maia-canvas)); }
	}
	/* The arrow's room is kept in every heading, and matched on the left, so labels stay centred and nothing shifts. */
	th button { display: inline-flex; align-items: center; gap: 6px; font: inherit; color: inherit; white-space: nowrap; }
	th:not(:first-child) button { padding-left: 16px; }
	th button:hover, th[aria-sort$='ending'] button { color: var(--maia-ink); }
	th i { width: 10px; font-size: 10px; color: var(--maia-accent); visibility: hidden; }
	th i.on { visibility: visible; }
</style>
