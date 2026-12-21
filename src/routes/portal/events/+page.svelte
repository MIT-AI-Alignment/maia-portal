<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, me, canSee, checkIn, toggleCheckin } from '$lib/portal/store';
	import Scanner from '$lib/portal/components/Scanner.svelte';
	import TakeAttendance from '$lib/portal/components/TakeAttendance.svelte';
	import { isMeeting } from '$lib/portal/meetings';
	import { runsCheckin } from '$lib/portal/actions';
	import { page } from '$app/stores';
	import { can } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { dayKey, relativeDay, shortDay, when } from '$lib/portal/format';
	import MonthCalendar from '$lib/portal/components/MonthCalendar.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import { addsEvents } from '$lib/portal/events';
	import { editing } from '$lib/portal/eventEdit';

	export let data;

	const nowIso = new Date().toISOString();
	let tab: 'upcoming' | 'past' | 'checkin' = 'upcoming';
	const today = dayKey(new Date());
	let selected = today;
	let checkinEvent = '';

	$: person = $me!;
	$: schedule = scheduleFor($db, person, data.calendar);
	$: upcoming = schedule.filter(event => (event.end ?? event.start) >= nowIso);
	$: past = schedule.filter(event => (event.end ?? event.start) < nowIso).reverse();
	$: going = new Set(schedule.filter(event => ($db.rsvps[event.id] ?? []).includes(person.id) || event.source === 'aisf').map(event => event.id));
	$: onSelected = schedule.filter(event => dayKey(event.start) === selected);

	// Organizers check people in to any event; people on an event's project to that event. Member meetings
	// from MAIA's calendar are here too, since they count towards members' meetings.
	$: portalEvents = [
		...$db.events.filter(event => canSee(event.audience, person.role)),
		...(data.calendar ?? []).filter(event => isMeeting(event) && !$db.events.some(item => item.id === event.id))
	].filter(event => runsCheckin($db, person, event.id)).sort((a, b) => a.start.localeCompare(b.start));
	$: canCheckIn = can(person.role, 'checkin') || portalEvents.length > 0;
	// ?tab=checkin&event=<id> opens the sheet for one event, e.g. from the Member meetings page.
	$: if ($page.url.searchParams.get('tab') === 'checkin' && tab !== 'checkin' && !opened) {
		opened = true;
		tab = 'checkin';
		checkinEvent = $page.url.searchParams.get('event') ?? '';
	}
	let opened = false;
	let scanning = $page.url.searchParams.get('scan') === '1';
	$: if (!checkinEvent && portalEvents.length) {
		checkinEvent = (portalEvents.find(event => dayKey(event.start) >= dayKey(new Date())) ?? portalEvents[portalEvents.length - 1]).id;
	}
	$: sheet = portalEvents.find(event => event.id === checkinEvent);
	$: invited = sheet ? $db.people.filter(p => canSee(sheet.audience, p.role)).sort((a, b) => a.name.localeCompare(b.name)) : [];
	$: present = new Set($db.checkins[checkinEvent] ?? []);
	// On a meeting with sections, registering for one counts as the RSVP.
	$: sectionOf = new Map((sheet?.signups ?? []).map(item => [item.personId, sheet?.sections?.find(section => section.id === item.sectionId)?.name ?? '']));
	$: rsvped = new Set([...($db.rsvps[checkinEvent] ?? []), ...sectionOf.keys()]);
	$: adds = addsEvents($db, person);

	// Group the upcoming list by month, or show the day picked on the calendar.
	$: listed = selected === today ? upcoming : onSelected;
	$: months = listed.reduce((groups, event) => {
		const label = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'America/New_York' }).format(new Date(event.start.length === 10 ? event.start + 'T12:00:00Z' : event.start));
		const last = groups[groups.length - 1];
		if (last?.label === label) last.events.push(event);
		else groups.push({ label, events: [event] });
		return groups;
	}, [] as { label: string; events: typeof upcoming }[]);
</script>

<svelte:head><title>Events | MAIA portal</title></svelte:head>

