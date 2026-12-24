<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, dismissNotice, me, canSee } from '$lib/portal/store';
	import EventCheckIn from './EventCheckIn.svelte';
	import { isMeeting } from '$lib/portal/meetings';
	import { runsCheckin } from '$lib/portal/actions';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { can } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { dayKey, daySpan, longDay, plusDays, relativeDay, shortDay, weekOf } from '$lib/portal/format';
	import EventCalendar from '$lib/portal/components/EventCalendar.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import UndatedRow from '$lib/portal/components/UndatedRow.svelte';
	import { undated, withUndated } from '$lib/portal/undated';
	import { eventsOpen, insider } from '$lib/portal/opening';
	import { addsEvents } from '$lib/portal/events';
	import { pulseEvents } from '$lib/portal/pulse';
	import { firstOfEach } from '$lib/portal/series';
	import { editing } from '$lib/portal/eventEdit';
	import { eventHistory, eventHistoryState, readEventHistory } from '$lib/portal/eventHistory';
	import { withUnlisted } from '$lib/portal/pastEvents';

	export let data;

	const nowIso = new Date().toISOString();
	let tab: 'upcoming' | 'past' | 'checkin' = 'upcoming';
	const today = dayKey(new Date());
	// How much the list shows, chosen on the calendar beside it, and the days that comes to: null is everything.
	let view: 'week' | 'month' | 'all' = 'all';
	let range: { from: string; to: string } | null = null;
	let checkinEvent = '';

	$: person = $me!;
	// The dates project updates are due sit among the events, for everyone who sees projects.
	$: schedule = [...scheduleFor($db, person, data.calendar), ...(insider(person) ? pulseEvents($db.projects, person) : [])].sort((a, b) => a.start.localeCompare(b.start));
	$: upcoming = schedule.filter(event => (event.end ?? event.start) >= nowIso);
	// The calendars come with the last 45 days; Past reads the rest when it is opened, and has the retreats, which are on none.
	$: if (tab === 'past' && insider(person)) readEventHistory();
	$: recent = schedule.filter(event => event.source !== 'updates' && (event.end ?? event.start) < nowIso);
	$: recentIds = new Set(recent.map(event => event.id));
	$: past = insider(person)
		? withUnlisted([...recent, ...$eventHistory.events.filter(event => !recentIds.has(event.id))]).sort((a, b) => b.start.localeCompare(a.start))
		: [...recent].reverse();
	/** How many past events are listed, until more are asked for. A chosen week or month is listed whole. */
	let atMost = 30;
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
	// Someone the page is closed to has only the check-in of an event they take attendance at.
	$: whole = eventsOpen(person);
	$: if (!whole) tab = 'checkin';
	$: if (person && !whole && !portalEvents.length) goto('/portal/', { replaceState: true });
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

	$: isPast = tab === 'past';
	// With no week or month chosen, something that repeats is listed once.
	$: listed = range ? (isPast ? past : schedule).filter(event => dayKey(event.start) >= range!.from && dayKey(event.start) <= range!.to) : isPast ? past : firstOfEach(upcoming);
	// Everything goes by month, a month by week. A week or a day is one group.
	const monthName = (key: string) => new Intl.DateTimeFormat('en-US', { month: 'long', year: key.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric', timeZone: 'UTC' }).format(new Date(key + 'T12:00:00Z'));
	const weekName = (key: string) => {
		const from = weekOf(key);
		return from === weekOf(today) ? 'This week' : from === plusDays(weekOf(today), 7) ? 'Next week' : from === plusDays(weekOf(today), -7) ? 'Last week' : daySpan(from, plusDays(from, 6));
	};
	$: oneDay = !!range && range.from === range.to;
	$: groupName = (key: string) => (!range ? monthName(key) : oneDay ? (/^To/.test(relativeDay(key)) ? `${relativeDay(key)}, ${shortDay(key)}` : longDay(key)) : weekName(key));
	// Events with no date yet are in the full list, and in a month they could fall in.
	$: planned = isPast ? [] : undated(schedule).filter(item => !range || (!!item.from && range.from <= item.from && range.to >= item.to));
	$: groups = withUndated(isPast && !range ? listed.slice(0, atMost) : listed, planned).reduce((all, row) => {
		const label = row.event ? groupName(dayKey(row.event.start)) : range || !row.tba.from ? 'TBA' : monthName(row.tba.from);
		const last = all[all.length - 1];
		if (last?.label === label) last.rows.push(row);
		else all.push({ label, rows: [row] });
		return all;
	}, [] as { label: string; rows: ReturnType<typeof withUndated<(typeof upcoming)[number]>> }[]);
	// Under a week, month or day with nothing in it, the first event after it.
	$: next = range && !isPast && !listed.length ? schedule.find(event => dayKey(event.start) > range!.to) : undefined;
</script>

<svelte:head><title>Events | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Events<PageHelp /></h1>
		</div>
		{#if whole}<div class="top">
			<a title="See which events you were checked in to" class="p-btn" href="/portal/attendance/">Your attendance</a>
			{#if adds}<button type="button" class="p-btn primary" title="Put an event on the schedule for one of your projects, or for all members" on:click={() => editing.set('new')}>Add event</button>{/if}
		</div>{/if}
	</div>

	{#if whole}<div class="p-tabs" role="tablist">
		<button role="tab" aria-selected={tab === 'upcoming'} on:click={() => (tab = 'upcoming')}>Upcoming</button>
		<button role="tab" aria-selected={tab === 'past'} on:click={() => (tab = 'past')}>Past</button>
		{#if canCheckIn}<button role="tab" aria-selected={tab === 'checkin'} on:click={() => (tab = 'checkin')}>Check-in</button>{/if}
	</div>{/if}

	{#if data.calendarFailed}<p class="p-small p-muted note">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}

	{#if tab !== 'checkin'}
		<div class="frame"><div class="split">
			<div class="list">
				{#each groups as group (group.label)}
					<section>
						<h2 class="group">{group.label}</h2>
						<ul class="p-card p-list">{#each group.rows as row (row.id)}<li>{#if row.event}<EventRow event={row.event} faces comments opened={row.event.id === commentsOn} old={isPast && !recentIds.has(row.event.id)} />{:else}<UndatedRow item={row.tba} />{/if}</li>{/each}</ul>
					</section>
				{:else}
					<section>
						{#if range}<h2 class="group">{oneDay || view === 'week' ? groupName(range.from) : monthName(range.from)}</h2>{/if}
						<p class="p-card p-empty">{range ? 'No events.' : isPast ? 'No past events.' : 'Nothing scheduled.'}</p>
					</section>
					{#if next}
						<section>
							<h2 class="group">After that</h2>
							<ul class="p-card p-list"><li><EventRow event={next} faces comments /></li></ul>
						</section>
					{/if}
				{/each}
				{#if isPast && !range && listed.length > atMost}<button type="button" class="p-btn earlier" on:click={() => (atMost += 30)}>Show earlier events</button>{/if}
				{#if isPast && $eventHistoryState === 'loading'}<p class="p-small p-muted" role="status">Loading earlier events</p>
				{:else if isPast && $eventHistoryState === 'failed'}<p class="p-small p-bad" role="alert">Earlier events could not be read. <button type="button" class="p-link" on:click={readEventHistory}>Try again</button></p>{/if}
			</div>
			<aside>
				<section class="p-card cal">
					{#key tab}<EventCalendar events={isPast ? past : schedule} {going} start={isPast && past.length ? dayKey(past[0].start) : today} bind:view bind:range />{/key}
				</section>
				<section class="p-card subs">
					{#if toAdd.length}
						<ul class="p-list">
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
					<p class="p-small p-muted invites">One-time calendar invites go to {person.inviteEmail || person.email}. <a class="p-link" href="/portal/account/#invites">Change</a></p>
				</section>
			</aside>
		</div></div>
	{:else if !sheet}
		<p class="p-card p-pad p-muted">No events to check people in to.</p>
	{:else}
		<div class="solo"><EventCheckIn events={portalEvents} bind:eventId={checkinEvent} bind:scanning /></div>
	{/if}
</div>

<style>
	/* The list with the calendar beside it, which stays in view as the list scrolls. */
	.solo { max-width: 760px; }
	.split { display: grid; grid-template-columns: minmax(0, 1fr) 308px; gap: 24px; align-items: start; }
	.list { display: flex; flex-direction: column; gap: 24px; min-width: 0; }
	.group { margin-bottom: 8px; }
	.earlier { align-self: flex-start; }
	.list > p { margin: 0; }
	aside { position: sticky; top: 24px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
	/* Level with the first card, below its heading. */
	.cal { margin-top: 31px; }
	.frame { container-type: inline-size; }
	/* With no room for two columns: the calendar, the list, then the calendars to add. */
	@container (max-width: 840px) { .split { grid-template-columns: minmax(0, 1fr) 268px; gap: 16px; } }
	@container (max-width: 660px) {
		.split { display: flex; flex-direction: column; align-items: stretch; }
		aside { display: contents; }
		.cal { order: -1; margin-top: 0; }
		.subs { order: 1; }
	}
	.gcal { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.gcal .name { display: flex; flex-direction: column; min-width: 0; }
	.gcal .acts { display: flex; flex-shrink: 0; gap: 6px; }
	.gcal strong { font-weight: 600; }
	.gcal .p-btn { flex-shrink: 0; }
	.added summary { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; list-style: none; cursor: pointer; font-size: 14px; }
	.added summary::-webkit-details-marker { display: none; }
	.added summary:hover { background: var(--p-hover); }
	.added summary i { font-size: 11px; color: var(--maia-muted); transition: transform 160ms ease; }
	.added[open] summary i { transform: rotate(180deg); }
	@media (prefers-reduced-motion: reduce) { .added summary i { transition: none; } }
	.invites { margin: 0; padding: 12px 16px; overflow-wrap: anywhere; }
	.subs > * + * { border-top: 1px solid var(--maia-border); }
	.top { display: flex; gap: 8px; }
	.note { margin: -8px 0 16px; }
</style>
