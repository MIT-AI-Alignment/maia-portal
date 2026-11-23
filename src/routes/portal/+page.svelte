<script lang="ts">
	import { db, me, peopleById } from '$lib/portal/store';
	import { ROLES, TERM, currentWeek, termOver } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { ago, dayKey, day, percent, shortDay } from '$lib/portal/format';
	import { mean, scored } from '$lib/portal/brier';
	import MonthCalendar from '$lib/portal/components/MonthCalendar.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	export let data;

	const nowIso = new Date().toISOString();
	let selected = dayKey(new Date());

	$: person = $me!;
	$: schedule = scheduleFor($db, person, data.calendar);
	$: upcoming = schedule.filter(event => (event.end ?? event.start) >= nowIso).slice(0, 5);
	$: onSelected = schedule.filter(event => dayKey(event.start) === selected);
	$: going = new Set(schedule.filter(event => ($db.rsvps[event.id] ?? []).includes(person.id) || event.source === 'aisf').map(event => event.id));

	$: week = currentWeek();
	const over = termOver();
	$: formDone = $db.forms.some(form => form.personId === person.id && form.week === week);
	$: facilitating = $db.cohorts.filter(cohort => cohort.facilitatorIds.includes(person.id));

	$: open = $db.questions.filter(q => q.outcome === undefined && q.closes > nowIso).sort((a, b) => a.closes.localeCompare(b.closes));
	$: myForecasts = new Map($db.forecasts.filter(f => f.personId === person.id).map(f => [f.questionId, f.p]));
	$: myBrier = mean(scored(person.id, $db.questions, $db.forecasts).map(item => item.score));

	// Recent activity across the portal, newest first.
	$: activity = [
		...$db.comments.map(c => ({
			at: c.createdAt, who: c.authorId, href: `/portal/forum/${c.postId}/#c-${c.id}`,
			text: `${c.parentId ? 'replied' : 'commented'} on ${$db.posts.find(p => p.id === c.postId)?.title ?? 'a post'}`
		})),
		...$db.annotations.map(a => ({
			at: a.createdAt, who: a.authorId, href: `/portal/forum/${a.postId}/`,
			text: a.note ? 'left a margin note' : 'reacted to a line'
		})),
		...$db.posts.map(p => ({ at: p.createdAt, who: p.authorId, href: `/portal/forum/${p.id}/`, text: `posted ${p.title}` }))
	].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7);
</script>

<svelte:head><title>Dashboard · MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>{person.name.split(' ')[0]}’s dashboard</h1>
			<p class="p-muted">{day(new Date())}{#if !over} · AISF {TERM.label}, week {week} of {TERM.weeks}{/if}</p>
		</div>
		<a class="role" href="/portal/account/" title={ROLES[person.role].summary}>
			Signed in as <RoleTag role={person.role} />
		</a>
	</div>

	<div class="p-grid two">
		<div class="p-stack">
			{#if (person.cohortId || facilitating.length) && !over}
				<section class="p-card">
					<header><h2>AISF this week</h2><a class="p-link p-small" href="/portal/aisf/">Open AISF</a></header>
					<ul class="p-list">
						{#if person.cohortId}
							<li class="p-row">
								<span>Week {week} form for cohort {person.cohortId}</span>
								{#if formDone}<span class="p-ok p-small">Submitted</span>
								{:else}<a class="p-btn small primary" href="/portal/aisf/">Fill in</a>{/if}
							</li>
						{/if}
						{#each facilitating as cohort}
							{@const fellows = $db.people.filter(p => p.cohortId === cohort.id)}
							{@const marked = $db.register.filter(r => r.week === week && fellows.some(f => f.id === r.personId)).length}
							<li class="p-row">
								<span>Cohort {cohort.id} register, week {week}</span>
								<span class="p-small p-muted">{marked} of {fellows.length} marked</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			<section class="p-card">
				<header><h2>Coming up</h2><a class="p-link p-small" href="/portal/events/">All events</a></header>
				{#if upcoming.length}
					<ul class="p-list">{#each upcoming as event (event.id)}<li><EventRow {event} /></li>{/each}</ul>
				{:else}
					<p class="p-empty">Nothing scheduled.</p>
				{/if}
			</section>

			<section class="p-card">
				<MonthCalendar events={schedule} bind:selected {going} />
				<ul class="p-list day">
					{#each onSelected as event (event.id)}<li><EventRow {event} /></li>
					{:else}<li class="p-muted">No events on {shortDay(selected)}.</li>{/each}
				</ul>
				{#if data.calendarFailed}<p class="p-empty p-small">The public MAIA calendar could not be loaded, so only portal events are shown.</p>{/if}
			</section>
		</div>

		<div class="p-stack">
			<section class="p-card">
				<header><h2>Forecasts</h2><a class="p-link p-small" href="/portal/forecasts/">All questions</a></header>
				<ul class="p-list">
					<li class="p-row">
						<span>Your Brier score</span>
						<span class="p-num">{myBrier === undefined ? 'No resolved forecasts' : myBrier.toFixed(3)}</span>
					</li>
					{#each open.slice(0, 4) as question (question.id)}
						<li>
							<a class="question" href="/portal/forecasts/#{question.id}">{question.title}</a>
							<div class="p-small p-muted">
								Closes {shortDay(question.closes)} ·
								{#if myForecasts.has(question.id)}you said <span class="p-num">{percent(myForecasts.get(question.id) ?? 0)}</span>
								{:else}<span class="p-warn">no forecast yet</span>{/if}
							</div>
						</li>
					{/each}
				</ul>
			</section>

			<section class="p-card">
				<header><h2>Recent activity</h2><a class="p-link p-small" href="/portal/forum/">Forum</a></header>
				<ul class="p-list">
					{#each activity as item}
						<li>
							<a href={item.href} class="activity">
								<strong>{$peopleById.get(item.who)?.name ?? 'Someone'}</strong> {item.text}
							</a>
							<div class="p-small p-muted">{ago(item.at)}</div>
						</li>
					{/each}
				</ul>
			</section>
		</div>
	</div>
</div>

<style>
	.role { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--maia-muted); }
	.day { border-top: 1px solid var(--maia-border); }
	.question, .activity { display: block; }
	.question { font-weight: 600; }
	.question:hover, .activity:hover { color: var(--maia-accent); }
	strong { font-weight: 600; }
</style>
