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
	$: ticket = line.ticket;
	$: poster = ticket ? posterOf(ticket) : undefined;
	// The next event, ticket or not, shows who is going, its readings and the check-in code.
	$: next = line.next;
	$: going = next ? goingTo($db, next) : [];
	// Checking in by code is for AISF sessions and member meetings, from an hour before until the end.
	$: codeOpen = !!next && (next.source === 'aisf' || isMeeting(next)) && Date.parse(next.start) - 3600e3 <= now.getTime() && now.getTime() <= Date.parse(next.end ?? next.start);
	$: tag = ticket ? tagOf(ticket) : '';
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
		<ol class="line" aria-label="Coming up">
			<li class="stop now">
				<span class="when"><strong>Now</strong><span>{time(nowIso)}</span></span>
				<span class="dot" aria-hidden="true"></span>
				<div class="what">
					{#if due.now.length}
						<ul class="todo">
							{#each due.now as item (item.href + item.text)}
								<li>
									<span class="text">{item.text}{#if item.note}<span class="p-muted">, {item.note}</span>{/if}</span>
									<a class="p-link go" href={item.href}>{item.action}</a>
									{#if item.dismiss}<button title="Dismiss" aria-label="Dismiss {item.text}" type="button" class="x" on:click={() => dismissNotice(item.dismiss ?? '')}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			</li>

			{#if ticket && poster}
				<li class="stop ticket-stop {lookOf(ticket)}">
					<span class="when"><strong>{whenLabel(ticket.start)}</strong><span>{time(ticket.start) || 'All day'}</span></span>
					<span class="dot" aria-hidden="true"></span>
					<article class="ticket {lookOf(ticket)}">
						<div class="poster" style:--img="url('{ticket.poster}')">
							<span class="stamp" aria-hidden="true"><span>{monthShort(ticket.start)}</span><strong>{dayNumber(ticket.start)}</strong></span>
							{#if tag}<span class="tag">{tag}</span>{/if}
							<div class="words">
								{#if poster.label}<span class="label">{poster.label}</span>{/if}
								<h2>{#if ticket.url}<a href={ticket.url} target="_blank" rel="noopener">{poster.title}</a>{:else}{poster.title}{/if}</h2>
								<span class="place">{[time(ticket.start) && ticket.end ? `${time(ticket.start)} to ${time(ticket.end)}` : time(ticket.start), ticket.location].filter(Boolean).join(', ')}</span>
							</div>
						</div>
						{#if going.length || ticket.readings?.length || codeOpen || ticket.source === 'portal'}
							<div class="foot">
								{#if going.length}
									<span class="going" title="{going.length} going">
										<span class="faces">{#each going.slice(0, 5) as id (id)}<Avatar small {id} name={$peopleById.get(id)?.name ?? ''} />{/each}</span>
										<span class="p-small p-muted">{going.length} going</span>
									</span>
								{/if}
								{#if ticket.readings?.length}
									<details class="readings">
										<summary>{ticket.readings.length} {ticket.readings.length === 1 ? 'reading' : 'readings'}</summary>
										<ol>{#each ticket.readings as item}<li>{#if item.url}<a class="p-link" href={item.url} target="_blank" rel="noopener">{item.title}</a>{:else}{item.title}{/if}</li>{/each}</ol>
									</details>
								{/if}
								{#if codeOpen}<span class="code"><MyCode button="Check-in code" /></span>{/if}
								{#if ticket.source === 'portal'}<div class="row"><EventRow event={ticket} lead="none" titled={false} detailed={false} compact /></div>{/if}
							</div>
						{/if}
					</article>
				</li>
			{/if}

			{#each line.stops as stop, i (stop.kind + (stop.kind === 'event' ? stop.event.id : stop.due.href + stop.due.text))}
				{@const first = i === 0 ? (ticket ? dayOf(ticket.start) !== dayOf(stop.at) : true) : dayOf(line.stops[i - 1].at) !== dayOf(stop.at)}
				{#if stop.kind === 'event'}
					<li class="stop {lookOf(stop.event)}">
						<span class="when">{#if first}<strong>{whenLabel(stop.at)}</strong>{/if}<span>{time(stop.at) || 'All day'}</span></span>
						<span class="dot" aria-hidden="true"></span>
						<div class="what" class:card={!ticket && stop.event.id === next?.id}>
							<EventRow event={stop.event} lead="none" compact chips />
							{#if !ticket && stop.event.id === next?.id && (going.length || stop.event.readings?.length || codeOpen)}
								<div class="extras">
									{#if going.length}
										<span class="going" title="{going.length} going">
											<span class="faces">{#each going.slice(0, 5) as id (id)}<Avatar small {id} name={$peopleById.get(id)?.name ?? ''} />{/each}</span>
											<span class="p-small p-muted">{going.length} going</span>
										</span>
									{/if}
									{#if stop.event.readings?.length}
										<details class="readings">
											<summary>{stop.event.readings.length} {stop.event.readings.length === 1 ? 'reading' : 'readings'}</summary>
											<ol>{#each stop.event.readings as item}<li>{#if item.url}<a class="p-link" href={item.url} target="_blank" rel="noopener">{item.title}</a>{:else}{item.title}{/if}</li>{/each}</ol>
										</details>
									{/if}
									{#if codeOpen}<span class="code"><MyCode button="Check-in code" /></span>{/if}
								</div>
							{/if}
						</div>
					</li>
				{:else}
					<li class="stop deadline">
						<span class="when">{#if first}<strong>{whenLabel(stop.at)}</strong>{/if}<span>{time(stop.at)}</span></span>
						<span class="dot" aria-hidden="true"></span>
						<div class="what due">
							<span>{stop.due.text}</span>
							<a class="p-link go" href={stop.due.href}>{stop.due.action}</a>
						</div>
					</li>
				{/if}
			{/each}

			<li class="stop end">
				<span class="when"></span>
				<span class="dot" aria-hidden="true"></span>
				<div class="what">
					{#if !ticket && !line.stops.length}<p class="p-muted">Nothing in the next two weeks.</p>{/if}
					{#if data.calendarFailed}<p class="p-small p-muted">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}
					<a class="p-link p-small" href="/portal/events/">All events</a>
				</div>
			</li>
		</ol>

		<aside class="updates" aria-label="At MAIA">
			<h2>At MAIA</h2>
			{#if !updates.length}<p class="p-small p-muted quiet">Nothing new in the last month.</p>{/if}
			{#if updates.length}
				<ul>
					{#each updates as item (item.href + item.at)}
						<li>
							<a href={item.href}>
								<span class="p-small p-muted">{#if item.who}<strong>{$peopleById.get(item.who)?.name ?? 'Someone'}</strong> {/if}{item.verb}, {ago(item.at)}</span>
								<span class="excerpt">{item.text}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</aside>
	</div>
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

	/* The page: the line, and At MAIA beside it on a wide screen. */
	.home { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 32px; align-items: start; max-width: 1120px; }
	@media (max-width: 1100px) { .home { grid-template-columns: minmax(0, 760px); } }

	/* One line down the page. Each stop: when, a dot on the line, what. */
	.line { --gutter: 92px; --c: var(--maia-accent); list-style: none; margin: 0; padding: 0; position: relative; }
	.line::before { content: ''; position: absolute; left: calc(var(--gutter) + 15px); top: 12px; bottom: 18px; width: 2px; background: var(--maia-border); }
	.stop { display: grid; grid-template-columns: var(--gutter) 32px minmax(0, 1fr); align-items: start; padding-bottom: 14px; position: relative; }
	.when { display: flex; flex-direction: column; align-items: flex-end; text-align: right; font-size: 13px; color: var(--maia-muted); line-height: 1.3; padding-top: 1px; font-variant-numeric: tabular-nums; }
	.when strong { color: var(--maia-ink); font-weight: 600; font-size: 13.5px; }
	.dot { justify-self: center; margin-top: 5px; width: 12px; height: 12px; border-radius: 50%; background: var(--maia-canvas); border: 2px solid var(--c); position: relative; z-index: 1; }
	.what { min-width: 0; }
	.stop.aisf { --c: var(--p-s3); }
	.stop.talk { --c: var(--p-s1); }
	.stop.social { --c: var(--p-s2); }
	.stop.organizers { --c: var(--p-warn); }
	.stop.other { --c: var(--maia-muted); }

	/* Now: an accent rule, then whatever is waiting on you. */
	.now .when strong { color: var(--maia-accent); }
	.now .dot { background: var(--maia-accent); border-color: var(--maia-accent); width: 10px; height: 10px; margin-top: 6px; }
	.now .what { border-top: 1px solid color-mix(in srgb, var(--maia-accent) 45%, transparent); margin-top: 10px; padding-top: 6px; }
	.todo { list-style: none; margin: 0; padding: 0; }
	.todo li { display: flex; align-items: baseline; gap: 14px; padding: 5px 0; font-size: 14.5px; }
	.todo .text { flex: 1; min-width: 0; }
	.go { flex: none; font-size: 14px; }
	.x { flex: none; align-self: center; width: 24px; height: 24px; display: grid; place-items: center; border: 0; border-radius: 5px; background: none; color: var(--maia-muted); cursor: pointer; opacity: 0.55; }
	.x:hover, .x:focus-visible { opacity: 1; background: color-mix(in srgb, var(--maia-ink) 8%, transparent); }
	/* The next event, opened: a soft card in its kind's colour. */
	.what.card { padding: 14px 16px; border: 1px solid color-mix(in srgb, var(--c) 35%, var(--maia-border)); border-radius: 10px; background: color-mix(in srgb, var(--c) 9%, var(--maia-card)); margin-top: -4px; }
	.what.card :global(.title) { font-size: 16.5px; }
	.quiet { margin: 0; padding: 12px; border: 1px dashed var(--maia-border); border-radius: 8px; }
	.extras { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 8px; }
	.due { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 14.5px; }
	.due > span:first-child { min-width: 0; }
	.deadline .dot { width: 8px; height: 8px; margin-top: 7px; background: var(--maia-accent); border-color: var(--maia-accent); }
	.deadline .what { color: color-mix(in srgb, var(--maia-ink) 88%, var(--maia-accent)); }

	/* The ticket: the next event, opened. A poster in its kind's colour, then what to do. */
	.ticket-stop .when strong { font-size: 15px; }
	.ticket-stop .when span { font-size: 15px; color: var(--maia-ink); font-weight: 500; }
	.ticket-stop .dot { width: 14px; height: 14px; margin-top: 4px; background: var(--c); }
	.ticket { border: 1px solid var(--maia-border); border-radius: 10px; overflow: hidden; background: var(--maia-card); --tint: var(--maia-action); }
	.ticket.aisf { --tint: #1f7a5a; }
	.ticket.talk { --tint: #2c63a8; }
	.ticket.social { --tint: #b44d22; }
	.ticket.organizers { --tint: #8a6420; }
	.poster { position: relative; min-height: 190px; padding: 18px 20px; display: flex; flex-direction: column; justify-content: flex-end; color: #f7f3fa;
		background: linear-gradient(to top, rgb(0 0 0 / 0.88), rgb(0 0 0 / 0.6) 45%, rgb(0 0 0 / 0.12) 85%), var(--img) center / cover no-repeat, var(--tint); }
	.stamp { position: absolute; top: 16px; left: 18px; display: flex; flex-direction: column; align-items: center; min-width: 48px; padding: 5px 8px; border-radius: 7px; background: #1d1427; line-height: 1.05; }
	.stamp span { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #b8afc4; }
	.stamp strong { font-family: 'Chakra Petch', sans-serif; font-size: 22px; font-weight: 600; }
	.tag { position: absolute; top: 18px; right: 18px; padding: 3px 9px; border-radius: 5px; background: #1d1427; font-size: 12px; }
	.words { display: flex; flex-direction: column; gap: 4px; margin-top: 64px; }
	.words { text-shadow: 0 1px 12px rgb(0 0 0 / 0.5); }
	.label { font-size: 13px; opacity: 0.88; }
	.poster h2 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-size: clamp(26px, 4vw, 38px); line-height: 0.98; font-weight: 600; text-transform: uppercase; letter-spacing: -0.005em; overflow-wrap: anywhere; }
	.poster h2 a { color: inherit; }
	.poster h2 a:hover { text-decoration: underline; text-underline-offset: 4px; }
	.place { font-size: 14px; opacity: 0.88; }
	.foot .row { flex: 1 1 240px; min-width: 0; }
	.foot { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 12px 18px; }
	.going { display: inline-flex; align-items: center; gap: 10px; }
	.faces { display: inline-flex; }
	.faces > :global(*) { margin-left: -6px; box-shadow: 0 0 0 2px var(--maia-card); border-radius: 50%; }
	.faces > :global(*:first-child) { margin-left: 0; }
	.readings summary { cursor: pointer; font-size: 14px; color: var(--maia-accent); }
	.readings ol { margin: 8px 0 0; padding-left: 18px; font-size: 14px; display: flex; flex-direction: column; gap: 3px; }
	.code { margin-left: auto; }

	.end .dot { width: 8px; height: 8px; margin-top: 7px; border-color: var(--maia-border); }
	.end .what { display: flex; flex-direction: column; gap: 6px; padding-top: 2px; }
	.end p { margin: 0; }

	/* At MAIA. */
	.updates h2 { margin: 2px 0 12px; font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	.updates ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
	.updates a { display: block; padding: 10px 12px; border: 1px solid var(--maia-border); border-radius: 8px; background: var(--maia-card); }
	.updates a:hover .excerpt { color: var(--maia-accent); }
	.updates strong { font-weight: 600; color: var(--maia-ink); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 14px; margin-top: 2px; }

	@media (max-width: 600px) {
		.line { --gutter: 58px; }
		.stop { grid-template-columns: var(--gutter) 24px minmax(0, 1fr); }
		.line::before { left: calc(var(--gutter) + 11px); }
		.when, .when strong { font-size: 12px; }
		.ticket-stop .when strong, .ticket-stop .when span { font-size: 13px; }
		.poster { min-height: 170px; padding: 14px 16px; }
		.stamp { top: 12px; left: 14px; }
		.tag { top: 14px; right: 14px; }
		.foot { padding: 10px 14px; }
		.code { margin-left: 0; width: 100%; }
		.code :global(.p-btn) { width: 100%; justify-content: center; }
		.due { flex-wrap: wrap; }
	}
</style>
