<script lang="ts">
	import type { PortalEvent } from '../model';
	import { db, me, toggleRsvp } from '../store';
	import { day, dayNumber, monthShort, time } from '../format';
	import { AUDIENCE_LABEL } from '../schedule';

	export let event: PortalEvent;
	/** Left column: the date (lists spanning days) or the start time (lists already grouped by day). */
	export let lead: 'date' | 'time' = 'date';

	$: past = (event.end ?? event.start) < new Date().toISOString();
	$: going = !!$me && ($db.rsvps[event.id] ?? []).includes($me.id);
	$: attended = !!$me && ($db.checkins[event.id] ?? []).includes($me.id);
	$: count = ($db.rsvps[event.id] ?? []).length;
	$: start = time(event.start);
	$: hours = start ? start + (event.end ? '–' + time(event.end) : '') : 'All day';
	$: details = [
		lead === 'date' ? `${day(event.start).split(',')[0]} ${hours}` : event.end && start ? `until ${time(event.end)}` : '',
		event.location,
		event.audience !== 'everyone' && event.source !== 'aisf' ? AUDIENCE_LABEL[event.audience] : ''
	].filter(Boolean);
</script>

<div class="event" class:past>
	{#if lead === 'date'}
		<div class="lead date" aria-hidden="true"><span>{monthShort(event.start)}</span><strong class="p-num">{dayNumber(event.start)}</strong></div>
	{:else}
		<div class="lead p-num">{start || 'All day'}</div>
	{/if}
	<div class="body">
		<div class="title">
			{#if event.url}<a href={event.url} target="_blank" rel="noopener">{event.title} <span aria-hidden="true">↗</span></a>{:else}{event.title}{/if}
		</div>
		<div class="p-small p-muted">{details.join(' · ')}</div>
		{#if event.description}<div class="p-small description">{event.description}</div>{/if}
	</div>
	{#if event.source === 'portal'}
		{#if past}
			<span class="p-small state" class:p-ok={attended} class:p-muted={!attended}>{attended ? 'Attended' : 'Not checked in'}</span>
		{:else}
			<button type="button" class="p-btn small" class:on={going} aria-pressed={going} on:click={() => toggleRsvp(event.id)} title="{count} going">
				{#if going}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}
				{going ? 'Going' : 'RSVP'}
			</button>
		{/if}
	{:else if event.source === 'aisf'}
		<span class="p-small p-muted state">Your cohort</span>
	{/if}
</div>

<style>
	.event { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 12px; align-items: start; }
	.lead { font-size: 12.5px; color: var(--maia-muted); padding-top: 2px; white-space: nowrap; }
	.date { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.15; padding-top: 0; }
	.date span { font-size: 12px; }
	.date strong { font-size: 18px; font-weight: 600; color: var(--maia-ink); }
	.title { font-weight: 600; }
	.title a:hover { color: var(--maia-accent); }
	.description { margin-top: 2px; }
	.state { white-space: nowrap; padding-top: 2px; }
	.past .date strong { color: var(--maia-muted); }
	.event :global(.p-btn) { margin-top: 1px; }
</style>
