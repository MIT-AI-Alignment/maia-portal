<script lang="ts">
	// What everyone has logged lately, newest first, across every project this person can see.
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import ActivityStream from '$lib/portal/components/ActivityStream.svelte';
	import { db, me } from '$lib/portal/store';
	import { can } from '$lib/portal/model';
	import { feed } from '$lib/portal/activity';
	import { listsProject } from '$lib/portal/projects';

	$: person = $me!;
	$: allowed = can(person.role, 'jobs');
	$: entries = feed($db).filter(entry => listsProject(entry.project, person));
</script>

<svelte:head><title>Recent | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div><h1>Recent<PageHelp /></h1></div>
	</div>
	{#if allowed}
		<section class="p-card"><ActivityStream {entries} /></section>
	{:else}
		<p class="p-card p-empty">Only members and organizers can see this page.</p>
	{/if}
</div>
