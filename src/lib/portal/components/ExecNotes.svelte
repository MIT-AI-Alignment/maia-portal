<script lang="ts">
	// Exec only: what exec have written about someone in Slack, newest first (server/portal/execNotes.ts).
	import { shortDay } from '../format';
	import type { Person } from '../model';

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
</script>

{#if notes.length}
	<section class="notes" title="Only exec see these">
		<h3>Exec notes</h3>
		<ul>
			{#each notes as one}
				<li>
					<p>{one.note}</p>
					<span class="p-small p-muted">{one.by}, {#if one.link}<a class="p-link" href={one.link} target="_blank" rel="noreferrer" title="Open the message in Slack">{shortDay(one.date)}</a>{:else}{shortDay(one.date)}{/if}</span>
				</li>
			{/each}
		</ul>
	</section>
{:else if failed}
	<p class="p-small p-muted">Exec notes could not be read just now.</p>
{/if}

<style>
	.notes { margin-top: 14px; }
	h3 { margin: 0 0 6px; font-size: 13px; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
	li p { margin: 0; font-size: 14px; white-space: pre-line; overflow-wrap: anywhere; }
	p.p-small { margin: 10px 0 0; }
</style>
