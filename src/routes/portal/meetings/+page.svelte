<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	// Member meetings, for active members and up: the ones coming, your own count against
	// two a month, and for organizers how every active member stands.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, me } from '$lib/portal/store';
	import { can, runsOperations, standing, type PortalEvent } from '$lib/portal/model';
	import { MEETINGS_PER_MONTH, isMeeting, lastMonths, monthRecord, seesMeetings } from '$lib/portal/meetings';
	import { eventProjects, invitedTo } from '$lib/portal/events';
	import { editing } from '$lib/portal/eventEdit';
	import FoodList from '$lib/portal/components/FoodList.svelte';
	import { placeName, shortDay, time } from '$lib/portal/format';

	const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
	const monthName = (key: string) => MONTH.format(new Date(key + '-15T12:00:00Z'));

	$: person = $me!;
	// The Operations tab (food) is for the Operations title and exec, whether or not they come to meetings themselves.
	$: operates = runsOperations(person);
	$: tab = operates && (!seesMeetings(person) || $page.url.searchParams.get('view') === 'operations') ? 'operations' : 'meetings';
	const show = (id: string) => goto(id === 'meetings' ? '/portal/meetings/' : `/portal/meetings/?view=${id}`, { replaceState: true, noScroll: true, keepFocus: true });
	$: if (!seesMeetings(person) && !operates) goto('/portal/', { replaceState: true });
	$: calendar = ($page.data.calendar ?? []) as PortalEvent[];
	$: meetings = [...$db.events, ...calendar].filter(isMeeting).sort((a, b) => a.start.localeCompare(b.start));
	$: now = new Date().toISOString();
	$: coming = meetings.filter(event => (event.end ?? event.start) >= now);
	// Whoever signed up for a meeting eats; before anyone has, or when it takes no sign-ups, every active member.
	$: sittings = coming.map(event => {
		const signed = new Set(invitedTo($db, event));
		return { id: event.id, name: event.title, when: `${shortDay(event.start)}, ${time(event.start)}${event.location ? `, ${placeName(event.location)}` : ''}`, people: $db.people.filter(p => (signed.size ? signed.has(p.id) : seesMeetings(p))) };
	});
	$: held = meetings.filter(event => (event.end ?? event.start) < now).reverse();
	$: months = lastMonths(4).map(month => monthRecord($db, person.id, month, meetings));
	$: current = months[0];
	$: adds = eventProjects($db, person).length > 0;

	// Organizers see check-ins, so they see how every active member stands this month and last.
	$: tracks = can(person.role, 'register');
	$: roster = !tracks ? [] : $db.people.filter(p => p.role === 'member' && standing(p) === 'active').map(p => ({
		person: p, now: monthRecord($db, p.id, months[0].month, meetings), before: monthRecord($db, p.id, months[1].month, meetings)
	})).sort((a, b) => a.now.attended - b.now.attended || a.before.attended - b.before.attended || a.person.name.localeCompare(b.person.name));
	$: short = roster.filter(row => row.now.behind).length;
</script>

