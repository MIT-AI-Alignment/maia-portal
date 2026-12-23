<script lang="ts">
	// Home's ticket: the next event, with its Partiful or Luma cover where it has one, who is going, its readings,
	// and the check-in code from an hour before an AISF session or a member meeting.
	import EventRow from './EventRow.svelte';
	import Faces from './Faces.svelte';
	import MyCode from './MyCode.svelte';
	import { browser } from '$app/environment';
	import { attendanceHref } from '../attendanceNow';
	import { covers, look } from '../eventCovers';
	import { rsvpHost, sectionPlace } from '../events';
	import { day, dayKey, longDay, placeName, relativeDay, time } from '../format';
	import { goingTo, posterOf } from '../home';
	import { isMeeting } from '../meetings';
	import type { PortalEvent } from '../model';
	import { AUDIENCE_LABEL } from '../schedule';
	import { db, me } from '../store';
	import type { Undated } from '../undated';

	export let event: PortalEvent;
	export let now = new Date();
	/** Set where the event has no date yet (undated.ts): its start is then only the first day it could be. */
	export let tba: Undated | undefined = undefined;

	$: if (browser) void look([event]);
	$: cover = event.poster ?? $covers[event.url ?? '']?.image;
	$: signedUp = $covers[event.url ?? '']?.going;
	$: poster = posterOf(event);
	$: host = rsvpHost(event.url);
	$: going = goingTo($db, event);
	$: tag = event.source === 'aisf' ? 'Your cohort' : event.audience === 'everyone' ? '' : AUDIENCE_LABEL[event.audience];
	$: where = placeName(event.location) || (event.sections ?? []).map(sectionPlace).join(', ');
	$: until = event.end && time(event.end) ? `until ${time(event.end)}` : '';
	$: line = tba ? tba.notes.join(', ') : [where, event.weekly ? `every ${day(event.start).split(',')[0]}` : '', until].filter(Boolean).join(', ');

	// Checking in by code is for AISF sessions and member meetings, from an hour before until the end.
	$: opens = !tba && (event.source === 'aisf' || isMeeting(event)) ? Date.parse(event.start) - 3600e3 : 0;
	$: codeOpen = !!opens && opens <= now.getTime() && now.getTime() <= Date.parse(event.end ?? event.start);
	$: buttons = event.source === 'portal' || (!!$me && !!attendanceHref($db, $me, event));

	const hourEastern = (iso: string) => Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }).format(new Date(iso)));
	$: key = dayKey(event.start);
	$: relative = relativeDay(key, now);
	$: heading = tba ? tba.when : relative === 'Today' ? (event.start.length > 10 && hourEastern(event.start) >= 17 ? 'Tonight' : 'Today') : relative === 'Tomorrow' ? relative : longDay(key);
</script>

<div class="top-line"><h2 id="next-title">{heading}</h2><slot /></div>
<article class="p-card ticket" class:pic={!!cover} style:--img={cover ? `url('${cover}')` : null}>
	<div class="art">
		<div class="top">
			{#if tag}<span class="tag">{tag}</span>{/if}
			<span class="clock">{tba ? 'TBA' : time(event.start) || 'All day'}</span>
		</div>
		{#if poster.label}<span class="label">{poster.label}</span>{/if}
		<h3>{#if event.url}<a href={event.url} target={event.url.startsWith('/') ? null : '_blank'} rel="noopener">{poster.title}</a>{:else}{poster.title}{/if}</h3>
		{#if line}<span class="place">{line.charAt(0).toUpperCase() + line.slice(1)}</span>{/if}
	</div>
	{#if event.description || going.length || event.readings?.length}
		<div class="mid">
			{#if event.description}<p class="p-clamp">{event.description}</p>{/if}
			{#if event.readings?.length}
				<div>
					<h4>Readings</h4>
					<ol>{#each event.readings as item}<li class="p-cut">{#if item.url}<a class="p-link" href={item.url} target="_blank" rel="noopener">{item.title}</a>{:else}{item.title}{/if}</li>{/each}</ol>
				</div>
			{/if}
			{#if going.length}
				<div class="going">
					<Faces small ids={going.slice(0, 8)} />
					<span class="p-small p-muted">{going.length} going</span>
				</div>
			{/if}
		</div>
	{/if}
	{#if opens || buttons || host || signedUp}
		<div class="foot">
			{#if buttons}<div class="row"><EventRow {event} bare /></div>
			{:else if host}<a class="p-btn small" href={event.url} target="_blank" rel="noopener" title="Opens the event’s {host} page">RSVP on {host}</a>{/if}
			{#if signedUp}<span class="p-small p-muted">{signedUp} signed up</span>{/if}
			{#if codeOpen}<span class="code"><MyCode button="Check in" /></span>
			{:else if opens > now.getTime()}<span class="p-small p-muted code">Check-in opens at {time(new Date(opens).toISOString())}</span>{/if}
		</div>
	{/if}
</article>

<style>
	.top-line { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
	.ticket { overflow: hidden; border-color: color-mix(in srgb, var(--maia-action) 40%, var(--maia-border)); }
	.art { display: flex; flex-direction: column; gap: 4px; padding: 18px 20px 20px; background: linear-gradient(150deg, color-mix(in srgb, var(--maia-action) 34%, var(--maia-card)), var(--maia-card) 75%); }
	.pic .art { min-height: 240px; justify-content: flex-end; color: #f7f3fa; text-shadow: 0 1px 12px rgb(0 0 0 / 0.5);
		background: linear-gradient(to top, rgb(0 0 0 / 0.88), rgb(0 0 0 / 0.55) 50%, rgb(0 0 0 / 0.25) 80%, rgb(0 0 0 / 0.6)), var(--img) center / cover no-repeat, var(--maia-action); }
	.top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
	.pic .top { margin-bottom: auto; padding-bottom: 40px; }
	.tag { padding: 2px 8px; border-radius: var(--p-radius); font-size: 12.5px; background: color-mix(in srgb, var(--maia-action) 30%, transparent); }
	.pic .tag { background: rgb(20 14 28 / 0.8); }
	.clock { margin-left: auto; font-family: 'Chakra Petch', sans-serif; font-size: 24px; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; }
	.label, .place { font-size: 14px; color: var(--maia-muted); }
	.pic .label, .pic .place { color: inherit; opacity: 0.88; }
	.place { margin-top: 4px; }
	h3 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-size: 28px; line-height: 1.1; font-weight: 600; overflow-wrap: anywhere; text-transform: none; letter-spacing: -0.01em; }
	h3 a { color: inherit; }
	h3 a:hover { text-decoration: underline; text-underline-offset: 4px; }
	.mid { display: flex; flex-direction: column; gap: 12px; padding: 14px 20px; border-top: 1px solid var(--maia-border); }
	.mid p { margin: 0; font-size: 14px; }
	h4 { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	ol { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
	.going { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
	.foot { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 20px; border-top: 1px solid var(--maia-border); }
	.row { flex: 1 1 240px; }
	.code { margin-left: auto; }
	.code:empty { display: none; }
	@media (max-width: 560px) {
		.art, .mid, .foot { padding-left: 16px; padding-right: 16px; }
		h3 { font-size: 24px; }
		.code { margin-left: 0; }
	}
</style>
