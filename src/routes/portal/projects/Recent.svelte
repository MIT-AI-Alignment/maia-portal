<script lang="ts">
	// What everyone has logged lately, newest first, across every project this person can see.
	import ActivityStream from '$lib/portal/components/ActivityStream.svelte';
	import { db, me } from '$lib/portal/store';
	import { feed } from '$lib/portal/activity';
	import { listsProject } from '$lib/portal/projects';

	$: entries = $me ? feed($db).filter(entry => listsProject(entry.project, $me!)) : [];
</script>

<section class="p-card" data-tour="recent"><ActivityStream {entries} /></section>