<svelte:head><title>Member meetings | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Member meetings<PageHelp /></h1>
			<p class="p-muted">Active members come to {MEETINGS_PER_MONTH} a month</p>
		</div>
		{#if adds}<button type="button" class="p-btn primary" title="Put a member meeting on the schedule" on:click={() => editing.set('new-meeting')}>Add member meeting</button>{/if}
	</div>

	{#if operates && seesMeetings(person)}
		<div class="p-tabs" role="tablist">
			<button role="tab" aria-selected={tab === 'meetings'} on:click={() => show('meetings')}>Meetings</button>
			<button role="tab" aria-selected={tab === 'operations'} on:click={() => show('operations')}>Operations</button>
		</div>
	{/if}

	{#if tab === 'operations'}<FoodList {sittings} empty="No member meeting is scheduled." />
	{:else}
	<div class="p-grid two">
		<div class="p-stack">
			<section class="p-card">
				<header><h2>Upcoming</h2><span class="p-muted">{coming.length}</span></header>
				<ul class="p-list">
					{#each coming as event (event.id)}<li><EventRow {event} /></li>{:else}<li class="p-muted">No member meeting is scheduled.</li>{/each}
				</ul>
			</section>
			{#if held.length}
				<section class="p-card">
					<header><h2>Past</h2><span class="p-muted">{held.length}</span></header>
					<ul class="p-list">{#each held.slice(0, 8) as event (event.id)}<li><EventRow {event} /></li>{/each}</ul>
				</section>
			{/if}
		</div>

		<div class="p-stack">
			<section class="p-card yours" class:met={current.met}>
				<header><h2>Yours, {monthName(current.month)}</h2><span class="p-{current.met ? 'ok' : current.behind ? 'warn' : 'muted'}">{current.met ? 'On track' : `${MEETINGS_PER_MONTH - current.attended} to go`}</span></header>
				<div class="count">
					<strong class="p-num">{current.attended}</strong><span class="p-muted">of {MEETINGS_PER_MONTH}</span>
					<span class="pips big" aria-hidden="true">{#each Array(MEETINGS_PER_MONTH) as _, n}<span class="pip" class:on={n < current.attended}></span>{/each}</span>
				</div>
				<ul class="rows">
					{#each months.slice(1) as month (month.month)}
						<li>
							<span>{monthName(month.month)}</span>
							<span class="pips" title="{month.attended} attended of {month.held} held">
								{#each Array(Math.max(MEETINGS_PER_MONTH, month.held)) as _, n}<span class="pip" class:on={n < month.attended}></span>{/each}
								<span class="p-muted">{month.attended} of {month.held} held</span>
							</span>
						</li>
					{/each}
				</ul>
			</section>

			{#if tracks}
				<section class="p-card">
					<header><h2>Active members, {monthName(current.month)}</h2><span class="p-muted">{short} of {roster.length} behind</span></header>
					<div class="p-table-wrap track">
						<table class="p-table text">
							<thead><tr><th>Member</th><th>{monthName(months[0].month)}</th><th>{monthName(months[1].month)}</th></tr></thead>
							<tbody>
								{#each roster as row (row.person.id)}
									<tr>
										<td><Who id={row.person.id} /></td>
										<td class:p-ok={row.now.met} class:p-warn={row.now.behind} class:p-muted={!row.now.met && !row.now.behind}>{row.now.attended} of {row.now.held}</td>
										<td class:p-ok={row.before.met} class:p-muted={!row.before.met}>{row.before.attended} of {row.before.held}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			{/if}
		</div>
	</div>
	{/if}
</div>

<style>
	.count { display: flex; align-items: baseline; gap: 8px; padding: 14px 16px 6px; }
	.count strong { font-size: 34px; font-weight: 600; line-height: 1; }
	.pips { display: inline-flex; align-items: center; gap: 5px; }
	.pips.big { margin-left: auto; gap: 8px; align-self: center; }
	.pips .p-muted { margin-left: 6px; font-size: 13px; }
	.pip { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--maia-accent) 45%, var(--maia-border)); transition: background 300ms ease; }
	.big .pip { width: 16px; height: 16px; border-width: 2px; }
	.pip.on { background: var(--maia-accent); border-color: var(--maia-accent); }
	.big .pip.on { box-shadow: 0 0 10px color-mix(in srgb, var(--maia-accent) 55%, transparent); animation: pop 420ms cubic-bezier(0.2, 1.4, 0.4, 1) backwards; }
	.rows { list-style: none; margin: 0; padding: 6px 16px 12px; font-size: 14.5px; }
	.rows li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 5px 0; }
	.track { max-height: 420px; overflow-y: auto; }
	@keyframes pop { from { scale: 0.4; opacity: 0; } }
	@media (prefers-reduced-motion: reduce) { .big .pip.on { animation: none; } }
</style>
