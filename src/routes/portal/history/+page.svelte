<script lang="ts">
	// One person's history as a timeline, newest term first: this term's fellowship,
	// facilitating, member meetings and projects, then what the records hold from before.
	// Each entry is a few lines; clicking one with more behind it opens it to show all of it.
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { page } from '$app/stores';
	import Who from '$lib/portal/components/Who.svelte';
	import Spark from '$lib/portal/components/Spark.svelte';
	import ActivityStream from '$lib/portal/components/ActivityStream.svelte';
	import { db, me, peopleById } from '$lib/portal/store';
	import { ROLES, TERM, can, standing, type LogEntry, type PortalEvent, type Project } from '$lib/portal/model';
	import { SESSION_HOURS, activity, hours, lastWeeks, weekly } from '$lib/portal/activity';
	import { WEEK_TOPICS } from '$lib/portal/aisf';
	import { facilitated, fellowWeeks, pastAisf, rank, shortTerm, termOf } from '$lib/portal/history';
	import { MEETINGS_PER_MONTH, lastMonths, monthRecord } from '$lib/portal/meetings';
	import { onProject } from '$lib/portal/projects';
	import { WEEKDAYS, ago, clock, dayKey, shortDay } from '$lib/portal/format';

	const STATUS = { present: 'Attended', makeup: 'Make-up', excused: 'Excused', absent: 'Absent', unmarked: 'Not marked', upcoming: 'Upcoming' };
	const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
	const monthName = (key: string) => MONTH.format(new Date(key + '-15T12:00:00Z'));
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
	const weeksBack = lastWeeks(8, dayKey(new Date()));

	type Entry = {
		id: string; term: string; icon: string; title: string; meta?: string; lines: string[];
		href?: string; go?: string; bars?: number[];
		weeks?: ReturnType<typeof fellowWeeks>; cohorts?: ReturnType<typeof facilitated>; months?: ReturnType<typeof monthRecord>[];
		log?: (LogEntry & { project: Project })[]; events?: PortalEvent[];
	};

	$: reader = $me!;
	// A person's history is their own: nobody opens someone else's.
	const other = undefined as typeof reader | undefined;
	$: person = other ?? reader;
	$: self = person.id === reader.id;
	// Attendance goes to the person themselves and to organizers; logbooks to everyone with Projects.
	$: marks = self || can(reader.role, 'register');
	$: jobs = can(reader.role, 'jobs');
	$: calendar = ($page.data.calendar ?? []) as PortalEvent[];

	$: entries = build($db, person, marks, jobs, calendar);
	function build(d: typeof $db, p: typeof person, seesMarks: boolean, seesLogs: boolean, extra: PortalEvent[]): Entry[] {
		const list: Entry[] = [];
		const now = TERM.label;
		const names = (ids: string[]) => ids.map(id => d.people.find(item => item.id === id)?.name ?? '').filter(Boolean).join(' and ');

		const cohort = d.cohorts.find(c => c.id === p.cohortId);
		if (cohort) {
			const weeks = fellowWeeks(d, p);
			const came = weeks.filter(row => row.status === 'present' || row.status === 'makeup').length;
			const held = weeks.filter(row => row.status !== 'upcoming').length;
			const next = weeks.find(row => row.status === 'upcoming');
			list.push({
				id: 'fellow', term: now, icon: 'fa-solid fa-graduation-cap', title: 'AISF fellow', meta: seesMarks ? `${came} of ${held} sessions` : '',
				lines: [
					`Cohort ${cohort.id}, ${WEEKDAYS[cohort.day]}s ${clock(cohort.time)}${cohort.room ? `, ${cohort.room}` : ''}`,
					`With ${names(cohort.facilitatorIds)}`,
					next ? `Next: week ${next.week}${WEEK_TOPICS[next.week] ? `, ${WEEK_TOPICS[next.week]}` : ''}, ${shortDay(next.at)}` : `All ${weeks.length} weeks held`
				],
				href: p.id === reader.id ? '/portal/aisf/' : undefined, go: 'Go to AISF page', weeks
			});
		}

		const ran = facilitated(d, p);
		if (ran.length) {
			const sessions = ran.reduce((sum, row) => sum + row.sessions, 0);
			const own = ran.filter(row => row.own).map(row => row.cohortId), cover = ran.filter(row => !row.own).map(row => row.cohortId);
			list.push({
				id: 'facilitator', term: now, icon: 'fa-solid fa-comment-dots', title: 'AISF facilitator', meta: `${sessions * SESSION_HOURS} h`,
				lines: [`${own.length ? `Cohort${own.length > 1 ? 's' : ''} ${own.join(' and ')}` : 'Covering'}${own.length && cover.length ? `, covering ${cover.join(' and ')}` : !own.length ? ` ${cover.join(' and ')}` : ''}`, `${plural(sessions, 'session')} run so far`],
				href: p.id === reader.id ? '/portal/aisf/?view=sessions' : undefined, go: 'Go to AISF page', cohorts: ran
			});
		}

		if (p.role !== 'fellow' && seesMarks) {
			const months = lastMonths(4).map(month => monthRecord(d, p.id, month, [...d.events, ...extra]));
			const [current] = months;
			const last = months.flatMap(month => month.events).filter(event => (d.checkins[event.id] ?? []).includes(p.id)).sort((a, b) => b.start.localeCompare(a.start))[0];
			list.push({
				id: 'meetings', term: now, icon: 'fa-solid fa-people-group', title: 'Member meetings', meta: `${current.attended} of ${MEETINGS_PER_MONTH} this month`,
				lines: [`${plural(current.held, 'meeting')} held in ${monthName(current.month)} so far`, last ? `Last one attended ${shortDay(last.start)}` : 'None attended on record'],
				href: p.id === reader.id && standing(p) === 'active' ? '/portal/meetings/' : undefined, go: 'Go to Member meetings page', months
			});
		}

		if (seesLogs) {
			// Busiest first.
			const total = (project: Project) => hours(activity(d, project).filter(entry => entry.authorId === p.id));
			for (const project of d.projects.filter(item => item.status === 'active' || item.status === 'closed').sort((a, b) => total(b) - total(a) || a.name.localeCompare(b.name))) {
				const log = activity(d, project).filter(entry => entry.authorId === p.id).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
				const place = project.leadIds.includes(p.id) ? 'Lead' : onProject(project, p.id) ? 'Contributor' : log.length ? 'Earlier contributor' : '';
				if (!place) continue;
				const worked = log.filter(entry => !entry.status);
				const live = project.status === 'active' && onProject(project, p.id);
				list.push({
					id: `project:${project.id}`, term: live ? now : termOf(worked[0]?.date ?? project.createdAt) || now, icon: project.icon, title: project.name, meta: `${hours(log)} h`,
					lines: [
						`${place}${project.inactiveIds.includes(p.id) ? ', inactive' : ''}${project.status === 'closed' ? ', archived' : ''}`,
						worked[0] ? `${shortDay(worked[0].date)}: ${worked[0].text}` : 'Nothing logged yet',
						worked.length > 1 ? `${plural(worked.length, 'entry').replace('entrys', 'entries')}, the first ${shortDay(worked.at(-1)?.date ?? '')}` : ''
					].filter(Boolean),
					href: `/portal/projects/${project.id}/`, go: 'Go to project page', bars: live ? weekly(log, weeksBack) : undefined,
					log: log.map(entry => ({ ...entry, project }))
				});
			}
		}

		if (p.role !== 'fellow' || p.titles?.length) {
			const since = termOf(p.roleSince ?? p.joined ?? '');
			list.push({
				id: 'role', term: now, icon: 'fa-solid fa-id-badge', title: p.titles?.join(', ') || ROLES[p.role].label,
				lines: [`${ROLES[p.role].label}${since ? ` since ${shortTerm(since)}` : ''}${standing(p) === 'inactive' ? ', inactive' : standing(p) === 'alum' ? ', alum' : ''}`]
			});
		}

		for (const [index, item] of pastAisf(p).entries()) {
			const count = item.sessions ?? item.weeks?.length;
			list.push({
				id: `past:${index}`, term: item.when ?? '', icon: item.what === 'AISF facilitator' ? 'fa-solid fa-comment-dots' : 'fa-solid fa-graduation-cap', title: item.what, meta: item.status ?? '',
				lines: [item.cohort ? `Cohort: ${item.cohort}` : '', count ? `${plural(count, 'session')} attended${item.weeks?.length ? `, weeks ${item.weeks.join(', ')}` : ''}` : ''].filter(Boolean)
			});
		}
		for (const [index, item] of (p.history ?? []).filter(line => !/AISF|fellowship/i.test(line.what) && line.when).entries()) {
			list.push({ id: `was:${index}`, term: item.when ?? '', icon: 'fa-solid fa-id-badge', title: item.what, lines: [] });
		}

		const went = Object.entries(d.checkins).filter(([, people]) => people.includes(p.id)).flatMap(([id]) => d.events.filter(event => event.id === id));
		const byTerm = new Map<string, PortalEvent[]>();
		for (const event of went) byTerm.set(termOf(dayKey(event.start)) || now, [...(byTerm.get(termOf(dayKey(event.start)) || now) ?? []), event]);
		for (const [when, events] of byTerm) {
			const sorted = events.sort((a, b) => b.start.localeCompare(a.start));
			list.push({ id: `events:${when}`, term: when, icon: 'fa-solid fa-calendar-check', title: 'Events attended', meta: `${sorted.length}`, lines: sorted.slice(0, 2).map(event => `${shortDay(event.start)}: ${event.title}`), events: sorted });
		}
		return list;
	}

	$: terms = [...new Set(entries.map(item => item.term))].sort((a, b) => rank(b) - rank(a));
	// A card opens if there is more to show or somewhere to go from it.
	const more = (item: Entry) => !!(item.href || item.weeks?.length || item.cohorts?.length || item.months?.length || (item.log?.length ?? 0) > 1 || (item.events?.length ?? 0) > 2);

	let open: string[] = [];
	const toggle = (id: string) => (open = open.includes(id) ? open.filter(item => item !== id) : [...open, id]);
	const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<svelte:head><title>{other ? other.name : 'History'} | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>{other ? other.name : 'History'}</h1>
			{#if other}<p class="p-muted">{other.titles?.join(', ') || ROLES[other.role].label}</p>{/if}
		</div>
	</div>

	{#key person.id}
		<ol class="line">
			{#each terms as term, t (term)}
				<li class="term" class:now={term === TERM.label} style:--t={t}>
					<h2><span class="dot" aria-hidden="true"></span>{shortTerm(term)}{#if term === TERM.label}<span class="p-muted">, now</span>{/if}</h2>
					<ul>
						{#each entries.filter(item => item.term === term) as item, i (item.id)}
							{@const shown = open.includes(item.id)}
							<li class="p-card entry" class:open={shown} style:--i={Math.min(i + t * 2, 12)}>
								<div class="headrow" class:linked={!!item.href}>
								{#if more(item)}
									<button type="button" class="top" aria-expanded={shown} title={shown ? 'Close the full history' : 'Show the full history'} on:click={() => toggle(item.id)}>
										<i class={item.icon} aria-hidden="true"></i>
										<span class="body">
											<span class="head"><span class="name">{item.title}</span>{#if item.meta}<span class="p-num meta">{item.meta}</span>{/if}</span>
											{#each item.lines as line}<span class="line-of">{line}</span>{/each}
										</span>
										{#if item.bars}<Spark values={item.bars} label="Hours on {item.title}" />{/if}
									</button>
								{:else}
									<div class="top">
										<i class={item.icon} aria-hidden="true"></i>
										<span class="body">
											<span class="head"><span class="name">{item.title}</span>{#if item.meta}<span class="p-num meta">{item.meta}</span>{/if}</span>
											{#each item.lines as line}<span class="line-of">{line}</span>{/each}
										</span>
									</div>
								{/if}
								{#if item.href}<a class="p-link to" href={item.href} title="Leaves this page and opens that one">{item.go}</a>{/if}
								</div>
								{#if shown}
									<div class="detail" transition:slide={{ duration: calm ? 0 : 240, easing: cubicOut }}>
										{#if item.weeks}
											<table class="p-table text">
												<thead><tr><th>Week</th><th>Curriculum</th><th>Session</th><th>Cohort</th><th>Run by</th>{#if marks}<th>Attendance</th>{/if}</tr></thead>
												<tbody>
													{#each item.weeks as row (row.week)}
														<tr class:later={row.status === 'upcoming'}>
															<td class="p-num">{row.week}</td>
															<td>{#if WEEK_TOPICS[row.week]}<a class="p-link" href="/aisf/week{row.week}/" title="Open this week’s readings">{WEEK_TOPICS[row.week]}</a>{/if}</td>
															<td>{row.at ? shortDay(row.at) : ''}</td>
															<td>{row.cohortId}{#if row.cohortId !== person.cohortId}<span class="p-muted">, make-up</span>{/if}</td>
															<td>{#each row.ranBy as id, n (id)}{n ? ', ' : ''}<Who {id} />{/each}</td>
															{#if marks}<td class:p-ok={row.status === 'present' || row.status === 'makeup'} class:p-muted={row.status !== 'present' && row.status !== 'makeup'}>{STATUS[row.status]}</td>{/if}
														</tr>
													{/each}
												</tbody>
											</table>
										{:else if item.cohorts}
											<ul class="rows">
												{#each item.cohorts as row (row.cohortId)}
													<li><span>{row.cohortId}<span class="p-muted">{row.own ? '' : ', covering'}</span></span><span class="p-muted">{plural(row.sessions, 'session')}, {row.sessions * SESSION_HOURS} h</span></li>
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
										{:else if item.log}
											<ActivityStream entries={item.log} named={false} step={15} />
										{:else if item.events}
											<ul class="rows">{#each item.events as event (event.id)}<li><span>{event.title}</span><span class="p-muted">{shortDay(event.start)}</span></li>{/each}</ul>
										{/if}
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				</li>
			{:else}
				<li class="p-muted">Nothing on record yet.</li>
			{/each}
		</ol>
	{/key}
</div>

<style>
	.line { list-style: none; margin: 0; padding: 0 0 0 22px; position: relative; }
	/* The line the terms hang from: bright at now, fading into the past. */
	.line::before { content: ''; position: absolute; left: 5px; top: 10px; bottom: 6px; width: 2px; border-radius: 2px; background: linear-gradient(to bottom, var(--maia-accent), color-mix(in srgb, var(--maia-accent) 12%, transparent)); transform-origin: top; animation: draw 700ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }
	.term { position: relative; padding-bottom: 22px; }
	.term > h2 { margin: 0 0 10px; font-size: 15px; font-weight: 600; letter-spacing: 0.01em; }
	.dot { position: absolute; left: -22px; top: 4px; width: 12px; height: 12px; border-radius: 50%; background: var(--maia-card); border: 2px solid color-mix(in srgb, var(--maia-accent) 55%, var(--maia-border)); }
	.now .dot { background: var(--maia-accent); border-color: var(--maia-accent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--maia-accent) 18%, transparent); animation: glow 2.6s ease-in-out infinite; }
	.term > ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
	.entry { padding: 0; animation: rise 360ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards; animation-delay: calc(var(--i) * 45ms); transition: border-color 160ms ease, box-shadow 200ms ease; }
	.entry:hover, .entry.open { border-color: color-mix(in srgb, var(--maia-accent) 38%, var(--maia-border)); box-shadow: 0 4px 18px -10px color-mix(in srgb, var(--maia-accent) 60%, transparent); }
	.top { display: flex; align-items: flex-start; gap: 12px; width: 100%; padding: 12px 14px; text-align: left; border-radius: inherit; }
	button.top { cursor: pointer; }
	button.top:hover { background: var(--p-hover); }
	.top > i:first-child { flex: none; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; font-size: 13px; color: var(--maia-accent); background: color-mix(in srgb, var(--maia-accent) 11%, transparent); }
	.body { flex: 1; min-width: 0; display: block; }
	.head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
	.name { font-size: 15.5px; font-weight: 600; }
	.meta { flex: none; font-size: 13.5px; color: var(--maia-ink); }
	.line-of { display: block; margin: 2px 0 0; font-size: 14px; line-height: 1.45; color: color-mix(in srgb, var(--maia-ink) 68%, transparent); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.open .line-of { white-space: normal; }
	/* The link to the entry's own page sits at the bottom right of the card's top block, open or closed. */
	.headrow { position: relative; }
	.to { position: absolute; right: 14px; bottom: 10px; font-size: 13.5px; }
	.linked .line-of:last-child { padding-right: 190px; }
	.detail { margin: 0; border-top: 1px solid var(--maia-border); overflow-x: auto; }
	.rows { list-style: none; margin: 0; padding: 8px 16px 10px; font-size: 14.5px; }
	.rows li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 5px 0; }
	.pips { display: inline-flex; align-items: center; gap: 5px; }
	.pips .p-muted { margin-left: 6px; font-size: 13px; }
	.pip { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--maia-border); }
	.pip.need { border-color: color-mix(in srgb, var(--maia-accent) 50%, var(--maia-border)); }
	.pip.on { background: var(--maia-accent); border-color: var(--maia-accent); }
	.later { opacity: 0.55; }
	@keyframes rise { from { opacity: 0; translate: 0 6px; } }
	@keyframes draw { from { scale: 1 0; } }
	@keyframes glow { 50% { box-shadow: 0 0 0 7px color-mix(in srgb, var(--maia-accent) 6%, transparent); } }
	@media (prefers-reduced-motion: reduce) { .entry, .line::before, .now .dot { animation: none; } }
	@media (max-width: 640px) {
		.to { position: static; display: inline-block; margin: -4px 14px 12px 56px; }
		.linked .line-of:last-child { padding-right: 0; }
		/* The count drops under the name rather than squeezing it onto two lines. */
		.head { flex-direction: column; gap: 0; }
		.top :global(.spark) { display: none; }
	}
</style>
