<script lang="ts">
	// Admin: requests for money and compute, for exec and Operations; for exec alone, the setup checks, logins, promptness, what Atlas costs, which features are on and View as. Food is on each program's own Operations tab.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, me } from '$lib/portal/store';
	import { pickPeople } from '$lib/portal/pickPeople';
	import { ROLES, can, isExample, runsOperations, type Role } from '$lib/portal/model';
	import { seesChecks } from '$lib/portal/checks';
	import { ago, day, time } from '$lib/portal/format';
	import ChecksView from './ChecksView.svelte';
	import RequestsView from './RequestsView.svelte';
	import PromptnessView from './PromptnessView.svelte';
	import AtlasView from './AtlasView.svelte';
	import FeaturesView from './FeaturesView.svelte';
	import type { Promptness } from '$lib/portal/promptness';

	$: person = $me!;
	$: if (!runsOperations(person)) goto('/portal/', { replaceState: true });
	// View as needs the portal's server (auth/as), and is for exec signed in as themselves.
	$: viewAs = !!($page.data.portal as { viewAs?: boolean } | null)?.viewAs;
	// David alone is also offered every real person (session.ts); looking through one is read-only.
	$: viewAnyone = !!($page.data.portal as { viewAsAnyone?: boolean } | null)?.viewAsAnyone;
	let who = '';
	$: anyone = viewAnyone
		? pickPeople($db.people.filter(p => !isExample(p.id) && p.id !== person.id)).filter(p => p.label.toLowerCase().includes(who.trim().toLowerCase())).sort((a, b) => a.label.localeCompare(b.label))
		: [];
	// When each person last opened the portal, newest first: sent to exec only (seen.ts).
	$: seen = ($page.data.portal as { lastSeen?: Record<string, string> } | null)?.lastSeen;
	$: logins = $db.people.filter(p => seen?.[p.id]).sort((a, b) => seen![b.id].localeCompare(seen![a.id]));
	// How promptly each person answers Atlas and arrives to AISF sessions: exec only (promptness.ts).
	$: prompt = ($page.data.portal as { promptness?: Record<string, Promptness> } | null)?.promptness;
	$: tabs = [{ id: 'requests', label: 'Requests' }, ...(seesChecks(person) ? [{ id: 'checks', label: 'Checks' }] : []), ...(seen ? [{ id: 'logins', label: 'Logins' }] : []), ...(prompt ? [{ id: 'promptness', label: 'Promptness' }] : []), ...(can(person.role, 'approvals') ? [{ id: 'atlas', label: 'Atlas' }, { id: 'features', label: 'Features' }] : []), ...(viewAs ? [{ id: 'view', label: 'View as' }] : [])];

	// One example account per role, and a new member, a returning member and a returning organizer for going through setup (settingUp in setup.ts). They belong to nobody and see only example records (worlds.ts).
	const AS = [
		{ id: 'example-fellow', role: 'fellow' },
		{ id: 'example-newcomer', role: 'member', label: 'New member', summary: 'Starts at the first setup step every time you open it.' },
		{ id: 'example-returning-member', role: 'member', label: 'Returning member', summary: 'Has an old bio and hasn’t done setup. Starts over every time you open it.' },
		{ id: 'example-member', role: 'member' },
		{ id: 'example-returning-organizer', role: 'organizer', label: 'Returning organizer', summary: 'Has an old bio and hasn’t done setup. Starts over every time you open it.' },
		{ id: 'example-facilitator', role: 'organizer' },
		{ id: 'example-exec', role: 'exec' }
	].map(account => ({ label: ROLES[account.role as Role].label, summary: ROLES[account.role as Role].summary, ...account }));
	let switching = '';
	let switchError = '';
	async function viewAsRole(id: string) {
		switching = id;
		switchError = '';
		const response = await fetch('/portal/auth/as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
		if (response.ok) location.assign('/portal/');
		else {
			switchError = 'Could not switch to that account. Reload the page and try again.';
			switching = '';
		}
	}
	$: tab = tabs.some(item => item.id === $page.url.searchParams.get('tab')) ? $page.url.searchParams.get('tab')! : (tabs[0]?.id ?? '');
	const show = (id: string) => goto(id === tabs[0]?.id ? '/portal/operations/' : `/portal/operations/?tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
</script>

<svelte:head><title>Admin | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<h1>Admin</h1>
	</div>

	{#if tabs.length > 1}
		<div class="p-tabs" role="tablist">
			{#each tabs as item}<button role="tab" aria-selected={tab === item.id} on:click={() => show(item.id)}>{item.label}</button>{/each}
		</div>
	{/if}

	{#if tab === 'requests'}
		<RequestsView />
	{:else if tab === 'checks'}
		<ChecksView />
	{:else if tab === 'logins'}
		<section class="p-card">
			<header><h2>Most recent logins</h2><span class="p-muted">{logins.length} {logins.length === 1 ? 'person has' : 'people have'} signed in</span></header>
			<div class="p-table-wrap">
				<table class="p-table logins">
					<thead><tr><th>Person</th><th>Role</th><th>Last login</th></tr></thead>
					<tbody>
						{#each logins as p (p.id)}
							<tr><td><Who id={p.id} /></td><td class="p-muted">{ROLES[p.role].label}</td><td title="{day(seen?.[p.id] ?? '')}, {time(seen?.[p.id] ?? '')}">{ago(seen?.[p.id] ?? '')}</td></tr>
						{:else}
							<tr><td colspan="3" class="p-muted">Nobody has signed in yet.</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{:else if tab === 'promptness' && prompt}
		<PromptnessView scores={prompt} />
	{:else if tab === 'atlas'}
		<AtlasView />
	{:else if tab === 'features'}
		<FeaturesView />
	{:else if tab === 'view'}
		<section class="p-card">
			<header><h2>View the portal as another role</h2></header>
			<ul class="p-list">
				{#each AS as account (account.id)}
					<li class="p-row as">
						<div>
							<strong>{account.label}</strong>
							<p class="p-small p-muted">{account.summary}</p>
						</div>
						<button title="Open the portal as the example {account.label.toLowerCase()} account" type="button" class="p-btn small" disabled={!!switching} on:click={() => viewAsRole(account.id)}>{switching === account.id ? 'Opening…' : `View as ${account.label.toLowerCase()}`}</button>
					</li>
				{/each}
			</ul>
			{#if switchError}<p class="p-pad p-error" role="alert">{switchError}</p>{/if}
		</section>
		{#if viewAnyone}
			<section class="p-card person">
				<header><h2>View the portal as a person</h2><span class="p-muted">{anyone.length}</span></header>
				<p class="p-pad p-small p-muted intro">You see the portal as that person sees it, with their real data. You can't change anything while you look, and only you have this.</p>
				<div class="find"><input class="p-input" type="search" bind:value={who} aria-label="Find a person to view as" placeholder="Find a person" /></div>
				<ul class="p-list scroll">
					{#each anyone as p (p.value)}
						<li class="p-row as">
							<div>
								<strong>{p.label}</strong>
								<p class="p-small p-muted">{p.detail}</p>
							</div>
							<button title="Open the portal as {p.label} sees it" type="button" class="p-btn small" disabled={!!switching} on:click={() => viewAsRole(p.value)}>{switching === p.value ? 'Opening…' : 'View as'}</button>
						</li>
					{:else}
						<li class="p-muted">Nobody matches.</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>

<style>
	.intro { margin: 0; padding-bottom: 4px; max-width: 70ch; }
	.as { gap: 16px; }
	.as p { margin: 2px 0 0; max-width: 60ch; }
	.as button { flex-shrink: 0; }
	.person { margin-top: 20px; }
	.person .find { padding-bottom: 4px; }
	.scroll .p-table :is(th, td) { text-align: left; vertical-align: middle; }
	.logins :is(th, td) { text-align: left; }
	.find { padding: 12px 16px 0; display: flex; flex-wrap: wrap; gap: 8px; }
	.find input { flex: 1; min-width: 140px; }
	.find select { width: auto; }
	.scroll { max-height: 560px; overflow-y: auto; }
	.scroll thead th { position: sticky; top: 0; background: var(--maia-card); z-index: 1; }
</style>
