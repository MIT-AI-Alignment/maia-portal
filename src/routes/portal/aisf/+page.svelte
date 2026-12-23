<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { fly } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, me } from '$lib/portal/store';
	import { TERM, currentWeek } from '$lib/portal/model';
	import { SITE } from '$lib/portal/site';
	import { aisfHome, aisfViews, leadsAisf } from '$lib/portal/aisf';
	import Fellowship from './Fellowship.svelte';
	import Sessions from './Sessions.svelte';
	import Board from './Board.svelte';
	import Overview from './Overview.svelte';
	import Roster from './Roster.svelte';
	import Term from './Term.svelte';
	import Feedback from './Feedback.svelte';
	import Insights from './Insights.svelte';
	import FoodList from '$lib/portal/components/FoodList.svelte';
	import { pastAisf, shortTerm } from '$lib/portal/history';
	import { WEEKDAYS, clock } from '$lib/portal/format';

	// Fellows see their own cohort. Facilitators and exec see the whole fellowship: Attendance,
	// Membership and Feedback, each with tabs.
	// The sidebar lists the same views; these tabs show where it does not (phones, collapsed sidebar).
	$: person = $me!;
	// Totals leave out the example cohort and its people.
	$: tabs = aisfViews($db, person);
	// Cohorts, People and Sessions used to be views of their own; old links to them open the matching tab under Attendance.
	$: asked = $page.url.searchParams.get('view') ?? '';
	$: askedTab = $page.url.searchParams.get('tab') ?? '';
	$: wanted = ['cohorts', 'people', 'sessions'].includes(asked) ? 'attendance' : asked;
	$: lead = leadsAisf($db, person);
	$: past = pastAisf(person);
	$: tab = tabs.some(item => item.id === wanted) ? wanted : aisfHome($db, person);
	// Facilitators' view of their fellows' membership applications moved to Applications.
	$: if (asked === 'membership') goto('/portal/membership/', { replaceState: true });
	const show = (id: string) => goto(`?view=${id}`, { replaceState: true, noScroll: true, keepFocus: true });

	// Attendance: Fellows (one session to mark, with its cohort's term below), Facilitators (who can make each
	// session and who is covering), and for exec and AISF leads, Everyone (every fellow across cohorts).
	// Overview, last, is every session's numbers for a week.
	$: PARTS = [{ id: 'fellows', label: 'Fellows' }, { id: 'facilitators', label: 'Facilitators' }, ...(lead ? [{ id: 'everyone', label: 'Everyone' }] : []), { id: 'overview', label: 'Overview' }];
	$: askedPart = asked === 'people' ? 'everyone' : asked === 'sessions' && !$page.url.searchParams.get('cohort') && askedTab !== 'attendance' ? 'facilitators' : askedTab;
	$: part = PARTS.some(item => item.id === askedPart) ? askedPart : 'fellows';
	const showPart = (id: string) => goto(`?view=attendance&tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
	// Feedback: Sessions (each session's feedback, closed until opened) and Summary (one cohort across the term).
	// Old links to the Term tab open Summary.
	const FEEDBACK = [{ id: 'sessions', label: 'Sessions' }, { id: 'summary', label: 'Summary' }];
	$: feedbackPart = askedTab === 'summary' || askedTab === 'term' ? 'summary' : 'sessions';
	const showFeedback = (id: string) => goto(`?view=feedback&tab=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
	function openSession(id: string, n: number) {
		cohortId = id;
		week = n;
		goto(`?view=attendance&tab=fellows&cohort=${id}&week=${n}`, { replaceState: true, noScroll: true, keepFocus: true });
	}

	// Operations: each cohort's session, which feeds its fellows and its facilitators.
	$: sittings = $db.cohorts.slice().sort((a, b) => ((a.day + 4) % 7) - ((b.day + 4) % 7) || a.time.localeCompare(b.time)).map(c => ({
		id: c.id, name: c.id, when: `${WEEKDAYS[c.day]} ${clock(c.time)}${c.room ? `, ${c.room}` : ''}`,
		people: $db.people.filter(p => p.cohortId === c.id || c.facilitatorIds.includes(p.id))
	}));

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
		<a class="p-link out p-small" href="{SITE}/aisf/">Curriculum</a>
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
			{:else if tab === 'attendance'}
				<div class="p-tabs" role="tablist" aria-label="Attendance">
					{#each PARTS as item}<button role="tab" aria-selected={part === item.id} on:click={() => showPart(item.id)}>{item.label}</button>{/each}
				</div>
				{#if part === 'fellows'}
					<div class="p-stack">
						<Sessions bind:cohortId bind:week board={() => showPart('facilitators')} />
						<Roster cohort={cohortId} {week} pick={n => (week = n)} />
					</div>
				{:else if part === 'facilitators'}<Board bind:week open={openSession} />
				{:else if part === 'overview'}<!-- Every cohort's session for a week: who is joining, away and expected. A row opens that session. --><Overview open={openSession} />
				{:else}<Roster />{/if}
			{:else if tab === 'feedback'}
				<div class="p-tabs" role="tablist" aria-label="Feedback">
					{#each FEEDBACK as item}<button role="tab" aria-selected={feedbackPart === item.id} on:click={() => showFeedback(item.id)}>{item.label}</button>{/each}
				</div>
				{#if feedbackPart === 'sessions'}<Feedback />{:else}<Term bind:cohortId />{/if}
			{:else if tab === 'insights'}<Insights />
			{:else if tab === 'operations'}<FoodList {sittings} empty="No cohorts this term." />
			{:else}
				<div class="p-stack">
				{#if past.length}
					<section class="p-card">
						<header><h2>Your earlier terms</h2></header>
						<ul class="p-list">
							{#each past as item}<li class="p-row"><span>{item.what}{#if item.cohort}<span class="p-small p-muted">, cohort {item.cohort}</span>{/if}</span><span class="p-muted">{shortTerm(item.when ?? '')}</span></li>{/each}
						</ul>
					</section>
				{/if}
				<div class="p-card p-pad">
					<p>You are not in a cohort this term. The <a class="p-link" href="{SITE}/aisf/">curriculum</a> is public.</p>
				</div>
				</div>
			{/if}
		</div>
	{/key}
</div>

