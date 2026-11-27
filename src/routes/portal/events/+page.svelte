<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, me, canSee, toggleCheckin } from '$lib/portal/store';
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

	$: canCheckIn = can(person.role, 'checkin');
	$: portalEvents = $db.events.filter(event => canSee(event.audience, person.role));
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
	{:else if sheet}
		<section class="p-card">
			<header>
				<label class="p-row picker">
					<span class="p-label">Event</span>
					<Select bind:value={checkinEvent} label="Event" options={portalEvents.map(event => ({ value: event.id, label: `${shortDay(event.start)}, ${event.title}` }))} />
				</label>
				<span class="p-small p-muted p-num">{present.size} checked in, {rsvped.size} RSVPs</span>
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
	{/if}
</div>

<style>
	.month { margin-bottom: 8px; }
	.top { display: flex; gap: 8px; }
	.day { border-top: 1px solid var(--maia-border); }
	.note { margin: -8px 0 16px; }
	.picker { gap: 10px; }
	.picker select { min-width: 220px; }
	input[type='checkbox'] { width: 16px; height: 16px; accent-color: var(--maia-accent); }
</style>
