<script lang="ts" context="module">
	import type { Person } from '$lib/portal/model';
	/** One sitting: its name, when and where, and who is fed. */
	export type Sitting = { id: string; name: string; when: string; people: Person[] };
</script>

<script lang="ts">
	// What people cannot eat at each of a program's sessions, on the program's Operations tab: for whoever
	// orders the food (the Operations title) and exec. Counts per choice, then who wrote something else.
	import Who from './Who.svelte';
	import { splitDietary, tallyDietary } from '$lib/portal/dietary';

	export let sittings: Sitting[];
	export let empty: string;
	$: rows = sittings.map(sitting => ({ ...sitting, ...tallyDietary(sitting.people) }));
</script>

<section class="p-card">
	<header><h2>Food</h2></header>
	<ul class="p-list">
		{#each rows as { id, name, when, people, counts, notes } (id)}
			<li class="sitting">
				<div class="line">
					<strong>{name}</strong>
					<span class="p-muted">{when}</span>
					<span class="count">{people.length} {people.length === 1 ? 'person' : 'people'}</span>
				</div>
				{#if counts.length}<ul class="chips">{#each counts as c}<li><strong>{c.n}</strong> {c.choice}</li>{/each}</ul>{/if}
				{#if notes.length}<ul class="notes">{#each notes as p (p.id)}<li><Who id={p.id} /><span>{splitDietary(p.dietary).other}</span></li>{/each}</ul>{/if}
				{#if !counts.length && !notes.length}<p class="p-small p-muted">Nothing recorded</p>{/if}
			</li>
		{:else}
			<li class="p-muted">{empty}</li>
		{/each}
	</ul>
</section>

<style>
	.sitting { display: flex; flex-direction: column; gap: 6px; }
	.sitting p { margin: 0; }
	.line { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
	.count { margin-left: auto; font-size: 13px; color: var(--maia-muted); }
	.chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
	.chips li { padding: 1px 8px; border: 1px solid var(--maia-border); border-radius: 999px; font-size: 12px; }
	.notes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
	.notes li { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 12px; align-items: start; font-size: 14px; }
	.notes :global(.p-who) { text-align: left; }
</style>
