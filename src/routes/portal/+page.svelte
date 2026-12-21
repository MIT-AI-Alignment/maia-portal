<script lang="ts">
	// Home: one timeline from now on (home.ts). Things waiting on you sit at Now or at their deadline, the
	// next event opens up as a ticket, and the next two weeks follow as stops on the line. What happened at
	// MAIA lately sits beside it, or under it on a phone. Setting up the account has its own page (setup.ts).
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import MyCode from '$lib/portal/components/MyCode.svelte';
	import { notices } from '$lib/portal/notices';
	import { db, dismissNotice, me, peopleById } from '$lib/portal/store';
	import { TERM, currentWeek, termOver } from '$lib/portal/model';
	import type { PortalEvent } from '$lib/portal/model';
	import { AUDIENCE_LABEL, scheduleFor } from '$lib/portal/schedule';
	import { ago, day, dayKey, dayNumber, longDay, monthShort, relativeDay, shortDay, time } from '$lib/portal/format';
	import { notOpen, notOpenFor } from '$lib/portal/opening';
	import { attendanceNow } from '$lib/portal/attendanceNow';
	import { isMeeting } from '$lib/portal/meetings';
	import { rsvpHost } from '$lib/portal/events';
	import { dues, goingTo, lookOf, posterOf, timeline } from '$lib/portal/home';
	import { setupSteps, snoozed } from '$lib/portal/setup';

	export let data;

	const now = new Date();
	const nowIso = now.toISOString();
	const today = dayKey(now);
	const over = termOver();
	const week = currentWeek();

	$: person = $me!;
	$: schedule = scheduleFor($db, person, data.calendar);
	$: forum = !notOpenFor(person.role);

	// Waiting on you, then the line.
	$: waiting = notices($db, person).filter(item => !notOpen(person.role, item.href.split(/[?#]/)[0]));
	$: due = dues($db, person, waiting, forum, now);
	$: line = timeline(schedule, due.dated, now);
	// The next event is always the ticket here; the rest of the two weeks list beside it.
	$: rest = line.stops.filter(stop => !(stop.kind === 'event' && stop.event.id === next?.id));
	// The next event, ticket or not, shows who is going, its readings and the check-in code.
	$: next = line.next;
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
		return relative === 'Tomorrow' ? relative : `${day(at).split(',')[0]} ${dayNumber(at)}`;
	}

	// A session or event they take attendance at, on now or within the hour: one large button at the top.
	$: taking = attendanceNow($db, person, now);
	// Someone waiting on a membership decision sees that their application was submitted.
	$: applied = $db.membership.filter(m => m.personId === person.id && m.status === 'pending').sort((a, b) => b.at.localeCompare(a.at));

	// At MAIA: forum activity (once the forum is open to them) and where they were checked in lately.
	$: updates = [
		...(forum ? [
			...$db.posts.map(p => ({ at: p.createdAt, who: p.authorId, text: p.title.replace(/^Linkpost: /, ''), verb: 'posted', href: `/portal/forum/${p.id}/` })),
			...$db.comments.map(c => ({ at: c.createdAt, who: c.authorId, text: c.body, verb: `commented on ${postTitle(c.postId)}`, href: `/portal/forum/${c.postId}/#c-${c.id}` }))
		] : []),
		...schedule.filter(e => e.start < nowIso && e.start >= new Date(now.getTime() - 30 * 864e5).toISOString() && ($db.checkins[e.id] ?? []).includes(person.id))
			.map(e => ({ at: e.start, who: '', text: e.title, verb: 'You were checked in at', href: '/portal/history/' }))
	].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
	function postTitle(id: string) {
		return $db.posts.find(p => p.id === id)?.title.replace(/^Linkpost: /, '') ?? 'a post';
	}

	// Setting up: its own page after sign-in, until done or put off (setup.ts).
	$: steps = setupSteps($db, person, data.calendars);
	$: open = steps.filter(step => !step.done).length;
	onMount(() => {
		if (open && !snoozed(person, now) && !$page.data.portal?.viewingAs) goto('/portal/setup/', { replaceState: true });
	});
</script>

<svelte:head><title>Dashboard | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>{longDay(now)}<PageHelp /></h1>
			<p class="p-muted">
				{person.name}{#if !over && (person.cohortId || person.role !== 'member')}, AISF {TERM.label}, week {week} of {TERM.weeks}{/if}
			</p>
		</div>
		{#if open}<a class="p-btn" href="/portal/setup/" title="Your photo, bio, calendars and the rest">Finish setting up<span class="p-count">{open}</span></a>{/if}
	</div>

	{#if taking.length}
		<div class="taking">
			{#each taking as item (item.key)}
				<section class="p-card take">
					<div>
						<h2>{item.title}</h2>
						<p class="p-muted">{time(item.start)} – {time(item.end)}{#if item.place}, {item.place}{/if}{#if item.of}, {item.here} of {item.of} checked in{/if}</p>
					</div>
					<a class="p-btn primary" href={item.href} title="Open the camera to scan QR codes, or mark people by hand"><i class="fa-solid fa-qrcode" aria-hidden="true"></i>Take attendance</a>
				</section>
			{/each}
		</div>
	{/if}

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
		<section class="next" aria-label="Your next event">
			<h2 class="head">{next ? whenLabel(next.start) : 'Next'}</h2>
			{#if next && poster}
				<article class="ticket {lookOf(next)}" class:pic={!!next.poster} style:--img={next.poster ? `url('${next.poster}')` : null}>
					<div class="art">
						<div class="top">
							{#if tag}<span class="tag">{tag}</span>{:else}<span></span>{/if}
							<span class="clock">{time(next.start) || 'All day'}</span>
						</div>
						{#if poster.label}<span class="label">{poster.label}</span>{/if}
						<h3>{#if next.url}<a href={next.url} target="_blank" rel="noopener">{poster.title}</a>{:else}{poster.title}{/if}</h3>
						<span class="place">{[next.location, next.end && time(next.end) ? `until ${time(next.end)}` : ''].filter(Boolean).join(', ')}</span>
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
						{#if codeOpen}<span class="code"><MyCode button="Check in" /></span>
						{:else if checksIn}<span class="p-small p-muted">Check-in opens at {time(new Date(Date.parse(next.start) - 3600e3).toISOString())}</span>{/if}
						<div class="row"><EventRow event={next} lead="none" titled={false} detailed={false} compact /></div>
					</div>
				</article>
			{:else}
				<p class="p-card none">Nothing in the next two weeks.</p>
			{/if}
		</section>

		<section class="week" aria-label="Coming up">
			<h2 class="head">Coming up</h2>
			<ul class="p-card list">
				{#each rest as stop (stop.kind + (stop.kind === 'event' ? stop.event.id : stop.due.href + stop.due.text))}
					<li>
						<span class="stamp" aria-hidden="true"><span>{weekday(stop.at)}</span><strong>{dayNumber(stop.at)}</strong></span>
						{#if stop.kind === 'event'}
							<div class="row"><EventRow event={stop.event} lead="none" compact chips /></div>
						{:else}
							<div class="due">
								<span><span class="what">{stop.due.text}</span><span class="p-small p-muted">By {time(stop.at)}</span></span>
								<a class="p-btn small primary" href={stop.due.href}>{stop.due.action}</a>
							</div>
						{/if}
					</li>
				{:else}
					<li class="p-muted">Nothing else in the next two weeks.</li>
				{/each}
			</ul>
			<p class="more">
				{#if data.calendarFailed}<span class="p-small p-muted">A MAIA calendar could not be loaded, so some events may be missing.</span>{/if}
				<a class="p-link p-small" href="/portal/events/">All events</a>
			</p>
		</section>
	</div>

	<section class="updates" aria-label="At MAIA">
		<h2 class="head">At MAIA</h2>
		{#if updates.length}
			<ul>
				{#each updates as item (item.href + item.at)}
					<li>
						<a class="p-card" href={item.href}>
							<span class="p-small p-muted">{#if item.who}<strong>{$peopleById.get(item.who)?.name ?? 'Someone'}</strong> {/if}{item.verb}, {ago(item.at)}</span>
							<span class="excerpt">{item.text}</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="p-card none">Nothing new in the last month.</p>
		{/if}
	</section>
</div>

<style>
	.p-head .p-btn { display: inline-flex; align-items: center; gap: 8px; }
	.taking { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
	.p-card.take { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 16px 18px; border-color: var(--maia-action); background: color-mix(in srgb, var(--maia-action) 10%, var(--maia-card)); }
	.take > div { min-width: 0; }
	.take h2 { margin: 0 0 4px; font-size: 17px; }
	.take p { margin: 0; font-size: 14px; }
	.take .p-btn { height: 44px; padding: 0 20px; font-size: 15px; gap: 10px; }
	.take .p-btn i { font-size: 18px; }
	@media (max-width: 560px) { .p-card.take { align-items: stretch; } .take .p-btn { width: 100%; } }
	.applied { display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; margin-bottom: 16px; font-size: 14.5px; }
	.answers { font-size: 14.5px; }
	.answers summary { cursor: pointer; color: var(--maia-accent); width: fit-content; }
	.answers h3 { margin: 12px 0 2px; font-size: 13.5px; font-weight: 600; }
	.answers p { margin: 0; white-space: pre-wrap; color: color-mix(in srgb, var(--maia-ink) 78%, transparent); }

	/* Next event (the ticket) beside what is coming up; At MAIA underneath. */
	.home { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: start; max-width: 1180px; }
	@media (max-width: 1000px) { .home { grid-template-columns: minmax(0, 1fr); max-width: 680px; } }
	.head { margin: 0 0 10px; font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	.none { margin: 0; padding: 16px; color: var(--maia-muted); font-size: 14.5px; }

	.ticket { --tint: var(--maia-action); border: 1px solid color-mix(in srgb, var(--tint) 40%, var(--maia-border)); border-radius: 12px; overflow: hidden; background: var(--maia-card); }
	.ticket.aisf { --tint: #2f9a72; }
	.ticket.talk { --tint: #3b78c4; }
	.ticket.social { --tint: #c9632f; }
	.ticket.organizers { --tint: #a8822f; }
	.art { display: flex; flex-direction: column; gap: 4px; padding: 18px 20px 20px; background: linear-gradient(150deg, color-mix(in srgb, var(--tint) 34%, var(--maia-card)), var(--maia-card) 75%); }
	.pic .art { min-height: 220px; justify-content: flex-end; color: #f7f3fa; text-shadow: 0 1px 12px rgb(0 0 0 / 0.5);
		background: linear-gradient(to top, rgb(0 0 0 / 0.88), rgb(0 0 0 / 0.55) 50%, rgb(0 0 0 / 0.1) 90%), var(--img) center / cover no-repeat, var(--tint); }
	.top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
	.pic .top { margin-bottom: auto; padding-bottom: 40px; }
	.tag { padding: 2px 8px; border-radius: 5px; font-size: 12px; background: color-mix(in srgb, var(--tint) 30%, transparent); color: var(--maia-ink); }
	.pic .tag { background: rgb(20 14 28 / 0.8); color: #f7f3fa; }
	.clock { font-family: 'Chakra Petch', sans-serif; font-size: 26px; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums; }
	.label { font-size: 14px; color: var(--maia-muted); }
	.pic .label, .pic .place { color: inherit; opacity: 0.88; }
	.ticket h3 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-size: clamp(24px, 3vw, 32px); line-height: 1.05; font-weight: 600; overflow-wrap: anywhere; text-transform: none; letter-spacing: -0.01em; }
	.ticket h3 a { color: inherit; }
	.ticket h3 a:hover { text-decoration: underline; text-underline-offset: 4px; }
	.place { font-size: 14px; color: var(--maia-muted); margin-top: 4px; }
	.mid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; padding: 14px 20px; border-top: 1px solid var(--maia-border); }
	.mid h4 { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--maia-muted); }
	.mid ol { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
	.going { display: inline-flex; align-items: center; gap: 10px; }
	.faces { display: inline-flex; }
	.faces > :global(*) { margin-left: -6px; box-shadow: 0 0 0 2px var(--maia-card); border-radius: 50%; }
	.faces > :global(*:first-child) { margin-left: 0; }
	.foot { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 20px; border-top: 1px solid var(--maia-border); }
	.foot .row { flex: 1 1 200px; min-width: 0; }
	.foot .row:empty { display: none; }
	.code { margin-left: auto; order: 2; }

	/* Coming up: one list, a date stamp on every row, deadlines among the events. */
	.list { margin: 0; padding: 0; list-style: none; }
	.list li { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 14px; align-items: start; padding: 12px 16px; }
	.list li + li { border-top: 1px solid var(--maia-border); }
	.list li.p-muted { display: block; font-size: 14.5px; }
	.stamp { display: flex; flex-direction: column; align-items: center; padding: 4px 0; border-radius: 7px; background: color-mix(in srgb, var(--maia-ink) 6%, transparent); line-height: 1.05; }
	.stamp span { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--maia-muted); }
	.stamp strong { font-family: 'Chakra Petch', sans-serif; font-size: 19px; font-weight: 600; }
	.row { min-width: 0; }
	.due { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.due > span { display: flex; flex-direction: column; min-width: 0; }
	.due .what { font-weight: 600; font-size: 15px; }
	.due .p-btn { flex: none; }
	.more { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; margin: 10px 2px 0; }

	/* At MAIA: recent forum activity and check-ins, in a row of cards. */
	.updates { margin-top: 28px; max-width: 1180px; }
	.updates ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
	.updates a { display: flex; flex-direction: column; gap: 4px; height: 100%; padding: 12px 14px; color: inherit; text-decoration: none; }
	.updates a:hover .excerpt { color: var(--maia-accent); }
	.updates strong { font-weight: 600; color: var(--maia-ink); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 14px; }
	@media (max-width: 560px) {
		.updates li:nth-child(n + 4) { display: none; }
		.art, .mid, .foot { padding-left: 16px; padding-right: 16px; }
		.code { margin-left: 0; width: 100%; order: 0; }
		.code :global(.p-btn) { width: 100%; justify-content: center; }
	}
</style>
