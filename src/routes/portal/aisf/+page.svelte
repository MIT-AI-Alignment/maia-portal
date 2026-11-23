<script lang="ts">
	import { db, me } from '$lib/portal/store';
	import { TERM, can } from '$lib/portal/model';
	import Fellowship from './Fellowship.svelte';
	import Register from './Register.svelte';
	import Feedback from './Feedback.svelte';
	import Applications from './Applications.svelte';
	import Approvals from './Approvals.svelte';

	$: person = $me!;
	$: tabs = [
		...(person.cohortId ? [{ id: 'mine', label: 'My fellowship' }] : []),
		...(can(person.role, 'register') ? [{ id: 'register', label: 'Register' }] : []),
		...(can(person.role, 'feedback') ? [{ id: 'feedback', label: 'Feedback' }] : []),
		...(can(person.role, 'applications') ? [{ id: 'applications', label: 'Applications' }] : []),
		...(can(person.role, 'approvals') ? [{ id: 'approvals', label: `Approvals (${pendingCount})` }] : [])
	];
	$: pendingCount = $db.switches.filter(s => s.status === 'pending').length + $db.membership.filter(m => m.status === 'pending').length;
	let tab = '';
	$: if (!tabs.some(item => item.id === tab)) tab = tabs[0]?.id ?? '';
</script>

<svelte:head><title>AISF · MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>AI Safety Fundamentals</h1>
			<p class="p-muted">{TERM.label} · {$db.people.filter(p => p.cohortId).length} fellows in {$db.cohorts.length} cohorts</p>
		</div>
		<a class="p-link p-small" href="/aisf/">Curriculum ↗</a>
	</div>

	{#if tabs.length > 1}
		<div class="p-tabs" role="tablist">
			{#each tabs as item}
				<button role="tab" aria-selected={tab === item.id} on:click={() => (tab = item.id)}>{item.label}</button>
			{/each}
		</div>
	{/if}

	{#if tab === 'mine'}<Fellowship />
	{:else if tab === 'register'}<Register />
	{:else if tab === 'feedback'}<Feedback />
	{:else if tab === 'applications'}<Applications />
	{:else if tab === 'approvals'}<Approvals />
	{:else}
		<div class="p-card p-pad">
			<p>You are not in a cohort this term. The <a class="p-link" href="/aisf/">curriculum</a> is public, and the next fellowship runs in Spring 2027.</p>
		</div>
	{/if}
</div>
