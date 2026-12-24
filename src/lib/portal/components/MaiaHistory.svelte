<script lang="ts">
	// An applicant's history with MAIA. Read afresh when shown; until then it shows what the application carries.
	import { db } from '../store';
	import { applicantHistory } from '../applicantHistory';
	import { rolesByTerm } from '../history';
	import { pastRead, readPast } from '../pastRead';
	import HistoryTerms from './HistoryTerms.svelte';
	import type { PastLine } from '../applicantPast';

	export let application: string;
	export let personId: string | undefined = undefined;
	export let past: PastLine[] = [];

	$: readPast(application);
	$: read = $pastRead[application];
	$: person = $db.people.find(one => one.id === personId);
	$: terms = applicantHistory($db, personId, read?.past ?? past);
</script>

{#if terms.length}<HistoryTerms {terms} roles={person && rolesByTerm($db, person)} />
{:else if read?.state === 'failed'}<p class="p-small p-bad" role="alert">Their history could not be read. <button type="button" class="p-link" on:click={() => readPast(application)}>Try again</button></p>
{:else if read?.state === 'done'}<p class="p-small p-muted">Nothing on record before this application.</p>
{:else}<p class="p-small p-muted" role="status">Loading history</p>{/if}

<style>
	p { margin: 6px 0 0; }
</style>