<div class="p-page">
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
		<div class="split">
			<div class="p-stack">
				{#if selected !== today}
					<div class="picked">
						<h2>{relativeDay(selected)}<span class="p-muted">, {shortDay(selected)}</span></h2>
						<button title="Go back to everything coming up" type="button" class="p-btn small quiet" on:click={() => (selected = today)}>Show upcoming</button>
					</div>
				{/if}
				{#each months as month}
					<section>
						{#if selected === today}<h2 class="month">{month.label}</h2>{/if}
						<ul class="p-card p-list">{#each month.events as event (event.id)}<li><EventRow {event} /></li>{/each}</ul>
					</section>
				{:else}
					<p class="p-card p-empty">{selected === today ? 'Nothing scheduled.' : 'No events on this day.'}</p>
				{/each}
			</div>
			<aside class="side">
				<section class="p-card cal">
					<MonthCalendar events={schedule} bind:selected {going} compact />
					{#if data.calendars.length}
						<ul class="p-list cals">
							{#each data.calendars as calendar (calendar.key)}
								<li class="gcal">
									<span><strong>{calendar.name}</strong><span class="p-small p-muted">{calendar.who}</span></span>
									<a title="Opens Google Calendar and asks to add this calendar to your own" class="p-btn small" href={calendar.addUrl} target="_blank" rel="noreferrer">Add</a>
								</li>
							{/each}
						</ul>
					{/if}
					<p class="p-small p-muted invites">Calendar invites go to {person.inviteEmail || person.email}. <a class="p-link" href="/portal/account/#invites">Change</a></p>
				</section>
			</aside>
		</div>
	{:else if tab === 'past'}
		<ul class="p-card p-list">
			{#each past as event (event.id)}<li><EventRow {event} /></li>{:else}<li class="p-muted">No past events.</li>{/each}
		</ul>
	{:else if !sheet}
		<p class="p-card p-pad p-muted">No events to check people in to.</p>
	{:else}
		<section class="p-card">
			<header class="sheet">
				<label class="p-row picker">
					<span class="p-label">Event</span>
					<Select bind:value={checkinEvent} label="Event" options={portalEvents.map(event => ({ value: event.id, label: `${shortDay(event.start)}, ${event.title}` }))} />
				</label>
				<span class="p-small p-muted">{when(sheet.start, sheet.end)}{#if sheet.location}, {sheet.location}{/if}</span>
			</header>
			<TakeAttendance here={present.size} of={rsvped.size} on:scan={() => (scanning = true)} />
			<div class="p-table-wrap">
				<table class="p-table">
					<thead><tr><th>Name</th><th>Role</th><th>RSVP</th><th class="center">Checked in</th></tr></thead>
					<tbody>
						{#each invited as p (p.id)}
							<tr>
								<td><Who id={p.id} /></td>
								<td><RoleTag role={p.role} /></td>
								<td class="p-small p-muted">{sectionOf.get(p.id) || (rsvped.has(p.id) ? 'Going' : '')}</td>
								<td class="center">
									<input type="checkbox" checked={present.has(p.id)} on:change={() => toggleCheckin(sheet.id, p.id)} aria-label="Check in {p.name}" />
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
		{#if scanning}
			<!-- Expected: who registered or RSVP'd, or with nobody signed up, everyone the event is for. -->
			<Scanner
				title="{shortDay(sheet.start)}, {sheet.title}"
				expected={(rsvped.size ? invited.filter(p => rsvped.has(p.id)) : invited).map(p => ({ id: p.id, name: p.name }))}
				everyone={$db.people.map(p => ({ id: p.id, name: p.name }))}
				{present}
				checkIn={id => sheet && checkIn(sheet.id, id)}
				on:close={() => (scanning = false)}
			/>
		{/if}
	{/if}
</div>

<style>
	.sheet { flex-wrap: wrap; row-gap: 8px; }
	.sheet .picker { min-width: 0; }
	.month { margin-bottom: 8px; }
	.split { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; }
	.side { position: sticky; top: 20px; min-width: 0; }
	.picked { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.picked h2 { margin: 0; }
	.gcal { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.gcal > span { display: flex; flex-direction: column; min-width: 0; }
	.gcal strong { font-weight: 600; }
	.gcal .p-btn { flex-shrink: 0; }
	.cals { border-top: 1px solid var(--maia-border); }
	.invites { margin: 0; padding: 10px 16px 14px; border-top: 1px solid var(--maia-border); }
	@media (max-width: 1000px) {
		.split { grid-template-columns: 1fr; }
		.side { position: static; order: -1; }
	}
	.top { display: flex; gap: 8px; }
	.note { margin: -8px 0 16px; }
	.picker { gap: 10px; }
	.picker select { min-width: 220px; }
	input[type='checkbox'] { width: 16px; height: 16px; accent-color: var(--maia-accent); }
</style>
