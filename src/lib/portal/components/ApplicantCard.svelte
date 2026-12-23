<script lang="ts">
	// The side panel for an applicant's name on Applications (exec only): what they have done with MAIA, term by
	// term, with their attendance beside each program that took it. Someone with an account also has their profile.
	import { peopleById } from '../store';
	import { standing } from '../model';
	import { profile, type Applicant } from '../profile';
	import Avatar from './Avatar.svelte';
	import MaiaHistory from './MaiaHistory.svelte';
	import RoleTag from './RoleTag.svelte';

	export let applicant: Applicant;
	$: person = $peopleById.get(applicant.personId ?? '');
</script>

<div class="head">
	<Avatar id={person?.id} name={applicant.name} />
	<div>
		<strong>{applicant.name}</strong>
		{#if applicant.about}<div class="p-small p-muted">{applicant.about}</div>{/if}
		<a class="mail p-small" href="mailto:{applicant.email}">{applicant.email}</a>
	</div>
	{#if person}<RoleTag role={person.role} standing={standing(person)} />{/if}
</div>

<h3>History with MAIA</h3>
<MaiaHistory application={applicant.application} personId={applicant.personId} past={applicant.past} />
{#if person}<button type="button" class="p-btn small" on:click={() => person && profile.set({ id: person.id, x: 0, y: 0 })}>Open profile</button>{/if}

<style>
	.head { display: flex; align-items: flex-start; gap: 10px; }
	.head > div { flex: 1; min-width: 0; }
	.mail { display: block; color: var(--maia-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.mail:hover { color: var(--maia-accent); }
	h3 { margin: 18px 0 2px; font-size: 14px; }
	.p-btn { margin-top: 12px; }
</style>
