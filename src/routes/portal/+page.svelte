<script lang="ts">
	import { browser } from '$app/environment';
	import Fold from '$lib/portal/components/Fold.svelte';
	import DateField from '$lib/portal/components/DateField.svelte';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { groupOf, notices, prompts } from '$lib/portal/notices';
	import { activity as entriesOf, feed } from '$lib/portal/activity';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, dismissNotice, me, peopleById } from '$lib/portal/store';
	import { ROLES, TERM, can, currentWeek, pollOpen, termOver } from '$lib/portal/model';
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

	// Agenda: everything coming up grouped by day, or the day picked on the calendar.
	$: agenda = schedule.filter(event =>
		selected === today
			? (event.end ?? event.start) >= nowIso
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
	// Everything waiting on this person, under the project it belongs to.
	// Open forecasting questions have their own card below, so they are not repeated here.
	$: todo = [...notices($db, person), ...prompts($db, person)].filter(item => !item.href.startsWith('/portal/forecasts/'));
	$: todoGroups = todo.reduce((groups, item) => {
		const title = groupOf($db, item);
		const group = groups.find(g => g.title === title);
		if (group) group.items.push(item);
		else groups.push({ title, items: [item] });
		return groups;
	}, [] as { title: string; items: typeof todo }[]);
	// Hours this person logged on projects, and what everyone has been doing.
	// The person picks the stretch of time; hours are summed over it, in all and per project.
	const FRAMES = [
		{ value: '7', label: 'Last 7 days' }, { value: '28', label: 'Last 4 weeks' }, { value: '90', label: 'Last 3 months' },
		{ value: 'all', label: 'All time' }, { value: 'custom', label: 'Choose dates' }
	];
	let frame = '7';
	let from = dayKey(new Date(Date.now() - 27 * 864e5));
	let to = today;
	$: range = frame === 'custom' ? { from, to } : { from: frame === 'all' ? '' : dayKey(new Date(Date.now() - (Number(frame) - 1) * 864e5)), to: today };
	$: inRange = (entry: { authorId: string; date: string }) => entry.authorId === person.id && entry.date >= range.from && entry.date <= range.to;
	$: myProjects = $db.projects.filter(p => p.status === 'active' && (p.leadIds.includes(person.id) || p.contributorIds.includes(person.id)));
	$: myHours = myProjects.map(project => {
		const mine = entriesOf($db, project).filter(inRange);
		return { project, hours: mine.reduce((sum, entry) => sum + entry.hours, 0), updates: mine.length };
	});
	$: totalHours = myHours.reduce((sum, row) => sum + row.hours, 0);
	// Both lists scroll inside their card until someone asks for the whole list.
	let allUpdates = false;
	// Which cards are collapsed, kept on this browser.
	let folded: Record<string, boolean> = JSON.parse((browser && localStorage.getItem('maia-portal-folded')) || '{}');
	function toggle(key: string) {
		folded = { ...folded, [key]: !folded[key] };
		localStorage.setItem('maia-portal-folded', JSON.stringify(folded));
	}
	$: openPolls = $db.polls.filter(p => pollOpen(p, nowIso));
	let allForum = false;
	$: updates = feed($db).slice(0, 40);

	$: activity = [
		...$db.comments.map(c => ({
			at: c.createdAt, who: c.authorId, href: `/portal/forum/${c.postId}/#c-${c.id}`,
			verb: c.parentId ? 'replied in' : 'commented on', excerpt: c.body
		})),
		...$db.annotations.filter(a => a.note).map(a => ({
			at: a.createdAt, who: a.authorId, href: `/portal/forum/${a.postId}/`, verb: 'left a margin note on', excerpt: a.note ?? ''
		}))
	].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
	$: postTitle = (href: string) => $db.posts.find(p => href.includes(`/${p.id}/`))?.title.replace(/^Linkpost: /, '') ?? 'a post';
	// Someone waiting on a membership decision sees that their application was submitted.
	$: applied = $db.membership.filter(m => m.personId === person.id && m.status === 'pending').sort((a, b) => b.at.localeCompare(a.at));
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
	</div>

	<div class="p-grid two">
		<div class="p-stack">
			{#if applied.length}
				<section class="p-card">
					<header><h2>Applications</h2></header>
					<ul class="applied">
						{#each applied as item (item.id)}
							<li>
								<div class="p-row"><span>MAIA membership</span><span class="p-ok">Submitted on {shortDay(item.at)}</span></div>
								{#if item.answers.length}
									<details class="answers">
										<summary title="Read what you sent">What you submitted</summary>
										{#each item.answers as answer}<h3>{answer.label}</h3><p>{answer.text}</p>{/each}
									</details>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/if}
			{#if todo.length}
				<section class="p-card" class:folded={folded.todo}>
					<header>
						<h2>To do</h2>
						<span class="more"><span class="p-count">{todo.length}</span><Fold open={!folded.todo} what="to-dos" on:click={() => toggle('todo')} /></span>
					</header>
					{#if !folded.todo}
						{#each todoGroups as group (group.title)}
							<h3 class="group">{group.title}</h3>
							<ul class="p-list">
								{#each group.items as item}
									<li class="p-row">
										<span>{item.text}{#if item.note}<span class="p-muted">, {item.note}</span>{/if}</span>
										<span class="acts">
											<a class="p-btn small" href={item.href}>{item.action}</a>
											{#if 'dismiss' in item && item.dismiss}
												<button title="Hide this notice. Nothing else changes." type="button" class="p-btn small quiet" on:click={() => dismissNotice(item.dismiss ?? '')}>Dismiss</button>
											{/if}
										</span>
									</li>
								{/each}
							</ul>
						{/each}
					{/if}
				</section>
			{/if}
			<section class="p-card" class:folded={folded.questions}>
				<header>
					<h2>Polls and forecasts</h2>
					<span class="more"><a class="p-link p-small" href="/portal/forecasts/">All questions</a><Fold open={!folded.questions} what="polls and forecasts" on:click={() => toggle('questions')} /></span>
				</header>
				{#if !folded.questions}
					<div class="scroll">
						<ul class="p-list">
							{#each openPolls as item (item.id)}
								{@const answers = Object.keys(item.votes).length}
								<li class="p-row">
									<span>{item.title}<span class="p-small p-muted">, poll, {answers} {answers === 1 ? 'answer' : 'answers'}</span></span>
									<a class="p-btn small" href="/portal/forecasts/?tab=pulse#{item.id}">{item.votes[person.id] === undefined ? 'Answer' : 'View'}</a>
								</li>
							{/each}
							{#each open as question (question.id)}
								<li class="p-row">
									<span>{question.title}<span class="p-small p-muted">, closes {shortDay(question.closes)}{#if myForecasts.has(question.id)}, you said {percent(myForecasts.get(question.id) ?? 0)}{/if}</span></span>
									<a class="p-btn small" href="/portal/forecasts/#{question.id}">{myForecasts.has(question.id) ? 'Update' : 'Forecast'}</a>
								</li>
							{/each}
							{#if !openPolls.length && !open.length}<li class="p-muted">No open polls or questions.</li>{/if}
						</ul>
					</div>
				{/if}
			</section>
			<section class="p-card" class:folded={folded.projects}>
				<header>
					<h2>Project activity</h2>
					<span class="more">
						{#if updates.length > 4 && !folded.projects}<button title={allUpdates ? 'Go back to a short list that scrolls' : 'Show the whole list on the page'} type="button" class="p-btn small quiet" on:click={() => (allUpdates = !allUpdates)}>{allUpdates ? 'Show less' : 'Show all'}</button>{/if}
						<a class="p-link p-small" href="/portal/projects/">All projects</a>
						<Fold open={!folded.projects} what="project activity" on:click={() => toggle('projects')} />
					</span>
				</header>
				{#if !folded.projects}
					<div class="scroll" class:all={allUpdates}>
						<ul class="p-list">
							{#each updates as item (item.id)}
								<li>
									<a href="/portal/projects/{item.project.id}/" class="activity">
										<span class="p-small p-muted"><strong>{$peopleById.get(item.authorId)?.name ?? 'Someone'}</strong> on {item.project.name}, {shortDay(item.date)}, {item.hours} h</span>
										<span class="excerpt">{item.text}</span>
									</a>
								</li>
							{:else}
								<li class="p-muted">No activity logged yet.</li>
							{/each}
						</ul>
					</div>
				{/if}
			</section>
			<section class="p-card" class:folded={folded.forum}>
				<header>
					<h2>Forum</h2>
					<span class="more">
						{#if activity.length > 4 && !folded.forum}<button title={allForum ? 'Go back to a short list that scrolls' : 'Show the whole list on the page'} type="button" class="p-btn small quiet" on:click={() => (allForum = !allForum)}>{allForum ? 'Show less' : 'Show all'}</button>{/if}
						<a class="p-link p-small" href="/portal/forum/">All posts</a>
						<Fold open={!folded.forum} what="forum activity" on:click={() => toggle('forum')} />
					</span>
				</header>
				{#if !folded.forum}
					<div class="scroll" class:all={allForum}>
						<ul class="p-list">
							{#each activity as item}
								<li>
									<a href={item.href} class="activity">
										<span class="p-small p-muted"><strong>{$peopleById.get(item.who)?.name ?? 'Someone'}</strong> {item.verb} {postTitle(item.href)}, {ago(item.at)}</span>
										<span class="excerpt">{item.excerpt}</span>
									</a>
								</li>
							{:else}
								<li class="p-muted">Nothing posted yet.</li>
							{/each}
						</ul>
					</div>
				{/if}
			</section>
			{#if myProjects.length}
				<section class="p-card" class:folded={folded.hours}>
					<header>
						<h2>Your hours</h2>
						<span class="more">{#if !folded.hours}<Select small bind:value={frame} label="Time frame" options={FRAMES} />{/if}<Fold open={!folded.hours} what="your hours" on:click={() => toggle('hours')} /></span>
					</header>
					{#if !folded.hours}
						{#if frame === 'custom'}
							<div class="dates">
								<div class="p-field"><span>From</span><DateField bind:value={from} max={to} label="From" /></div>
								<div class="p-field"><span>To</span><DateField bind:value={to} min={from} max={today} label="To" /></div>
							</div>
						{/if}
						<p class="total"><strong class="p-num">{totalHours} h</strong><span class="p-small p-muted">{range.from ? `${shortDay(range.from)} to ${shortDay(range.to)}` : 'since you started logging'}</span></p>
						<ul class="p-list">
							{#each myHours as row (row.project.id)}
								<li class="p-row">
									<a class="p-link" href="/portal/projects/{row.project.id}/">{row.project.name}</a>
									<span class="p-small p-muted">{row.hours} h{row.updates ? `, ${row.updates} ${row.updates === 1 ? 'entry' : 'entries'}` : ', nothing logged'}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</section>
			{/if}
		</div>
		<div class="side" data-tour="schedule">
			<section class="p-card cal">
				<MonthCalendar events={schedule} bind:selected {going} compact />
				{#if data.calendars.length}
					<details class="cals">
						<summary title="Add a MAIA calendar to your own Google Calendar">MAIA calendars</summary>
						<ul class="p-list">
							{#each data.calendars as calendar (calendar.key)}
								<li class="gcal">
									<span><strong>{calendar.name}</strong><span class="p-small p-muted">{calendar.who}{calendar.shown ? '' : ', events not shown here yet'}</span></span>
									<a title="Opens Google Calendar and asks to add this calendar to your own" class="p-btn small" href={calendar.addUrl} target="_blank" rel="noreferrer"><i class="fa-solid fa-plus" aria-hidden="true"></i> Add to my calendar</a>
								</li>
							{/each}
						</ul>
					</details>
				{/if}
			</section>
			<section class="p-card events">
				<header>
					<h2>{selected === today ? 'Upcoming' : relativeDay(selected)}</h2>
					{#if selected === today}<a class="p-link p-small" href="/portal/events/">All events</a>
					{:else}<button title="Go back to everything coming up" type="button" class="p-btn small quiet" on:click={() => (selected = today)}>Show upcoming</button>{/if}
				</header>
				<div class="list">
					{#each days as group (group.key)}
						{#if selected === today}<h3 class="day">{relativeDay(group.key)}{#if group.key === today || relativeDay(group.key) === 'Tomorrow'}<span class="p-muted">, {shortDay(group.key)}</span>{/if}</h3>{/if}
						<ul class="p-list">
							{#each group.events as event (event.id)}<li><EventRow {event} lead="time" /></li>{/each}
						</ul>
					{:else}
						<p class="p-empty">{selected === today ? 'Nothing coming up.' : 'No events on this day.'}</p>
					{/each}
					{#if data.calendarFailed}<p class="p-empty p-small">A MAIA calendar could not be loaded, so some events may be missing.</p>{/if}
				</div>
			</section>
		</div>
	</div>
</div>

<style>
	.applied { list-style: none; margin: 0; padding: 10px 16px 12px; display: flex; flex-direction: column; gap: 10px; font-size: 14.5px; }
	.answers { padding-top: 4px; font-size: 14.5px; }
	.answers summary { cursor: pointer; color: var(--maia-accent); width: fit-content; }
	.answers h3 { margin: 12px 0 2px; font-size: 13.5px; font-weight: 600; }
	.answers p { margin: 0; white-space: pre-wrap; color: color-mix(in srgb, var(--maia-ink) 78%, transparent); }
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
	.dates { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 12px 16px 0; }
	.dates > * { min-width: 0; }
	.total { display: flex; align-items: baseline; gap: 10px; margin: 0; padding: 12px 16px; border-bottom: 1px solid var(--maia-border); }
	.total strong { font-size: 24px; font-weight: 600; }
	.group { padding: 10px 16px 0; font-size: 13px; font-weight: 600; color: var(--maia-muted); border-top: 1px solid var(--maia-border); }
	/* The heading sits right on its first item. */
	.group + :global(.p-list) > :global(li:first-child) { padding-top: 4px; }
	.group:first-of-type { border-top: 0; }
	.acts { display: inline-flex; gap: 4px; flex: none; }
	.gcal { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.gcal > span { display: flex; flex-direction: column; min-width: 0; }
	.gcal strong { font-weight: 600; }
	.gcal .p-btn { flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; }
	.cals { border-top: 1px solid var(--maia-border); }
	.cals summary { cursor: pointer; padding: 10px 16px; font-size: 14px; font-weight: 600; }
	.cals[open] summary { border-bottom: 1px solid var(--maia-border); }
	.scroll { max-height: 340px; overflow-y: auto; }
	.scroll.all { max-height: none; }
	.more { display: inline-flex; align-items: center; gap: 10px; flex: none; }
	.folded > header { border-bottom: 0; }
	/* The calendar and the events under it stay in view while the left column scrolls; the events scroll in their card. */
	.side { position: sticky; top: 20px; display: flex; flex-direction: column; gap: 20px; max-height: calc(100vh - 40px); min-width: 0; }
	.cal { flex: none; }
	.events { display: flex; flex-direction: column; flex: 0 1 auto; min-height: 160px; overflow: hidden; }
	.events .list { overflow-y: auto; min-height: 0; }
	@media (max-width: 900px) {
		.side { position: static; max-height: none; }
		.events .list { max-height: 420px; }
	}
</style>
