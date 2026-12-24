<script lang="ts">
	// AISF for someone whose term is over: the sessions they came to, every term they did it, and their last cohort. What is only for a
	// running term is grayed out (David, 24 Dec 2026).
	import { db, me } from '$lib/portal/store';
	import Cohort from './Cohort.svelte';
	import History from './History.svelte';

	const RUNNING = ['Weekly attendance and feedback', 'Going to another session?'];
	$: person = $me!;
	$: cohort = $db.cohorts.find(c => c.id === person.cohortId);
</script>

<div class="p-grid two">
	<div class="p-stack"><History /></div>
	<div class="p-stack">
		{#if cohort}<Cohort {cohort} {person} over />{/if}
		{#each RUNNING as name}
			<section class="p-card closed" aria-disabled="true" title="For fellows while their term is running"><header><h2>{name}</h2></header></section>
		{/each}
	</div>
</div>

<style>
	.closed { cursor: not-allowed; }
	.closed header { opacity: 0.4; border-bottom: 0; }
</style>
