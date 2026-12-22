<script lang="ts">
	// What everyone has logged lately, and each update written, newest first, across every project this person can see.
	import ActivityStream from '$lib/portal/components/ActivityStream.svelte';
	import { db, me } from '$lib/portal/store';
	import { feed } from '$lib/portal/activity';
	import { dayKey, shortDay } from '$lib/portal/format';
	import { listsProject } from '$lib/portal/projects';

	$: written = $db.projects.filter(p => p.status === 'active').flatMap(project => (project.pulse ?? []).map(item => ({
		id: `pulse-${item.due}`, authorId: item.by, date: dayKey(item.at), at: item.at, hours: 0, status: 'pulse' as const, project,
		text: `wrote the ${shortDay(item.due)} update`, href: `/portal/projects/${project.id}/#status`
	})));
	$: entries = $me ? [...feed($db), ...written].filter(entry => listsProject(entry.project, $me!)).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)) : [];
</script>

<section class="p-card" data-tour="recent"><ActivityStream {entries} /></section>
