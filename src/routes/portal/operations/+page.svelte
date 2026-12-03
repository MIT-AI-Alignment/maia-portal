<script lang="ts">
	// Operations: what whoever orders the food and sets up the rooms needs in one place.
	// Dietary restrictions by AISF cohort and for everyone else, every event coming up,
	// every form and the handbook. For the Operations title and exec (runsOperations).
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, me } from '$lib/portal/store';
	import { ROLES, TERM, runsOperations, weekRange, type Person, type PortalEvent } from '$lib/portal/model';
	import { cohortSessions } from '$lib/portal/actions';
	import { FORMS } from '$lib/portal/forms';
	import { CHAPTERS, HANDBOOK } from '$lib/portal/handbook';
	import { WEEKDAYS, clock } from '$lib/portal/format';

	const TABS = [
		{ id: 'dietary', label: 'Dietary' },
		{ id: 'schedule', label: 'Schedule' },
		{ id: 'forms', label: 'Forms' },
		{ id: 'handbook', label: 'Handbook' }
	];

	$: person = $me!;
	$: if (!runsOperations(person)) goto('/portal/', { replaceState: true });
	$: tab = TABS.some(item => item.id === $page.url.searchParams.get('tab')) ? $page.url.searchParams.get('tab')! : 'dietary';
	const show = (id: string) => goto(id === 'dietary' ? '/portal/operations/' : `/portal/operations/?tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });

	const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);
	// A cohort's session feeds its fellows and its facilitators.
	$: cohorts = $db.cohorts.slice().sort((a, b) => ((a.day + 4) % 7) - ((b.day + 4) % 7) || a.time.localeCompare(b.time)).map(cohort => {
		const people = $db.people.filter(p => p.cohortId === cohort.id || cohort.facilitatorIds.includes(p.id));
		return { cohort, eating: people.length, needs: people.filter(p => p.dietary).sort(byName) };
	});
	let search = '';
	$: everyone = $db.people.filter(p => p.dietary && p.name.toLowerCase().includes(search.trim().toLowerCase())).sort(byName);
	$: recorded = $db.people.filter(p => p.dietary).length;

	$: calendar = ($page.data.calendar ?? []) as PortalEvent[];
	$: now = new Date().toISOString();
	$: all = [
		...$db.events,
		...$db.cohorts.flatMap(cohort => cohortSessions($db, cohort.id, TERM.weeks, week => weekRange(week).start)),
		...calendar
	].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
	$: coming = all.filter(event => (event.end ?? event.start) >= now);
	$: held = all.filter(event => (event.end ?? event.start) < now).reverse().slice(0, 12);

	const groups = [...new Set(CHAPTERS.map(chapter => chapter.group))];
	const chaptersIn = (group: string) => CHAPTERS.filter(chapter => chapter.group === group).map(chapter => HANDBOOK.find(doc => doc.id === chapter.id)).filter(doc => !!doc);
</script>

<svelte:head><title>Operations | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<h1>Operations</h1>
	</div>

	<div class="p-tabs" role="tablist">
		{#each TABS as item}<button role="tab" aria-selected={tab === item.id} on:click={() => show(item.id)}>{item.label}</button>{/each}
	</div>

	{#if tab === 'dietary'}
		<div class="p-grid two">
			<section class="p-card">
				<header><h2>AISF sessions</h2><span class="p-muted">{TERM.label}</span></header>
				<ul class="p-list">
					{#each cohorts as { cohort, eating, needs } (cohort.id)}
						<li class="cohort">
							<div class="line">
								<strong>{cohort.id}</strong>
								<span class="p-muted">{WEEKDAYS[cohort.day]} {clock(cohort.time)}{cohort.room ? `, ${cohort.room}` : ''}</span>
								<span class="count" title="Fellows and facilitators in this cohort">{eating} people</span>
							</div>
							{#if needs.length}
								<ul class="needs">
									{#each needs as p (p.id)}<li><Who id={p.id} /><span>{p.dietary}</span></li>{/each}
								</ul>
							{:else}
								<p class="p-small p-muted">No restrictions recorded</p>
							{/if}
						</li>
					{:else}
						<li class="p-muted">No cohorts this term.</li>
					{/each}
				</ul>
			</section>

			<section class="p-card">
				<header><h2>Everyone</h2><span class="p-muted">{recorded} with a restriction</span></header>
				<div class="find"><input class="p-input" type="search" bind:value={search} aria-label="Find a person" placeholder="Find a person" /></div>
				<div class="p-table-wrap scroll">
					<table class="p-table">
						<thead><tr><th>Person</th><th>Role</th><th>Cannot eat</th></tr></thead>
						<tbody>
							{#each everyone as p (p.id)}
								<tr><td><Who id={p.id} /></td><td class="p-muted">{ROLES[p.role].label}</td><td>{p.dietary}</td></tr>
							{:else}
								<tr><td colspan="3" class="p-muted">{recorded ? 'Nobody by that name has one recorded.' : 'No restrictions recorded yet.'}</td></tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		</div>
	{:else if tab === 'schedule'}
		<section class="p-card narrow">
			<header><h2>Upcoming</h2><span class="p-muted">{coming.length}</span></header>
			<ul class="p-list">
				{#each coming as event (event.id)}<li><EventRow {event} own={false} /></li>{:else}<li class="p-muted">Nothing is scheduled.</li>{/each}
			</ul>
		</section>
		{#if held.length}
			<section class="p-card narrow past">
				<header><h2>Past</h2></header>
				<ul class="p-list">{#each held as event (event.id)}<li><EventRow {event} own={false} /></li>{/each}</ul>
			</section>
		{/if}
	{:else if tab === 'forms'}
		<section class="p-card narrow">
			<header><h2>Forms</h2><span class="p-muted">{FORMS.length}</span></header>
			<ul class="p-list">
				{#each FORMS as form (form.url)}
					<li class="form">
						<a class="p-link" href={form.url} target="_blank" rel="noopener" title="Open the {form.label.toLowerCase()} form in a new tab">{form.label}</a>
						<span class="p-small p-muted">{form.about}{form.members ? '. For members and up' : ''}</span>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<div class="chapters">
			{#each groups as group (group)}
				<section class="p-card">
					<header><h2>{group}</h2></header>
					<ul class="p-list">
						{#each chaptersIn(group) as doc (doc.id)}
							<li class="form">
								<a class="p-link" href="/portal/handbook/#{doc.id}">{doc.title}</a>
								<span class="p-small p-muted">{doc.summary}</span>
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>
	{/if}
</div>

<style>
	.narrow { max-width: 760px; }
	.past { margin-top: 16px; }
	.cohort { display: flex; flex-direction: column; gap: 6px; }
	.cohort p { margin: 0; }
	.line { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
	.count { margin-left: auto; font-size: 13px; color: var(--maia-muted); }
	.needs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
	.needs li { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 12px; align-items: start; font-size: 14px; }
	.needs :global(.p-who) { text-align: left; }
	.scroll .p-table :is(th, td) { text-align: left; vertical-align: top; }
	.find { padding: 12px 16px 0; }
	.scroll { max-height: 560px; overflow-y: auto; }
	.scroll thead th { position: sticky; top: 0; background: var(--maia-card); z-index: 1; }
	.form { display: flex; flex-direction: column; gap: 2px; }
	.chapters { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; align-items: start; }
</style>
