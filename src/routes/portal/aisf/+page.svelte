<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, me } from '$lib/portal/store';
	import { TERM, currentWeek } from '$lib/portal/model';
	import { aisfHome, aisfViews } from '$lib/portal/aisf';
	import Fellowship from './Fellowship.svelte';
	import Sessions from './Sessions.svelte';
	import Board from './Board.svelte';
	import Roster from './Roster.svelte';
	import Cohort from './Cohort.svelte';
	import Feedback from './Feedback.svelte';
	import MemberApps from '../membership/Applications.svelte';
	import Insights from './Insights.svelte';

	// Fellows see their own cohort. Facilitators and exec see the whole fellowship,
	// laid out like the facilitator app: Sessions, People, Feedback.
	// The sidebar lists the same views; these tabs show where it does not (phones, collapsed sidebar).
	$: person = $me!;
	$: tabs = aisfViews($db, person);
	// Cohorts used to be a view of its own; old links to it open the Cohorts tab under Sessions.
	$: asked = $page.url.searchParams.get('view') ?? '';
	$: wanted = asked === 'cohorts' ? 'sessions' : asked;
	$: tab = tabs.some(item => item.id === wanted) ? wanted : aisfHome($db, person);
	const show = (id: string) => goto(`?view=${id}`, { replaceState: true, noScroll: true, keepFocus: true });

	// Sessions has three tabs: the board of every session in a week, one session's attendance, and one cohort across the term.
	const PARTS = [{ id: 'board', label: 'Board' }, { id: 'attendance', label: 'Attendance' }, { id: 'cohorts', label: 'Cohorts' }];
	$: part = asked === 'cohorts' ? 'cohorts' : PARTS.some(item => item.id === $page.url.searchParams.get('tab')) ? $page.url.searchParams.get('tab')! : $page.url.searchParams.get('cohort') ? 'attendance' : 'board';
	const showPart = (id: string) => goto(`?view=sessions&tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
	function openSession(id: string, n: number) {
		cohortId = id;
		week = n;
		goto(`?view=sessions&tab=attendance&cohort=${id}&week=${n}`, { replaceState: true, noScroll: true, keepFocus: true });
	}

	// The session the Sessions view shows.
	// A notice about a session links straight to it with ?cohort= and ?week=.
	let cohortId = $page.url.searchParams.get('cohort') ?? '';
	// A link to a cohort from elsewhere on this page (Insights, People) changes it too.
	$: linked = $page.url.searchParams.get('cohort');
	$: if (linked) cohortId = linked;
	let week = Number($page.url.searchParams.get('week')) || currentWeek();
</script>

<svelte:head><title>AISF | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>AI Safety Fundamentals<PageHelp /></h1>
			<p class="p-muted">{TERM.label}, {$db.people.filter(p => p.cohortId).length} fellows in {$db.cohorts.length} cohorts</p>
		</div>
		<a class="p-link out p-small" href="/aisf/">Curriculum</a>
	</div>

	{#if tabs.length > 1}
		<div class="p-tabs p-views" role="tablist">
			{#each tabs as item}
				<button role="tab" aria-selected={tab === item.id} on:click={() => show(item.id)}>{item.label}</button>
			{/each}
		</div>
	{/if}

	{#key tab}
		<div in:fly={{ y: 8, duration: 200 }}>
			{#if tab === 'mine'}<Fellowship />
			{:else if tab === 'sessions'}
				<div class="p-tabs" role="tablist" aria-label="Sessions">
					{#each PARTS as item}<button role="tab" aria-selected={part === item.id} on:click={() => showPart(item.id)}>{item.label}</button>{/each}
				</div>
				{#if part === 'board'}<Board bind:week open={openSession} />
				{:else if part === 'attendance'}<Sessions bind:cohortId bind:week board={() => showPart('board')} />
				{:else}<Cohort bind:cohortId />{/if}
			{:else if tab === 'people'}<Roster />
			{:else if tab === 'feedback'}<Feedback />
			{:else if tab === 'insights'}<Insights />
			{:else if tab === 'membership'}<MemberApps />
			{:else}
				<div class="p-card p-pad">
					<p>You are not in a cohort this term. The <a class="p-link" href="/aisf/">curriculum</a> is public, and the next AISF runs in SP'27.</p>
				</div>
			{/if}
		</div>
	{/key}
</div>
