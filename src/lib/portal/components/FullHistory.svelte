<script lang="ts">
	// Exec only: everything MAIA People's History table holds for one person, by term (fullHistory.ts), read
	// when opened. It covers the old bases from before MAIA IDs and the exec mailbox.
	import type { Person } from '../model';
	import { db } from '../store';
	import { PARTS, fullHistory, type HistoryRow } from '../fullHistory';
	import { rank } from '../applicantHistory';
	import { rolesByTerm, roleTermsShown } from '../history';
	import HistoryTerms from './HistoryTerms.svelte';

	export let person: Person;
	let open = false;
	let state: 'idle' | 'loading' | 'done' | 'failed' = 'idle';
	let rows: HistoryRow[] = [];
	let read = '';
	// The panel stays open when another name is clicked: whoever it shows next starts closed.
	$: if (person.id !== read) { read = person.id; open = false; state = 'idle'; rows = []; }
	$: roles = rolesByTerm($db, person);
	$: listed = state === 'done' ? fullHistory($db, person.id, rows) : [];
	$: terms = state === 'done' ? [...listed, ...roleTermsShown(roles).filter(when => !listed.some(term => term.when === when)).map(when => ({ when, lines: [] }))].sort((a, b) => rank(b.when) - rank(a.when)) : [];

	async function show() {
		open = !open;
		if (open && state !== 'done') await load();
	}
	async function load() {
		const id = person.id;
		state = 'loading';
		const response = await fetch(`/portal/api/history/${encodeURIComponent(id)}`).catch(() => null);
		const body = response?.ok ? ((await response.json().catch(() => null)) as { rows: HistoryRow[] } | null) : null;
		if (person.id !== id) return;
		rows = body?.rows ?? [];
		// 404 is an example person, who has nothing in MAIA People.
		state = body || response?.status === 404 ? 'done' : 'failed';
	}
</script>

<div class="full">
	<button type="button" class="p-btn small" aria-expanded={open} on:click={show} title="Every application, role, program and event on record for {person.name.split(' ')[0]}">{open ? 'Hide full history' : 'Full history'}</button>
	{#if open}
		{#if state === 'loading'}<p class="p-small p-muted" role="status">Loading history</p>
		{:else if state === 'failed'}<p class="p-small p-bad" role="alert">Their history could not be read. <button type="button" class="p-link" on:click={load}>Try again</button></p>
		{:else if terms.length}<div class="terms"><HistoryTerms {terms} {roles} parts={PARTS} /></div>
		{:else}<p class="p-small p-muted">Nothing on record.</p>{/if}
	{/if}
</div>

<style>
	.full { margin-top: 10px; }
	.full p { margin: 8px 0 0; }
	.terms { margin-top: 6px; }
</style>
