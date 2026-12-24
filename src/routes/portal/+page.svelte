<script lang="ts">
	// Home: the next event as a ticket with the feed (feed.ts) under it, and beside them, staying in view, what is
	// waiting on this person and the events after the first. One column on a phone: the ticket, then the feed. What is
	// waiting is under the bell there, and the rest of the events on Events, or here for whoever has no Events page or no ticket.
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import Ticket from '$lib/portal/components/Ticket.svelte';
	import Todos from '$lib/portal/components/Todos.svelte';
	import { db, me } from '$lib/portal/store';
	import { TERM, currentWeek, termOver } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { longDay, shortDay, time } from '$lib/portal/format';
	import { eventsOpen, insider, notOpen, postsOpen, withoutLoose } from '$lib/portal/opening';
	import { aboutThanks, notices } from '$lib/portal/notices';
	import { pulseEvents } from '$lib/portal/pulse';
	import Feed from '$lib/portal/components/Feed.svelte';
	import UndatedRow from '$lib/portal/components/UndatedRow.svelte';
	import { undated, withUndated } from '$lib/portal/undated';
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
	$: whole = eventsOpen(person);
	$: ahead = coming([...schedule, ...briefs].sort((a, b) => a.start.localeCompare(b.start)), [], now, whole ? 7 : 21).flatMap(stop => (stop.kind === 'event' ? [stop.event] : []));
	$: next = ahead.find(event => event.source !== 'updates');
	$: planned = undated(schedule, now);
	// With nothing on the calendar, the first event that is planned but has no date yet takes the ticket.
	$: tba = next ? undefined : planned.find(item => item.from);
	$: ticket = next ?? (tba && { id: tba.id, title: tba.title, start: tba.from!, audience: 'everyone' as const, source: 'calendar' as const });
	$: rest = withUndated(ahead.filter(event => event !== next), planned.filter(item => item !== tba));
	// What the bell lists, then forecasts and polls that close soon.
	$: todos = [
		...notices($db, person).filter(item => !aboutThanks(item) && !notOpen(person, item.href)),
		...dues(withoutLoose($db), person, [], forum, now).dated.map(({ text, href, action, at }) => ({ text, href, action, note: `${shortDay(at).split(',')[0]} by ${time(at)}` }))
	];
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

	<div class="home">
		{#if ticket}<section class="next" aria-labelledby="next-title">
			<Ticket event={ticket} {tba} {now}>{#if whole}<a class="p-link p-small narrow" href="/portal/events/">All events</a>{/if}</Ticket>
		</section>{/if}

		<aside aria-label="To do and coming up">
			{#if todos.length}<section class="todo" aria-labelledby="todo-title">
				<div class="top-line"><h2 id="todo-title">To do</h2></div>
				<div class="p-card box"><Todos items={todos} /></div>
			</section>{/if}
			<section class="coming" class:whole={whole && !!ticket} aria-labelledby="coming-title">
				<div class="top-line"><h2 id="coming-title">Coming up</h2>{#if whole}<a class="p-link p-small" href="/portal/events/">All events</a>{/if}</div>
				{#if rest.length}
					<ul class="p-card p-list">{#each rest as row (row.id)}<li>{#if row.event}<EventRow event={row.event} faces />{:else}<UndatedRow item={row.tba} />{/if}</li>{/each}</ul>
				{:else if !data.calendarFailed}<p class="none">{ticket ? 'Nothing else is on the calendar yet.' : 'No events are on the calendar yet.'}</p>{/if}
				{#if data.calendarFailed}<p class="none p-small">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}
			</section>
		</aside>

		<div class="stream"><Feed {person} {forum} /></div>
	</div>
</div>

<style>

	.home { display: grid; grid-template-columns: minmax(0, 1fr); gap: 28px; }
	.top-line { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
	aside { display: contents; }
	.box { padding: 3px 16px; }
	.none { margin: 0; color: var(--maia-muted); }
	.none + .none, ul + .none { margin-top: 10px; }

	/* One column: to-dos stay under the bell, and events after the first on Events. */
	@media (max-width: 1079.9px) { .todo, .coming.whole { display: none; } }
	/* The width is SIDE_BY_SIDE in home.ts, which the bell goes by. */
	@media (min-width: 1080px) {
		.home { grid-template-columns: minmax(0, 1fr) 336px; grid-template-rows: auto 1fr; column-gap: 32px; }
		.next, .stream { grid-column: 1; }
		.narrow { display: none; }
		/* Stays in view beside the feed. Longer than the screen, it scrolls by itself. */
		aside {
			grid-column: 2; grid-row: 1 / span 2; align-self: start; position: sticky; top: 20px; max-height: calc(100vh - 40px); overflow-y: auto; overscroll-behavior: contain;
			scrollbar-width: thin; scrollbar-color: var(--maia-border) transparent; display: flex; flex-direction: column; gap: 28px;
		}
	}
</style>
