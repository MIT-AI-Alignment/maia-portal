<script lang="ts">
	import type { PortalEvent } from '../model';
	import { db, me, toggleRsvp } from '../store';
	import { when } from '../format';
	import { AUDIENCE_LABEL } from '../schedule';

	export let event: PortalEvent;
	$: past = (event.end ?? event.start) < new Date().toISOString();
	$: going = !!$me && ($db.rsvps[event.id] ?? []).includes($me.id);
	$: attended = !!$me && ($db.checkins[event.id] ?? []).includes($me.id);
	$: count = ($db.rsvps[event.id] ?? []).length;
</script>

<div class="p-row">
	<div>
		<div class="title">
			{#if event.url}<a class="p-link" href={event.url} target="_blank" rel="noopener">{event.title}</a>{:else}{event.title}{/if}
		</div>
		<div class="p-small p-muted">
			{when(event.start, event.end)}{#if event.location} · {event.location}{/if}
			{#if event.audience !== 'everyone' && event.source !== 'aisf'} · {AUDIENCE_LABEL[event.audience]}{/if}
		</div>
		{#if event.description}<div class="p-small">{event.description}</div>{/if}
	</div>
	{#if event.source === 'portal'}
		{#if past}
			<span class="p-small" class:p-ok={attended} class:p-muted={!attended}>{attended ? 'Attended' : 'Not checked in'}</span>
		{:else}
			<button type="button" class="p-btn small" class:on={going} aria-pressed={going} on:click={() => toggleRsvp(event.id)}>
				{#if going}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}
				{going ? 'Going' : 'RSVP'}{#if count} · {count}{/if}
			</button>
		{/if}
	{/if}
</div>

<style>
	.title { font-weight: 600; }
</style>
