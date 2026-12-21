<script lang="ts">
	// Operations: what whoever orders the food needs (the Operations title), and for exec
	// the setup checks and View as. Exec see every tab; the Operations title sees Food only.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, live, me } from '$lib/portal/store';
	import { ROLES, TERM, can, roleLabel, isExample, runsOperations, standing, type Person } from '$lib/portal/model';
	import { seesChecks } from '$lib/portal/checks';
	import { DIETARY, splitDietary } from '$lib/portal/dietary';
	import { WEEKDAYS, ago, clock, day, time } from '$lib/portal/format';
	import ChecksView from './ChecksView.svelte';
	import PromptnessView from './PromptnessView.svelte';
	import OrganizersView from './OrganizersView.svelte';
	import type { Promptness } from '$lib/portal/promptness';

	$: person = $me!;
	$: if (!runsOperations(person)) goto('/portal/', { replaceState: true });
	// View as needs the portal's server (auth/as), and is for exec signed in as themselves.
	$: viewAs = !!($page.data.portal as { viewAs?: boolean } | null)?.viewAs;
	// David alone is also offered every real person (session.ts); looking through one is read-only.
	$: viewAnyone = !!($page.data.portal as { viewAsAnyone?: boolean } | null)?.viewAsAnyone;
	let who = '';
	// Leave out records whose name is still an email address, like the "[Mailinglist]" ones.
	$: anyone = viewAnyone
		? $db.people.filter(p => !isExample(p.id) && p.id !== person.id && !p.name.includes('@') && p.name.toLowerCase().includes(who.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name))
		: [];
	// When each person last opened the portal, newest first: sent to exec only (seen.ts).
	$: seen = ($page.data.portal as { lastSeen?: Record<string, string> } | null)?.lastSeen;
	$: logins = $db.people.filter(p => seen?.[p.id]).sort((a, b) => seen![b.id].localeCompare(seen![a.id]));
	// How promptly each person answers Atlas and arrives to AISF sessions: exec only (promptness.ts).
	$: prompt = ($page.data.portal as { promptness?: Record<string, Promptness> } | null)?.promptness;
	$: tabs = [{ id: 'food', label: 'Food' }, ...($live && can(person.role, 'roles') ? [{ id: 'organizers', label: 'Organizers' }] : []), ...(seesChecks(person) ? [{ id: 'checks', label: 'Checks' }] : []), ...(seen ? [{ id: 'logins', label: 'Logins' }] : []), ...(prompt ? [{ id: 'promptness', label: 'Promptness' }] : []), ...(viewAs ? [{ id: 'view', label: 'View as' }] : [])];

	// One example account per role. They belong to nobody and see only example records (worlds.ts).
	const AS = [
		{ id: 'example-fellow', role: 'fellow' },
		{ id: 'example-member', role: 'member' },
		{ id: 'example-facilitator', role: 'organizer' },
		{ id: 'example-exec', role: 'exec' }
	] as const;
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
	$: tab = tabs.some(item => item.id === $page.url.searchParams.get('tab')) ? $page.url.searchParams.get('tab')! : 'food';
	const show = (id: string) => goto(id === 'food' ? '/portal/operations/' : `/portal/operations/?tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });

	const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);
	// One person's need as the choice from the list and anything else they wrote.
	const need = (p: Person) => splitDietary(p.dietary);
	// How many of a group need each choice, most common first, and who wrote something else.
	function tally(people: Person[]) {
		const counts = DIETARY.map(choice => ({ choice, n: people.filter(p => need(p).choices.includes(choice)).length })).filter(c => c.n).sort((a, b) => b.n - a.n);
		return { counts, notes: people.filter(p => need(p).other).sort(byName) };
	}
	// A cohort's session feeds its fellows and its facilitators.
	$: cohorts = $db.cohorts.slice().sort((a, b) => ((a.day + 4) % 7) - ((b.day + 4) % 7) || a.time.localeCompare(b.time)).map(cohort => {
		const people = $db.people.filter(p => p.cohortId === cohort.id || cohort.facilitatorIds.includes(p.id));
		return { cohort, eating: people.length, ...tally(people) };
	});
	// Active people, for member meetings and events open to everyone.
	$: active = $db.people.filter(p => standing(p) === 'active');
	$: overall = tally(active);
	$: recorded = active.filter(p => p.dietary).length;

	let search = '';
	let only = '';
	$: everyone = $db.people
		.filter(p => p.dietary && p.name.toLowerCase().includes(search.trim().toLowerCase()))
		.filter(p => !only || (only === 'other' ? need(p).other : need(p).choices.includes(only)))
		.sort(byName);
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

	{#if tab === 'organizers'}
		<OrganizersView />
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
	{:else if tab === 'view'}
		<section class="p-card">
			<header><h2>View the portal as another role</h2></header>
			<ul class="p-list">
				{#each AS as account (account.id)}
					<li class="p-row as">
						<div>
							<strong>{ROLES[account.role].label}</strong>
							<p class="p-small p-muted">{ROLES[account.role].summary}</p>
						</div>
						<button title="Open the portal as the example {ROLES[account.role].label.toLowerCase()} account" type="button" class="p-btn small" disabled={!!switching} on:click={() => viewAsRole(account.id)}>{switching === account.id ? 'Opening…' : `View as ${ROLES[account.role].label.toLowerCase()}`}</button>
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
					{#each anyone as p (p.id)}
						<li class="p-row as">
							<div>
								<strong>{p.name}</strong>
								<p class="p-small p-muted">{standing(p) === 'active' ? ROLES[p.role].label : roleLabel(p.role, standing(p))}</p>
							</div>
							<button title="Open the portal as {p.name} sees it" type="button" class="p-btn small" disabled={!!switching} on:click={() => viewAsRole(p.id)}>{switching === p.id ? 'Opening…' : 'View as'}</button>
						</li>
					{:else}
						<li class="p-muted">Nobody matches.</li>
					{/each}
				</ul>
			</section>
		{/if}
	{:else}
		<section class="p-card totals">
			<header><h2>Everyone active</h2><span class="p-muted">{active.length} people, {recorded} with a need recorded</span></header>
			<div class="p-pad">
				{#if overall.counts.length}
					<ul class="chips">{#each overall.counts as c}<li><strong>{c.n}</strong> {c.choice}</li>{/each}</ul>
				{:else}
					<p class="p-small p-muted">No restrictions from the list recorded.</p>
				{/if}
				{#if overall.notes.length}
					<h3>Allergies and other needs</h3>
					<ul class="notes">{#each overall.notes as p (p.id)}<li><Who id={p.id} /><span>{need(p).other}</span></li>{/each}</ul>
				{/if}
			</div>
		</section>

		<div class="p-grid two">
			<section class="p-card">
				<header><h2>AISF sessions</h2><span class="p-muted">{TERM.label}</span></header>
				<ul class="p-list">
					{#each cohorts as { cohort, eating, counts, notes } (cohort.id)}
						<li class="cohort">
							<div class="line">
								<strong>{cohort.id}</strong>
								<span class="p-muted">{WEEKDAYS[cohort.day]} {clock(cohort.time)}{cohort.room ? `, ${cohort.room}` : ''}</span>
								<span class="count" title="Fellows and facilitators in this cohort">{eating} people</span>
							</div>
							{#if counts.length || notes.length}
								{#if counts.length}<ul class="chips small">{#each counts as c}<li><strong>{c.n}</strong> {c.choice}</li>{/each}</ul>{/if}
								{#if notes.length}<ul class="notes">{#each notes as p (p.id)}<li><Who id={p.id} /><span>{need(p).other}</span></li>{/each}</ul>{/if}
							{:else}
								<p class="p-small p-muted">Nothing recorded</p>
							{/if}
						</li>
					{:else}
						<li class="p-muted">No cohorts this term.</li>
					{/each}
				</ul>
			</section>

			<section class="p-card">
				<header><h2>Everyone</h2><span class="p-muted">{everyone.length}</span></header>
				<div class="find">
					<input class="p-input" type="search" bind:value={search} aria-label="Find a person" placeholder="Find a person" />
					<select class="p-input" bind:value={only} aria-label="Show only one need">
						<option value="">Any need</option>
						{#each DIETARY as choice}<option value={choice}>{choice}</option>{/each}
						<option value="other">Allergies and other</option>
					</select>
				</div>
				<div class="p-table-wrap scroll">
					<table class="p-table">
						<thead><tr><th>Person</th><th>Role</th><th>Restriction</th><th class="l">Anything else</th></tr></thead>
						<tbody>
							{#each everyone as p (p.id)}
								<tr><td><Who id={p.id} /></td><td class="p-muted">{ROLES[p.role].label}</td><td>{need(p).choices.join(', ')}</td><td class="l fill">{need(p).other}</td></tr>
							{:else}
								<tr><td colspan="4" class="p-muted">Nobody matches.</td></tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		</div>
	{/if}
</div>

<style>
	.totals { margin-bottom: 20px; }
	.intro { margin: 0; padding-bottom: 4px; max-width: 70ch; }
	.as { gap: 16px; }
	.as p { margin: 2px 0 0; max-width: 60ch; }
	.as button { flex-shrink: 0; }
	.person { margin-top: 20px; }
	.person .find { padding-bottom: 4px; }
	.totals h3 { font-size: 14px; margin: 14px 0 6px; }
	.chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
	.chips li { padding: 3px 10px; border: 1px solid var(--maia-border); border-radius: 999px; font-size: 13px; }
	.chips.small li { padding: 1px 8px; font-size: 12px; }
	.cohort { display: flex; flex-direction: column; gap: 6px; }
	.cohort p { margin: 0; }
	.line { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
	.count { margin-left: auto; font-size: 13px; color: var(--maia-muted); }
	.notes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
	.notes li { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 12px; align-items: start; font-size: 14px; }
	.notes :global(.p-who) { text-align: left; }
	.scroll .p-table :is(th, td) { text-align: left; vertical-align: top; }
	.logins :is(th, td) { text-align: left; }
	.find { padding: 12px 16px 0; display: flex; flex-wrap: wrap; gap: 8px; }
	.find input { flex: 1; min-width: 140px; }
	.find select { width: auto; }
	.scroll { max-height: 560px; overflow-y: auto; }
	.scroll thead th { position: sticky; top: 0; background: var(--maia-card); z-index: 1; }
</style>
