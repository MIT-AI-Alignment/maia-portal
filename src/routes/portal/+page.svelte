<script lang="ts">
	import { db, me, peopleById } from '$lib/portal/store';
	import { ROLES, TERM, can, currentWeek, termOver } from '$lib/portal/model';
	import type { PortalEvent } from '$lib/portal/model';
	import { scheduleFor } from '$lib/portal/schedule';
	import { ago, dayKey, longDay, percent, relativeDay, shortDay, when } from '$lib/portal/format';
	import { mean, scored } from '$lib/portal/brier';
	import MonthCalendar from '$lib/portal/components/MonthCalendar.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	export let data;

	const now = new Date();
	const nowIso = now.toISOString();
	const today = dayKey(now);
	const over = termOver();
	const week = currentWeek();
	let selected = today;

	$: person = $me!;
	$: schedule = scheduleFor($db, person, data.calendar);
	$: going = new Set(schedule.filter(event => ($db.rsvps[event.id] ?? []).includes(person.id) || event.source === 'aisf').map(event => event.id));

	// Agenda: the next two weeks grouped by day, or the day picked on the calendar.
	$: horizon = dayKey(new Date(now.getTime() + 14 * 864e5));
	$: agenda = schedule.filter(event =>
		selected === today
			? (event.end ?? event.start) >= nowIso && dayKey(event.start) <= horizon
			: dayKey(event.start) === selected);
	$: days = agenda.reduce((groups, event) => {
		const key = dayKey(event.start);
		const last = groups[groups.length - 1];
		if (last?.key === key) last.events.push(event);
		else groups.push({ key, events: [event] });
		return groups;
	}, [] as { key: string; events: PortalEvent[] }[]);

	$: open = $db.questions.filter(q => q.outcome === undefined && q.closes > nowIso).sort((a, b) => a.closes.localeCompare(b.closes));
	$: myForecasts = new Map($db.forecasts.filter(f => f.personId === person.id).map(f => [f.questionId, f.p]));
	$: record = scored(person.id, $db.questions, $db.forecasts);
	$: myBrier = mean(record.map(item => item.score));

	// What this person should do next, derived from their role.
	$: todo = [
		...(person.cohortId && !over && !$db.forms.some(f => f.personId === person.id && f.week === week)
			? [{ text: `Submit your week ${week} attendance and feedback form`, href: '/portal/aisf/', action: 'Fill in' }] : []),
		...(over ? [] : $db.cohorts.filter(c => c.facilitatorIds.includes(person.id)).flatMap(cohort => {
			const fellows = $db.people.filter(p => p.cohortId === cohort.id);
			const marked = $db.register.filter(r => r.week === week && fellows.some(f => f.id === r.personId)).length;
			return marked < fellows.length
				? [{ text: `Mark week ${week} attendance for cohort ${cohort.id} (${marked} of ${fellows.length} done)`, href: '/portal/aisf/', action: 'Open register' }] : [];
		})),
		...(can(person.role, 'approvals') ? (() => {
			const pending = $db.switches.filter(s => s.status === 'pending').length + $db.membership.filter(m => m.status === 'pending').length;
			return pending ? [{ text: `${pending} requests are waiting for an exec decision`, href: '/portal/aisf/', action: 'Review' }] : [];
		})() : []),
		...$db.meetings
			.filter(m => (m.a === person.id || m.b === person.id) && (m.status === 'open' || (m.status === 'proposed' && m.proposedBy !== person.id)))
			.slice(0, 3)
			.map(m => {
				const other = $peopleById.get(m.a === person.id ? m.b : m.a)?.name ?? 'someone';
				return m.status === 'open'
					? { text: `Find a time for your one-on-one with ${other}`, href: '/portal/meet/', action: 'Propose' }
					: { text: `${other} proposed a one-on-one`, note: m.at ? when(m.at) : '', href: '/portal/meet/', action: 'Reply' };
			}),
		...(can(person.role, 'card') && !person.card ? [{ text: 'Request card access to the MAIA office', href: '/portal/account/', action: 'Request' }] : []),
		...open.filter(q => !myForecasts.has(q.id)).slice(0, 2).map(q => ({
			text: q.title, note: `Closes ${shortDay(q.closes)}`, href: `/portal/forecasts/#${q.id}`, action: 'Forecast'
		}))
	] as { text: string; note?: string; href: string; action: string }[];

	$: activity = [
		...$db.comments.map(c => ({
			at: c.createdAt, who: c.authorId, href: `/portal/forum/${c.postId}/#c-${c.id}`,
			verb: c.parentId ? 'replied in' : 'commented on', excerpt: c.body
		})),
		...$db.annotations.filter(a => a.note).map(a => ({
			at: a.createdAt, who: a.authorId, href: `/portal/forum/${a.postId}/`, verb: 'left a margin note on', excerpt: a.note ?? ''
		}))
	].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
	$: postTitle = (href: string) => $db.posts.find(p => href.includes(`/${p.id}/`))?.title.replace(/^Linkpost: /, '') ?? 'a post';
