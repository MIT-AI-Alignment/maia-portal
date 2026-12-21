<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	// Applications, by role: exec review membership applications and read the spring check-in,
	// facilitators say what they know of their own fellows who applied for membership, and
	// AISF directors review applications to AISF.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, me } from '$lib/portal/store';
	import { can, directsAisf } from '$lib/portal/model';
	import Applications from './Applications.svelte';
	import CheckIns from './CheckIns.svelte';
	import AisfReview from './AisfReview.svelte';

	$: person = $me!;
	$: exec = can(person.role, 'approvals');
	$: facilitates = $db.cohorts.some(c => c.facilitatorIds.includes(person.id));
	// Three separate reviews: every membership application (exec), the membership applications of your own AISF
	// fellows (facilitators), and every application to AISF (its directors). Facilitators never see the last.
	$: TABS = [
		...(exec ? [{ id: 'members', label: 'Membership' }] : []),
		...(facilitates ? [{ id: 'fellows', label: 'My fellows' }] : []),
		...(directsAisf($db, person) ? [{ id: 'aisf', label: 'All of AISF' }] : []),
		...(exec ? [{ id: 'check-in', label: 'Spring check-in' }] : [])
	];
	$: allowed = TABS.length > 0;
	$: tab = TABS.some(item => item.id === $page.url.searchParams.get('tab')) ? $page.url.searchParams.get('tab')! : TABS[0]?.id;
	const show = (id: string) => goto(id === TABS[0]?.id ? '/portal/membership/' : `/portal/membership/?tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
</script>

<svelte:head><title>Applications | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Applications<PageHelp /></h1>
		</div>
	</div>
	{#if allowed}
		{#if TABS.length > 1}<div class="p-tabs" role="tablist">
			{#each TABS as item}<button role="tab" aria-selected={tab === item.id} on:click={() => show(item.id)}>{item.label}</button>{/each}
		</div>{/if}
		{#if tab === 'check-in'}<CheckIns />{:else if tab === 'aisf'}<AisfReview />{:else if tab === 'fellows'}<Applications as="facilitator" />{:else}<Applications />{/if}
	{:else}
		<p class="p-card p-empty">Applications are reviewed by exec, AISF facilitators and AISF directors.</p>
	{/if}
</div>
