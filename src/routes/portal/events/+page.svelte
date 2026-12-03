<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, me, canSee, checkIn, toggleCheckin } from '$lib/portal/store';
	import Scanner from '$lib/portal/components/Scanner.svelte';
	import { isMeeting } from '$lib/portal/meetings';
	import { runsCheckin } from '$lib/portal/actions';
	import { page } from '$app/stores';
	import { can } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { dayKey, shortDay, when } from '$lib/portal/format';
	import MonthCalendar from '$lib/portal/components/MonthCalendar.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import { eventProjects } from '$lib/portal/events';
	import { editing } from '$lib/portal/eventEdit';

	export let data;

	const nowIso = new Date().toISOString();
	let tab: 'upcoming' | 'calendar' | 'past' | 'checkin' = 'upcoming';
	let selected = dayKey(new Date());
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
	let scanning = false;
	$: if (!checkinEvent && portalEvents.length) {
		checkinEvent = (portalEvents.find(event => dayKey(event.start) >= dayKey(new Date())) ?? portalEvents[portalEvents.length - 1]).id;
	}
	$: sheet = portalEvents.find(event => event.id === checkinEvent);
	$: invited = sheet ? $db.people.filter(p => canSee(sheet.audience, p.role)).sort((a, b) => a.name.localeCompare(b.name)) : [];
	$: present = new Set($db.checkins[checkinEvent] ?? []);
	// On a meeting with sections, registering for one counts as the RSVP.
	$: sectionOf = new Map((sheet?.signups ?? []).map(item => [item.personId, sheet?.sections?.find(section => section.id === item.sectionId)?.name ?? '']));
	$: rsvped = new Set([...($db.rsvps[checkinEvent] ?? []), ...sectionOf.keys()]);
	$: adds = eventProjects($db, person).length > 0;

	// Group the upcoming list by month.
	$: months = upcoming.reduce((groups, event) => {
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
			{#if adds}<button type="button" class="p-btn primary" title="Put an event on the schedule for one of your projects" on:click={() => editing.set('new')}>Add event</button>{/if}
		</div>
	</div>

	<div class="p-tabs" role="tablist">
		<button role="tab" aria-selected={tab === 'upcoming'} on:click={() => (tab = 'upcoming')}>Upcoming</button>
		<button role="tab" aria-selected={tab === 'calendar'} on:click={() => (tab = 'calendar')}>Calendar</button>
		<button role="tab" aria-selected={tab === 'past'} on:click={() => (tab = 'past')}>Past</button>
		{#if canCheckIn}<button role="tab" aria-selected={tab === 'checkin'} on:click={() => (tab = 'checkin')}>Check-in</button>{/if}
	</div>

	{#if data.calendarFailed}<p class="p-small p-muted note">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}

	{#if tab === 'upcoming'}
		<div class="p-stack">
			{#each months as month}
				<section>
					<h2 class="month">{month.label}</h2>
					<ul class="p-card p-list">{#each month.events as event (event.id)}<li><EventRow {event} /></li>{/each}</ul>
				</section>
			{:else}
				<p class="p-card p-empty">Nothing scheduled.</p>
			{/each}
		</div>
	{:else if tab === 'calendar'}
		<section class="p-card">
			<MonthCalendar events={schedule} bind:selected {going} />
			<ul class="p-list day">
				{#each onSelected as event (event.id)}<li><EventRow {event} /></li>
				{:else}<li class="p-muted">No events on {shortDay(selected)}.</li>{/each}
			</ul>
		</section>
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
				<span class="p-small p-muted p-num">{present.size} checked in, {rsvped.size} RSVPs</span>
				<button type="button" class="p-btn small" title="Check people in by scanning their QR codes, or by name" on:click={() => (scanning = true)}><i class="fa-solid fa-qrcode" aria-hidden="true"></i>Check in</button>
			</header>
			<p class="p-pad p-small p-muted">{when(sheet.start, sheet.end)}{#if sheet.location}, {sheet.location}{/if}</p>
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
	.top { display: flex; gap: 8px; }
	.day { border-top: 1px solid var(--maia-border); }
	.note { margin: -8px 0 16px; }
	.picker { gap: 10px; }
	.picker select { min-width: 220px; }
	input[type='checkbox'] { width: 16px; height: 16px; accent-color: var(--maia-accent); }
</style>
