<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	// The Member applications project: exec reviews everyone who applied. Facilitators give
	// context on applicants from their own cohorts under AISF (the Membership view there).
	import { db, me } from '$lib/portal/store';
	import { can } from '$lib/portal/model';
	import { onProject } from '$lib/portal/projects';
	import Applications from './Applications.svelte';

	$: person = $me!;
	$: allowed = can(person.role, 'approvals');
	$: project = $db.projects.find(p => p.tool === 'membership' && onProject(p, person.id));
</script>

<svelte:head><title>Member applications | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Member applications<PageHelp /></h1>
		</div>
		{#if project}<a title="Open this project’s people and logged activity" class="p-btn" href="/portal/projects/{project.id}/">Project page</a>{/if}
	</div>
	{#if allowed}<Applications />{:else}<p class="p-card p-empty">Only exec review member applications.</p>{/if}
</div>
