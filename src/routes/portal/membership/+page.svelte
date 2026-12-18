<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	// Applications, exec's own sidebar entry: membership applications to review, and the answers to the
	// spring check-in. Facilitators give context on applicants from their own cohorts under AISF (the
	// Membership view there).
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { me } from '$lib/portal/store';
	import { can } from '$lib/portal/model';
	import Applications from './Applications.svelte';
	import CheckIns from './CheckIns.svelte';

	const TABS = [{ id: 'members', label: 'Membership' }, { id: 'check-in', label: 'Spring check-in' }];
	$: person = $me!;
	$: allowed = can(person.role, 'approvals');
	$: tab = TABS.some(item => item.id === $page.url.searchParams.get('tab')) ? $page.url.searchParams.get('tab')! : 'members';
	const show = (id: string) => goto(id === 'members' ? '/portal/membership/' : `/portal/membership/?tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
</script>

<svelte:head><title>Applications | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Applications<PageHelp /></h1>
		</div>
	</div>
	{#if allowed}
		<div class="p-tabs" role="tablist">
			{#each TABS as item}<button role="tab" aria-selected={tab === item.id} on:click={() => show(item.id)}>{item.label}</button>{/each}
		</div>
		{#if tab === 'check-in'}<CheckIns />{:else}<Applications />{/if}
	{:else}
		<p class="p-card p-empty">Only exec review applications.</p>
	{/if}
</div>
