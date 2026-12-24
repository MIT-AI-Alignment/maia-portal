<script lang="ts">
	// A fellow's own cohort: when and where it meets, who runs it and who is in it. Once the term is over, only who it was.
	import SlackLink from '$lib/portal/components/SlackLink.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { db } from '$lib/portal/store';
	import type { Cohort, Person } from '$lib/portal/model';
	import { WEEKDAYS, clock } from '$lib/portal/format';

	export let cohort: Cohort;
	export let person: Person;
	export let over = false;
	$: mates = $db.people.filter(p => p.cohortId === cohort.id && p.id !== person.id);
</script>

<section class="p-card">
	<header><h2>Cohort {cohort.id}</h2><span class="p-small p-muted">{cohort.track}</span></header>
	<ul class="p-list">
		<li class="p-row"><span class="p-muted">{over ? 'Met' : 'Meets'}</span><span>{WEEKDAYS[cohort.day]}s, {clock(cohort.time)}</span></li>
		{#if cohort.room && !over}<li class="p-row"><span class="p-muted">Room</span><span>{cohort.room}</span></li>{/if}
		{#if cohort.channels?.cohort}<li class="p-row"><span class="p-muted">Slack</span><span><SlackLink {...cohort.channels.cohort} /></span></li>{/if}
		<li class="p-row"><span class="p-muted">Facilitated by</span><span>{#each cohort.facilitatorIds as id, i}{i ? ', ' : ''}<Who {id} />{/each}</span></li>
		<li><span class="p-muted">With</span> <span>{#each mates as mate, i (mate.id)}{i ? ', ' : ''}<Who id={mate.id} />{/each}</span></li>
	</ul>
</section>
