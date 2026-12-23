<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, dismissNotice, me, canSee } from '$lib/portal/store';
	import EventCheckIn from './EventCheckIn.svelte';
	import { isMeeting } from '$lib/portal/meetings';
	import { runsCheckin } from '$lib/portal/actions';
	import { page } from '$app/stores';
	import { can } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { dayKey, relativeDay, shortDay } from '$lib/portal/format';
	import EventCalendar from '$lib/portal/components/EventCalendar.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import { addsEvents } from '$lib/portal/events';
	import { pulseEvents } from '$lib/portal/pulse';
	import { editing } from '$lib/portal/eventEdit';

	export let data;

	const nowIso = new Date().toISOString();
	let tab: 'upcoming' | 'past' | 'checkin' = 'upcoming';
	// What the calendar is on: a day, or a week or month other than the present one. Null lists everything coming up.
	let range: { from: string; to: string } | null = null;
	let calendar: EventCalendar;
	let checkinEvent = '';

	$: person = $me!;
	// The dates project updates are due sit among the events, for everyone who sees projects.
	$: schedule = [...scheduleFor($db, person, data.calendar), ...(can(person.role, 'projects') ? pulseEvents($db.projects, person) : [])].sort((a, b) => a.start.localeCompare(b.start));
	$: upcoming = schedule.filter(event => (event.end ?? event.start) >= nowIso);
	$: past = schedule.filter(event => event.source !== 'updates' && (event.end ?? event.start) < nowIso).reverse();
	$: going = new Set(schedule.filter(event => ($db.rsvps[event.id] ?? []).includes(person.id) || event.source === 'aisf').map(event => event.id));

	// Organizers check people in to any event; people on an event's project to that event. Member meetings
	// from MAIA's calendar are here too, since they count towards members' meetings.
	$: portalEvents = [
		...$db.events.filter(event => canSee(event.audience, person.role)),
		...(data.calendar ?? []).filter(event => isMeeting(event) && !$db.events.some(item => item.id === event.id))
	].filter(event => runsCheckin($db, person, event.id)).sort((a, b) => a.start.localeCompare(b.start));
	$: canCheckIn = can(person.role, 'checkin') || portalEvents.length > 0;
	// ?tab=checkin&event=<id> opens the sheet for one event, e.g. from the Member meetings page.
	// Read once per address, so a Check-in button on an event row here opens that event's sheet too.
	let seen = '';
	let commentsOn = '';
	$: if ($page.url.search !== seen) {
		seen = $page.url.search;
		if ($page.url.searchParams.get('tab') === 'checkin') {
			tab = 'checkin';
			checkinEvent = $page.url.searchParams.get('event') ?? checkinEvent;
		}
		// ?comments=<id> opens an event's comments, from the button under one in Slack.
		commentsOn = $page.url.searchParams.get('comments') ?? '';
		if (commentsOn) tab = past.some(event => event.id === commentsOn) ? 'past' : 'upcoming';
	}
	let scanning = $page.url.searchParams.get('scan') === '1';
	$: if (!checkinEvent && portalEvents.length) {
		checkinEvent = (portalEvents.find(event => dayKey(event.start) >= dayKey(new Date())) ?? portalEvents[portalEvents.length - 1]).id;
	}
	$: sheet = portalEvents.find(event => event.id === checkinEvent);
	$: adds = addsEvents($db, person);

	// Google does not say who has added a calendar, so the portal goes by "I've added it", here or on the setup page.
	$: hasAdded = new Set((person.dismissed ?? []).filter(key => key.startsWith('calendar:')).map(key => key.slice('calendar:'.length)));
	$: toAdd = data.calendars.filter(calendar => !hasAdded.has(calendar.key));
	$: added = data.calendars.filter(calendar => hasAdded.has(calendar.key));
	// Calendars opened in Google from here: the row then asks whether it worked.
	let opened = new Set<string>();

	// Everything coming up, by month, or the days the calendar is on.
	$: listed = range ? schedule.filter(event => dayKey(event.start) >= range!.from && dayKey(event.start) <= range!.to) : upcoming;
	$: months = listed.reduce((groups, event) => {
		const label = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'America/New_York' }).format(new Date(event.start.length === 10 ? event.start + 'T12:00:00Z' : event.start));
		const last = groups[groups.length - 1];
		if (last?.label === label) last.events.push(event);
		else groups.push({ label, events: [event] });
		return groups;
	}, [] as { label: string; events: typeof upcoming }[]);
</script>

