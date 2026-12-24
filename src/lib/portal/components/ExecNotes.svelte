<script lang="ts">
	// Exec only: what exec have written about someone in Slack, newest first (server/portal/execNotes.ts), a line each with
	// who wrote it and the day, which opens the message.
	import { shortDay } from '../format';
	import { noteLine } from '../execNotes';
	import { db } from '../store';
	import type { Person } from '../model';
	import Who from './Who.svelte';

	export let person: Person;
	type Note = { note: string; by: string; date: string; link?: string };
	let notes: Note[] = [];
	let failed = false;

	async function read(id: string) {
		notes = [];
		failed = false;
		const response = await fetch(`/portal/api/notes/${encodeURIComponent(id)}`).catch(() => null);
		const found = response?.ok ? ((await response.json()) as { notes: Note[] }).notes : [];
		// Someone else may have been opened while this was read.
		if (id !== person.id) return;
		notes = found;
		// Example people have no notes to read.
		failed = !response || (!response.ok && response.status !== 404);
	}
	$: if (typeof window !== 'undefined') read(person.id);
	/** A note holds its writer's name alone. Only exec write them, so the one exec of that name is who it was. */
	$: writer = (name: string) => {
		const found = $db.people.filter(p => p.role === 'exec' && p.name === name);
		return found.length === 1 ? found[0].id : undefined;
	};
</script>

{#if notes.length}
	<ul>
		{#each notes as one}
			<li>{noteLine(one.note, one.by, person.name)} <span class="p-muted">(<Who id={writer(one.by)} fallback={one.by} />, {#if one.link}<a class="p-link" href={one.link} target="_blank" rel="noreferrer" title="Open the message in Slack">{shortDay(one.date)}</a>{:else}{shortDay(one.date)}{/if})</span></li>
		{/each}
	</ul>
{:else if failed}
	<p class="p-small p-muted">Exec notes could not be read just now.</p>
{/if}

<style>
	ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; font-size: 14px; }
	li :global(.p-link) { white-space: nowrap; }
	li { white-space: pre-line; overflow-wrap: anywhere; }
	p { margin: 8px 0 0; }
</style>