</script>

<svelte:head><title>Dashboard · MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>{longDay(now)}</h1>
			<p class="p-muted">
				{person.name}{#if !over && (person.cohortId || person.role !== 'member')} · AISF {TERM.label}, week {week} of {TERM.weeks}{/if}
			</p>
		</div>
		<a class="role" href="/portal/account/" title={ROLES[person.role].summary}>Signed in as <RoleTag role={person.role} /></a>
	</div>

	<div class="p-grid two">
		<div class="p-stack">
			{#if todo.length}
				<section class="p-card">
					<header><h2>To do</h2></header>
					<ul class="p-list">
						{#each todo as item}
							<li class="p-row">
								<span>{item.text}{#if item.note}<span class="p-small p-muted"> · {item.note}</span>{/if}</span>
								<a class="p-btn small" href={item.href}>{item.action}</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			<section class="p-card">
				<header>
					<h2>{selected === today ? 'Next two weeks' : relativeDay(selected)}</h2>
					{#if selected === today}<a class="p-link p-small" href="/portal/events/">All events</a>
					{:else}<button type="button" class="p-link p-small" on:click={() => (selected = today)}>Back to agenda</button>{/if}
				</header>
				{#each days as group (group.key)}
					{#if selected === today}<h3 class="day">{relativeDay(group.key)}{#if group.key === today || relativeDay(group.key) === 'Tomorrow'}<span class="p-muted"> · {shortDay(group.key)}</span>{/if}</h3>{/if}
					<ul class="p-list">
						{#each group.events as event (event.id)}<li><EventRow {event} lead="time" /></li>{/each}
					</ul>
				{:else}
					<p class="p-empty">{selected === today ? 'Nothing scheduled in the next two weeks.' : 'No events on this day.'}</p>
				{/each}
				{#if data.calendarFailed}<p class="p-empty p-small">The public MAIA calendar could not be loaded, so only portal events are shown.</p>{/if}
			</section>
		</div>

		<div class="p-stack">
			<section class="p-card"><MonthCalendar events={schedule} bind:selected {going} compact /></section>

			<section class="p-card">
				<header><h2>Forecasts</h2><a class="p-link p-small" href="/portal/forecasts/">{open.length} open</a></header>
				<div class="score">
					<span class="p-num big">{myBrier === undefined ? '–' : myBrier.toFixed(3)}</span>
					<span class="p-small p-muted">
						{#if myBrier === undefined}Your Brier score appears after a question you forecast resolves.
						{:else}Your Brier score over {record.length} resolved questions. Always saying 50% scores 0.250.{/if}
					</span>
				</div>
				<ul class="p-list top">
					{#each open.filter(q => myForecasts.has(q.id)).slice(0, 3) as question (question.id)}
						<li class="p-row">
							<a class="question" href="/portal/forecasts/#{question.id}">{question.title}</a>
							<span class="p-num">{percent(myForecasts.get(question.id) ?? 0)}</span>
						</li>
					{/each}
				</ul>
			</section>

			<section class="p-card">
				<header><h2>In the forum</h2><a class="p-link p-small" href="/portal/forum/">Forum</a></header>
				<ul class="p-list">
					{#each activity as item}
						<li>
							<a href={item.href} class="activity">
								<span class="p-small p-muted"><strong>{$peopleById.get(item.who)?.name ?? 'Someone'}</strong> {item.verb} {postTitle(item.href)} · {ago(item.at)}</span>
								<span class="excerpt">{item.excerpt}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		</div>
	</div>
</div>

<style>
	.role { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--maia-muted); }
	.day { padding: 12px 16px 0; font-size: 13px; }
	.day + :global(.p-list) { border-bottom: 1px solid var(--maia-border); }
	.day + :global(.p-list:last-of-type) { border-bottom: 0; }
	.score { display: flex; align-items: center; gap: 14px; padding: 14px 16px; }
	.big { font-size: 26px; font-weight: 500; letter-spacing: -0.02em; }
	.top { border-top: 1px solid var(--maia-border); }
	.top:empty { display: none; }
	.question { font-size: 14px; }
	.question:hover, .activity:hover .excerpt { color: var(--maia-accent); }
	.activity { display: block; }
	.activity strong { font-weight: 600; color: var(--maia-ink); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 14px; margin-top: 2px; }
</style>
