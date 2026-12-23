<script lang="ts">
	// The side panel for an applicant who has no account, and so no profile (exec only): who they are and what they
	// have done with MAIA, term by term, with their attendance beside each program that took it.
	import type { Applicant } from '../profile';
	import Avatar from './Avatar.svelte';
	import MaiaHistory from './MaiaHistory.svelte';

	export let applicant: Applicant;
</script>

<div class="head">
	<Avatar id={applicant.application} name={applicant.name} />
	<div>
		<strong>{applicant.name}</strong>
		{#if applicant.about}<div class="p-small p-muted">{applicant.about}</div>{/if}
		<a class="mail p-small" href="mailto:{applicant.email}">{applicant.email}</a>
	</div>
</div>

<h3>History with MAIA</h3>
<MaiaHistory application={applicant.application} past={applicant.past} />

<style>
	.head { display: flex; align-items: flex-start; gap: 10px; }
	.head > :global(.p-avatar) { width: 44px; height: 44px; font-size: 15px; }
	.head > div { flex: 1; min-width: 0; }
	.mail { display: block; color: var(--maia-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.mail:hover { color: var(--maia-accent); }
	h3 { margin: 18px 0 2px; font-size: 14px; }
</style>