<svelte:head><title>Events | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Events<PageHelp /></h1>
		</div>
		<div class="top">
			<a title="See which events you were checked in to" class="p-btn" href="/portal/attendance/">Your attendance</a>
			{#if adds}<button type="button" class="p-btn primary" title="Put an event on the schedule for one of your projects, or for all members" on:click={() => editing.set('new')}>Add event</button>{/if}
		</div>
	</div>

	<div class="p-tabs" role="tablist">
		<button role="tab" aria-selected={tab === 'upcoming'} on:click={() => (tab = 'upcoming')}>Upcoming</button>
		<button role="tab" aria-selected={tab === 'past'} on:click={() => (tab = 'past')}>Past</button>
		{#if canCheckIn}<button role="tab" aria-selected={tab === 'checkin'} on:click={() => (tab = 'checkin')}>Check-in</button>{/if}
	</div>

	{#if data.calendarFailed}<p class="p-small p-muted note">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}

	{#if tab === 'upcoming'}
		<div class="p-stack">
			<section class="p-card">
				<EventCalendar bind:this={calendar} events={schedule} {going} bind:range />
				{#if toAdd.length}
					<ul class="p-list cals">
						{#each toAdd as calendar (calendar.key)}
							<li class="gcal">
								<span class="name"><strong>{calendar.name}</strong><span class="p-small p-muted">{calendar.who}</span></span>
								<span class="acts">
									<a title="Opens Google Calendar and asks to add this calendar to your own" class="p-btn small" href={calendar.addUrl} target="_blank" rel="noreferrer" on:click={() => (opened = new Set([...opened, calendar.key]))}>Add</a>
									{#if opened.has(calendar.key)}<button type="button" class="p-btn small primary" title="Google doesn’t tell the portal, so say so here" on:click={() => dismissNotice(`calendar:${calendar.key}`)}>I’ve added it</button>{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
			{#if range && range.from === range.to}
				<div class="picked">
					<h2>{relativeDay(range.from)}<span class="p-muted">, {shortDay(range.from)}</span></h2>
					<button title="Go back to everything coming up" type="button" class="p-btn small quiet" on:click={() => calendar.reset()}>Show upcoming</button>
				</div>
			{/if}
			{#each months as month}
				<section>
					{#if !range}<h2 class="month">{month.label}</h2>{/if}
					<ul class="p-card p-list">{#each month.events as event (event.id)}<li><EventRow {event} faces comments opened={event.id === commentsOn} /></li>{/each}</ul>
				</section>
			{:else}
				<p class="p-card p-empty">{range ? 'No events on these days.' : 'Nothing scheduled.'}</p>
			{/each}
			<section class="p-card">
				{#if added.length}
					<details class="added">
						<summary>Added calendars<i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>
						<ul class="p-list">
							{#each added as calendar (calendar.key)}
								<li class="gcal">
									<span class="name"><strong>{calendar.name}</strong><span class="p-small p-muted">{calendar.who}</span></span>
									<a title="Opens Google Calendar, in case you want to add it again" class="p-btn small" href={calendar.addUrl} target="_blank" rel="noreferrer"><i class="fa-solid fa-check" aria-hidden="true"></i>Added</a>
								</li>
							{/each}
						</ul>
					</details>
				{/if}
				<p class="p-small p-muted invites" class:alone={!added.length}>One-time calendar invites go to {person.inviteEmail || person.email}. <a class="p-link" href="/portal/account/#invites">Change</a></p>
			</section>
		</div>
	{:else if tab === 'past'}
		<ul class="p-card p-list">
			{#each past as event (event.id)}<li><EventRow {event} comments opened={event.id === commentsOn} /></li>{:else}<li class="p-muted">No past events.</li>{/each}
		</ul>
	{:else if !sheet}
		<p class="p-card p-pad p-muted">No events to check people in to.</p>
	{:else}
		<EventCheckIn events={portalEvents} bind:eventId={checkinEvent} bind:scanning />
	{/if}
</div>

<style>
	.month { margin-bottom: 8px; }
	.picked { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.picked h2 { margin: 0; }
	.gcal { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.gcal .name { display: flex; flex-direction: column; min-width: 0; }
	.gcal .acts { display: flex; flex-shrink: 0; gap: 6px; }
	.gcal strong { font-weight: 600; }
	.gcal .p-btn { flex-shrink: 0; }
	.cals { border-top: 1px solid var(--maia-border); }
	.added summary { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; list-style: none; cursor: pointer; font-size: 14px; }
	.added summary::-webkit-details-marker { display: none; }
	.added summary:hover { background: var(--p-hover); }
	.added summary i { font-size: 11px; color: var(--maia-muted); transition: transform 160ms ease; }
	.added[open] summary i { transform: rotate(180deg); }
	@media (prefers-reduced-motion: reduce) { .added summary i { transition: none; } }
	.invites { margin: 0; padding: 10px 16px 14px; border-top: 1px solid var(--maia-border); }
	.invites.alone { border-top: 0; }
	.top { display: flex; gap: 8px; }
	.note { margin: -8px 0 16px; }
</style>
