<script lang="ts">
	// Exec only: everything MAIA People's History table holds for one person, newest first, read
	// when opened. It covers the old bases from before MAIA IDs, the exec mailbox and Involvement.
	import type { Person } from '../model';

	export let person: Person;
	type Row = { kind: string; program?: string; term?: string; date?: string; detail?: string; source?: string; link?: string };
	let open = false;
	let state: 'idle' | 'loading' | 'done' | 'failed' = 'idle';
	let maiaId: string | null = null;
	let rows: Row[] = [];

	async function show() {
		open = !open;
		if (!open || state === 'loading' || state === 'done') return;
		state = 'loading';
		const response = await fetch(`/portal/api/history/${encodeURIComponent(person.id)}`).catch(() => null);
		if (!response?.ok) { state = 'failed'; return; }
		const body = (await response.json()) as { maiaId: string | null; rows: Row[] };
		maiaId = body.maiaId;
		rows = body.rows.sort((a, b) => (b.date ?? b.term ?? '').localeCompare(a.date ?? a.term ?? ''));
		state = 'done';
	}
</script>

<div class="full">
	<button type="button" class="p-btn small" aria-expanded={open} on:click={show} title="Every application, attendance, role and decision email on record for {person.name.split(' ')[0]}">{open ? 'Hide full history' : 'Full history'}</button>
	{#if open}
		{#if state === 'loading'}<p class="p-small p-muted">Reading MAIA People…</p>
		{:else if state === 'failed'}<p class="p-small p-bad">MAIA People could not be read just now.</p>
		{:else if !maiaId}<p class="p-small p-muted">No single MAIA People record has {person.email}.</p>
		{:else if !rows.length}<p class="p-small p-muted">{maiaId}: nothing on record yet.</p>
		{:else}
			<p class="p-small p-muted">{maiaId}, {rows.length} {rows.length === 1 ? 'entry' : 'entries'}</p>
			<ol class="rows">
				{#each rows as row}
					<li>
						<span class="when p-muted">{row.date ?? row.term ?? ''}</span>
						<span><strong>{row.kind}</strong>{#if row.program}, {row.program}{/if}{#if row.detail}<span class="p-muted">. {row.detail}</span>{/if}
							{#if row.source}<span class="src p-muted">{#if row.link}<a class="p-link" href={row.link} target="_blank" rel="noreferrer">{row.source}</a>{:else}{row.source}{/if}</span>{/if}</span>
					</li>
				{/each}
			</ol>
		{/if}
	{/if}
</div>

<style>
	.full { margin-top: 10px; }
	.full p { margin: 8px 0 0; }
	.rows { list-style: none; margin: 8px 0 0; padding: 0; max-height: 320px; overflow-y: auto; font-size: 12.5px; }
	.rows li { display: grid; grid-template-columns: 78px 1fr; gap: 8px; padding: 4px 0; border-top: 1px solid var(--maia-line, #eee); }
	.when { font-variant-numeric: tabular-nums; }
	.src { display: block; font-size: 11.5px; }
</style>
