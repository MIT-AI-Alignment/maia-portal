<script lang="ts">
	// Home: the next events as the rows Events has, with anything due on its day among them, then the feed (feed.ts).
	// What is waiting on this person is under the bell in the corner (DutyFlags.svelte).
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import MyCode from '$lib/portal/components/MyCode.svelte';
	import { db, me } from '$lib/portal/store';
	import { TERM, currentWeek, termOver } from '$lib/portal/model';
	import type { PortalEvent } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { dayNumber, longDay, monthShort, shortDay, time } from '$lib/portal/format';
	import { eventsOpen, insider, postsOpen, withoutLoose } from '$lib/portal/opening';
	import { pulseEvents } from '$lib/portal/pulse';
	import { isMeeting } from '$lib/portal/meetings';
	import Feed from '$lib/portal/components/Feed.svelte';
	import { coming, dues } from '$lib/portal/home';

	export let data;

	const now = new Date();
	const over = termOver();
	const week = currentWeek();

	$: person = $me!;
	$: schedule = scheduleFor($db, person, data.calendar);
	$: forum = postsOpen(person);

	// The next day Biweekly Briefs are due is on the list too, for everyone who sees projects, as on Events.
	$: briefs = insider(person) ? pulseEvents($db.projects, person, now).slice(0, 1) : [];
	// Home is where people without the Events page see what is coming, so it lists more for them.
	$: stops = coming([...schedule, ...briefs].sort((a, b) => a.start.localeCompare(b.start)), dues(withoutLoose($db), person, [], forum, now).dated, now, eventsOpen(person) ? 6 : 20);
	// Checking in by code is for AISF sessions and member meetings, from an hour before until the end.
	const codeOpen = (event: PortalEvent) => (event.source === 'aisf' || isMeeting(event)) && Date.parse(event.start) - 3600e3 <= now.getTime() && now.getTime() <= Date.parse(event.end ?? event.start);

	// Someone waiting on a membership decision sees that their application was submitted.
	$: applied = $db.membership.filter(m => m.personId === person.id && m.status === 'pending').sort((a, b) => b.at.localeCompare(a.at));
</script>

<svelte:head><title>Home | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>{longDay(now)}<PageHelp /></h1>
			<p class="p-muted">
				{person.name}{#if !over && (person.cohortId || person.role !== 'member')}, AISF {TERM.label}, week {week} of {TERM.weeks}{/if}
			</p>
		</div>
	</div>

	{#if applied.length}
		<section class="p-card applied">
			{#each applied as item (item.id)}
				<div class="p-row"><span>MAIA membership application</span><span class="p-ok">Submitted on {shortDay(item.at)}</span></div>
				{#if item.answers.length}
					<details class="answers">
						<summary title="Read what you sent">What you submitted</summary>
						{#each item.answers as answer}<h3>{answer.label}</h3><p>{answer.text}</p>{/each}
					</details>
				{/if}
			{/each}
		</section>
	{/if}

	<div class="home">
		<section class="upcoming" aria-labelledby="upcoming-title">
			<div class="top-line"><h2 id="upcoming-title">Upcoming</h2>{#if eventsOpen(person)}<a class="p-link p-small" href="/portal/events/">All events</a>{/if}</div>
			{#if stops.length}
				<ul class="p-card p-list">
					{#each stops as stop (stop.kind === 'event' ? stop.event.id : stop.due.href + stop.due.text)}
						<li>
							{#if stop.kind === 'event'}
								<EventRow event={stop.event} faces />
								{#if codeOpen(stop.event)}<div class="code"><MyCode button="Check in" /></div>{/if}
							{:else}
								<div class="due">
									<div class="date" aria-hidden="true"><span>{monthShort(stop.at)}</span><strong class="p-num">{dayNumber(stop.at)}</strong></div>
									<div class="what"><strong>{stop.due.text}</strong><span class="p-small p-muted">{shortDay(stop.at).split(',')[0]} by {time(stop.at)}</span></div>
									<a class="p-btn small" href={stop.due.href}>{stop.due.action}</a>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{:else if !data.calendarFailed}<p class="none">No events are on the calendar yet.</p>{/if}
			{#if data.calendarFailed}<p class="none">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}
		</section>

		<Feed {person} {forum} />
	</div>
</div>

<style>
	.applied { display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; margin-bottom: 16px; font-size: 14.5px; }
	.answers { font-size: 14.5px; }
	.answers summary { cursor: pointer; color: var(--maia-accent); width: fit-content; }
	.answers h3 { margin: 12px 0 2px; font-size: 13.5px; font-weight: 600; }
	.answers p { margin: 0; white-space: pre-wrap; color: color-mix(in srgb, var(--maia-ink) 78%, transparent); }

	.home { display: flex; flex-direction: column; gap: 32px; }
	.upcoming { display: flex; flex-direction: column; gap: 12px; }
	.top-line { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }
	.none { margin: 0; color: var(--maia-muted); }

	/* Laid out as an event's row is, so the dates and the buttons line up. */
	.due { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 12px; align-items: start; }
	.date { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.15; }
	.date span { font-size: 12px; color: var(--maia-muted); }
	.date strong { font-size: 18px; font-weight: 600; }
	.what { display: flex; flex-direction: column; min-width: 0; }
	.what strong { font-weight: 600; }
	.code { margin: 8px 0 2px 68px; }
	.code:empty { display: none; }
	@media (max-width: 560px) { .due { grid-template-columns: 44px minmax(0, 1fr) auto; } .code { margin-left: 56px; } }
</style>
