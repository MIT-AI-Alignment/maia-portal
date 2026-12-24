<script context="module" lang="ts">
	import type { facilitated, fellowWeeks } from '$lib/portal/history';
	import type { monthRecord } from '$lib/portal/meetings';
	import type { LogEntry, PortalEvent, Project } from '$lib/portal/model';

	/** What there is to say about one thing in someone's history once it is opened. */
	export type Detail = {
		about?: string; lines?: string[]; links?: { href: string; label: string }[];
		weeks?: ReturnType<typeof fellowWeeks>; cohorts?: ReturnType<typeof facilitated>; months?: ReturnType<typeof monthRecord>[];
		log?: (LogEntry & { project: Project })[]; events?: Pick<PortalEvent, 'id' | 'title' | 'start'>[];
	};
</script>

<script lang="ts">
	// What a tile or an event in HistoryView opens to: the weeks of AISF, the cohorts someone ran, their months of member
	// meetings, their logged work on a project, or what an event was.
	import ActivityStream from './ActivityStream.svelte';
	import Who from './Who.svelte';
	import { SESSION_HOURS } from '$lib/portal/activity';
	import { WEEK_TOPICS } from '$lib/portal/aisf';
	import { shortDay } from '$lib/portal/format';
	import { hoursShown } from '$lib/portal/history';
	import { MEETINGS_PER_MONTH } from '$lib/portal/meetings';
	import { SITE } from '$lib/portal/site';

	export let item: Detail & { term: string };
	/** The person's own cohort. */
	export let cohort: string | undefined;
	/** Whether the reader is shown attendance. */
	export let marks: boolean;

	const STATUS = { present: 'Attended', makeup: 'Make-up', excused: 'Absent', absent: 'Absent', unmarked: 'Not marked', upcoming: 'Upcoming' };
	const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
	const monthName = (key: string) => MONTH.format(new Date(key + '-15T12:00:00Z'));
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
</script>

<div class="open">
	{#if item.about}<p>{item.about}</p>{/if}
	{#each item.lines ?? [] as text}<p>{text}</p>{/each}
	{#if item.weeks}
		<table class="p-table text">
			<thead><tr><th>Week</th><th>Curriculum</th><th>Session</th><th>Cohort</th><th>Run by</th>{#if marks}<th>Attendance</th>{/if}</tr></thead>
			<tbody>
				{#each item.weeks as row (row.week)}
					<tr class:later={row.status === 'upcoming'}>
						<td class="p-num">{row.week}</td>
						<td>{#if WEEK_TOPICS[row.week]}<a class="p-link" href="{SITE}/aisf/week{row.week}/" title="Open this week’s readings">{WEEK_TOPICS[row.week]}</a>{/if}</td>
						<td>{row.at ? shortDay(row.at) : ''}</td>
						<td>{row.cohortId}{#if row.cohortId !== cohort}<span class="p-muted">, make-up</span>{/if}</td>
						<td>{#each row.ranBy as id, n (id)}{n ? ', ' : ''}<Who {id} />{/each}</td>
						{#if marks}<td class:p-ok={row.status === 'present' || row.status === 'makeup'} class:p-muted={row.status !== 'present' && row.status !== 'makeup'}>{STATUS[row.status]}</td>{/if}
					</tr>
				{/each}
			</tbody>
		</table>
	{:else if item.cohorts}
		<ul class="rows">
			{#each item.cohorts as row (row.cohortId)}
				<li><span>{row.cohortId}<span class="p-muted">{row.own ? '' : ', covering'}</span></span><span class="p-muted">{plural(row.sessions, 'session')}{hoursShown(item.term) ? `, ${row.sessions * SESSION_HOURS} h` : ''}</span></li>
			{/each}
		</ul>
	{:else if item.months}
		<ul class="rows">
			{#each item.months as month (month.month)}
				<li>
					<span>{monthName(month.month)}</span>
					<span class="pips" title="{month.attended} attended of {month.held} held">
						{#each Array(Math.max(MEETINGS_PER_MONTH, month.held)) as _, n}<span class="pip" class:on={n < month.attended} class:need={n < MEETINGS_PER_MONTH}></span>{/each}
						<span class="p-muted">{month.attended} of {month.held} held</span>
					</span>
				</li>
			{/each}
		</ul>
	{:else if item.log?.length}
		<ActivityStream entries={item.log} named={false} step={15} timed={hoursShown(item.term)} />
	{:else if item.events?.length}
		<ul class="rows">{#each item.events as event (event.id)}<li><span>{event.title}</span>{#if event.start}<span class="p-muted">{shortDay(event.start)}</span>{/if}</li>{/each}</ul>
	{/if}
	{#if item.links?.length}<p class="links">{#each item.links as link (link.href)}<a class="p-link" href={link.href}>{link.label}</a>{/each}</p>{/if}
</div>

<style>
	.open { font-size: 14px; overflow-x: auto; }
	.open p { margin: 0 0 6px; max-width: 75ch; }
	.links { display: flex; flex-wrap: wrap; gap: 4px 18px; }
	.open .links:last-child { margin-bottom: 0; }
	.rows { list-style: none; margin: 0 0 6px; padding: 0; max-width: 460px; }
	.rows li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 3px 0; }
	.pips { display: inline-flex; align-items: center; gap: 5px; }
	.pips .p-muted { margin-left: 6px; font-size: 13px; }
	.pip { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--maia-border); }
	.pip.need { border-color: color-mix(in srgb, var(--maia-accent) 50%, var(--maia-border)); }
	.pip.on { background: var(--maia-accent); border-color: var(--maia-accent); }
	.later { opacity: 0.55; }
</style>
