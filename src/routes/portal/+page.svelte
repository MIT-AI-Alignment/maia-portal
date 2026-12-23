<script lang="ts">
	// Home: what is waiting on this person, what is coming, then the feed (feed.ts). An event in the next two weeks opens up as a ticket (home.ts),
	// with who is going, its readings and the check-in code; anything due follows, then a card for each event after it.
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import MyCode from '$lib/portal/components/MyCode.svelte';
	import { notices } from '$lib/portal/notices';
	import { db, me, peopleById } from '$lib/portal/store';
	import { TERM, currentWeek, termOver } from '$lib/portal/model';
	import type { PortalEvent } from '$lib/portal/model';
	import { AUDIENCE_LABEL, scheduleFor } from '$lib/portal/schedule';
	import { day, dayKey, dayNumber, longDay, relativeDay, placeName, shortDay, time } from '$lib/portal/format';
	import { notOpen, notOpenFor } from '$lib/portal/opening';
	import { isMeeting } from '$lib/portal/meetings';
	import { rsvpHost } from '$lib/portal/events';
	import Feed from '$lib/portal/components/Feed.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import WaitingList from '$lib/portal/components/WaitingList.svelte';
	import UpcomingCards from '$lib/portal/components/UpcomingCards.svelte';
	import { browser } from '$app/environment';
	import { asFeedEvent, comingUp, withCover } from '$lib/portal/feed';
	import { covers, look } from '$lib/portal/eventCovers';
	import { dues, goingTo, lookOf, posterOf, timeline } from '$lib/portal/home';

	export let data;

	const now = new Date();
	const nowIso = now.toISOString();
	const today = dayKey(now);
	const over = termOver();
	const week = currentWeek();

	$: person = $me!;
	$: schedule = scheduleFor($db, person, data.calendar);
	$: forum = !notOpenFor(person.role);

	// Waiting on you has its own list at the top, so only forecasts and polls that close soon are on the line.
	$: waiting = notices($db, person).filter(item => !notOpen(person.role, item.href.split(/[?#]/)[0]));
	$: due = dues($db, person, [], forum, now);
	$: line = timeline(schedule, due.dated, now);
	$: owed = line.stops.flatMap(stop => (stop.kind === 'event' ? [] : [stop]));
	$: ahead = schedule.filter(event => event.source !== 'updates' && (event.end ?? event.start) >= nowIso);
	$: if (browser) void look(ahead.slice(0, 12));
	// The next event is the ticket, with its Partiful or Luma page's cover when no poster was added here.
	$: next = line.next && { ...line.next, poster: line.next.poster ?? $covers[line.next.url ?? '']?.image };
	$: signedUp = $covers[next?.url ?? '']?.going;
	$: cards = comingUp(ahead.filter(event => event.id !== next?.id).map(event => withCover(asFeedEvent(event), $covers[event.url ?? ''], goingTo($db, event).length)), now, next ? 3 : 6);
	$: going = next ? goingTo($db, next) : [];
	// Checking in by code is for AISF sessions and member meetings, from an hour before until the end.
	$: codeOpen = !!next && (next.source === 'aisf' || isMeeting(next)) && Date.parse(next.start) - 3600e3 <= now.getTime() && now.getTime() <= Date.parse(next.end ?? next.start);
	$: tag = next ? tagOf(next) : '';
	$: poster = next ? posterOf(next) : undefined;
	$: checksIn = !!next && (next.source === 'aisf' || isMeeting(next)) && Date.parse(next.start) - 3600e3 > now.getTime();
	const weekday = (at: string) => day(at).split(',')[0];
	function tagOf(event: PortalEvent) {
		if (event.source === 'aisf') return 'Your cohort';
		if (event.audience !== 'everyone') return AUDIENCE_LABEL[event.audience];
		return rsvpHost(event.url);
	}
	// The day a stop falls on is written once, on its first stop.
	const dayOf = (at: string) => (at.length === 10 ? at : dayKey(at));
	const hourEastern = (iso: string) => Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }).format(new Date(iso)));
	function whenLabel(at: string) {
		const relative = relativeDay(dayOf(at));
		if (relative === 'Today') return at.length > 10 && hourEastern(at) >= 17 ? 'Tonight' : 'Today';
		return relative === 'Tomorrow' ? relative : day(at);
	}

	// Someone waiting on a membership decision sees that their application was submitted.
	$: applied = $db.membership.filter(m => m.personId === person.id && m.status === 'pending').sort((a, b) => b.at.localeCompare(a.at));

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

	{#if applied.length}
		<section class="p-card applied">
			{#each applied as item (item.id)}
				<div class="p-row"><span>MAIA membership application</span><span class="p-ok">Submitted on {shortDay(item.at)}</span></div>
				{#if item.answers.length}
					<details class="answers">
						<summary title="Read what you sent">What you submitted</summary>
						{#each item.answers as answer}<h3>{answer.label}</h3><p>{answer.text}</p>{/each}
					</details>
				{/if}
			{/each}
		</section>
	{/if}

	<div class="home">
	{#if waiting.length}<WaitingList items={waiting} />{/if}
	<section class="upcoming" aria-labelledby="upcoming-title">
		<div class="top-line"><h2 id="upcoming-title">Upcoming</h2><a class="p-link p-small" href="/portal/events/">All events</a></div>
		{#if next && poster}
			<div class="next">
				<h3 class="head">{whenLabel(next.start)}</h3>
				<article class="ticket {lookOf(next)}" class:pic={!!next.poster} style:--img={next.poster ? `url('${next.poster}')` : null}>
					<div class="art">
						<div class="top">
							{#if tag}<span class="tag">{tag}</span>{:else}<span></span>{/if}
							<span class="clock">{time(next.start) || 'All day'}</span>
						</div>
						{#if poster.label}<span class="label">{poster.label}</span>{/if}
						<h3>{#if next.url}<a href={next.url} target="_blank" rel="noopener">{poster.title}</a>{:else}{poster.title}{/if}</h3>
						<span class="place">{[placeName(next.location), next.end && time(next.end) ? `until ${time(next.end)}` : ''].filter(Boolean).join(', ')}</span>
					</div>
					{#if going.length || next.readings?.length}
						<div class="mid">
							{#if next.readings?.length}
								<div>
									<h4>Readings</h4>
									<ol>{#each next.readings as item}<li class="p-cut">{#if item.url}<a class="p-link" href={item.url} target="_blank" rel="noopener">{item.title}</a>{:else}{item.title}{/if}</li>{/each}</ol>
								</div>
							{/if}
							{#if going.length}
								<div>
									<h4>Going</h4>
									<span class="going">
										<span class="faces">{#each going.slice(0, 6) as id (id)}<Avatar small {id} name={$peopleById.get(id)?.name ?? ''} />{/each}</span>
										<span class="p-small p-muted">{going.length} going</span>
									</span>
								</div>
							{/if}
						</div>
					{/if}
					<div class="foot">
						{#if signedUp}<strong class="signed">{signedUp} signed up</strong>{/if}
						{#if next.source !== 'aisf'}<Heart on="event:{next.id}" />{/if}
						{#if codeOpen}<span class="code"><MyCode button="Check in" /></span>
						{:else if checksIn}<span class="p-small p-muted">Check-in opens at {time(new Date(Date.parse(next.start) - 3600e3).toISOString())}</span>{/if}
						<div class="row"><EventRow event={next} lead="none" titled={false} detailed={false} compact /></div>
					</div>
				</article>
			</div>
		{/if}
		{#if owed.length}
			<ul class="p-card list">
				{#each owed as stop (stop.due.href + stop.due.text)}
					<li>
						<span class="stamp" aria-hidden="true"><span>{weekday(stop.at)}</span><strong>{dayNumber(stop.at)}</strong></span>
						<div class="due">
							<span><span class="what">{stop.due.text}</span><span class="p-small p-muted">By {time(stop.at)}</span></span>
							<a class="p-btn small primary" href={stop.due.href}>{stop.due.action}</a>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
		{#if cards.length}<UpcomingCards entries={cards} events={ahead} />
		{:else if !next}<p class="none">{data.calendarFailed ? 'A MAIA calendar could not be loaded, so some events may be missing.' : 'No events are on the calendar yet.'}</p>{/if}
		{#if data.calendarFailed && (next || cards.length)}<p class="none">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}
	</section>

	<Feed {person} {forum} />
	</div>
</div>

<style>
	.applied { display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; margin-bottom: 16px; font-size: 14.5px; }
	.answers { font-size: 14.5px; }
	.answers summary { cursor: pointer; color: var(--maia-accent); width: fit-content; }
	.answers h3 { margin: 12px 0 2px; font-size: 13.5px; font-weight: 600; }
	.answers p { margin: 0; white-space: pre-wrap; color: color-mix(in srgb, var(--maia-ink) 78%, transparent); }

	/* One column: what is waiting, what is coming, then the feed. */
	.home { display: flex; flex-direction: column; gap: 32px; max-width: 760px; }
	.upcoming { display: flex; flex-direction: column; gap: 12px; }
	.top-line { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }
	.head { margin: 0 0 8px; font-family: inherit; font-size: 13px; font-weight: 600; text-transform: none; letter-spacing: 0; color: var(--maia-muted); }
	.none { margin: 0; color: var(--maia-muted); }
	.signed { font-size: 13px; font-weight: 600; }

	.ticket { --tint: var(--maia-action); border: 1px solid color-mix(in srgb, var(--tint) 40%, var(--maia-border)); border-radius: var(--p-radius); overflow: hidden; background: var(--maia-card); }
	.ticket.aisf { --tint: #2f9a72; }
	.ticket.talk { --tint: #3b78c4; }
	.ticket.social { --tint: #c9632f; }
	.ticket.organizers { --tint: #a8822f; }
	.art { display: flex; flex-direction: column; gap: 4px; padding: 18px 20px 20px; background: linear-gradient(150deg, color-mix(in srgb, var(--tint) 34%, var(--maia-card)), var(--maia-card) 75%); }
	.pic .art { min-height: 220px; justify-content: flex-end; color: #f7f3fa; text-shadow: 0 1px 12px rgb(0 0 0 / 0.5);
		background: linear-gradient(to top, rgb(0 0 0 / 0.88), rgb(0 0 0 / 0.55) 50%, rgb(0 0 0 / 0.25) 80%, rgb(0 0 0 / 0.6)), var(--img) center / cover no-repeat, var(--tint); }
	.top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
	.pic .top { margin-bottom: auto; padding-bottom: 40px; }
	.tag { padding: 2px 8px; border-radius: 5px; font-size: 12px; background: color-mix(in srgb, var(--tint) 30%, transparent); color: var(--maia-ink); }
	.pic .tag { background: rgb(20 14 28 / 0.8); color: #f7f3fa; }
	.clock { font-family: 'Chakra Petch', sans-serif; font-size: 16px; font-weight: 600; line-height: 1.4; font-variant-numeric: tabular-nums; }
	.label { font-size: 14px; color: var(--maia-muted); }
	.pic .label, .pic .place { color: inherit; opacity: 0.88; }
	.ticket h3 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-size: 20px; line-height: 1.2; font-weight: 600; overflow-wrap: anywhere; text-transform: none; letter-spacing: -0.01em; }
	.ticket h3 a { color: inherit; }
	.ticket h3 a:hover { text-decoration: underline; text-underline-offset: 4px; }
	.place { font-size: 14px; color: var(--maia-muted); margin-top: 4px; }
	.mid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; padding: 14px 20px; border-top: 1px solid var(--maia-border); }
	.mid h4 { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--maia-muted); }
	.mid ol { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
	.going { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; }
	.going .p-small { white-space: nowrap; }
	.faces { display: inline-flex; gap: 3px; }
	.foot { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 20px; border-top: 1px solid var(--maia-border); }
	.foot .row { flex: 1 1 200px; min-width: 0; }
	.foot .row:empty { display: none; }
	.code { margin-left: auto; order: 2; }

	/* What is due, with a date stamp on every row. */
	.list { margin: 0; padding: 0; list-style: none; }
	.list li { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 14px; align-items: start; padding: 12px 16px; }
	.list li + li { border-top: 1px solid var(--maia-border); }
	.stamp { display: flex; flex-direction: column; align-items: center; padding: 4px 0; border-radius: 7px; background: color-mix(in srgb, var(--maia-ink) 6%, transparent); line-height: 1.05; }
	.stamp span { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--maia-muted); }
	.stamp strong { font-family: 'Chakra Petch', sans-serif; font-size: 19px; font-weight: 600; }
	.row { min-width: 0; }
	.due { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.due > span { display: flex; flex-direction: column; min-width: 0; }
	.due .what { font-weight: 600; font-size: 15px; }
	.due .p-btn { flex: none; }

	@media (max-width: 560px) {
		.art, .mid, .foot { padding-left: 16px; padding-right: 16px; }
		.code { margin-left: 0; width: 100%; order: 0; }
		.code :global(.p-btn) { width: 100%; justify-content: center; }
	}
</style>
