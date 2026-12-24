<script lang="ts">
	// One person's own history, by term, newest first: the programs they took part in or ran (AISF, member meetings, reading
	// groups), the projects they are or were on, and the events they were at. Roles are not listed. It has the look of the
	// history on a profile (HistoryTerms), and a line with more behind it opens in place: the weeks of AISF, the logged
	// work, or an event's picture, summary and photos (pastEvents.ts). Workshops, retreats and other events from before the
	// portal, and who ran them, come from MAIA People (ownPast.ts). Shown as the History tab of the Account page.
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import ActivityStream from '$lib/portal/components/ActivityStream.svelte';
	import HistoryTerms from '$lib/portal/components/HistoryTerms.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, live, me } from '$lib/portal/store';
	import { TERM, can, standing, type LogEntry, type PortalEvent, type Project } from '$lib/portal/model';
	import { SITE } from '$lib/portal/site';
	import { SESSION_HOURS, hours } from '$lib/portal/activity';
	import { WEEK_TOPICS } from '$lib/portal/aisf';
	import { eventHistory, readEventHistory } from '$lib/portal/eventHistory';
	import { facilitated, fellowWeeks, ownProjects, pastAisf, rank, shortTerm, termOf } from '$lib/portal/history';
	import { MEETINGS_PER_MONTH, isMeeting, lastMonths, monthRecord } from '$lib/portal/meetings';
	import { insider } from '$lib/portal/opening';
	import { ownPast, type OwnPast } from '$lib/portal/ownPast';
	import { datesOf, entryDetail, entryOf, partOf, type PastEntry } from '$lib/portal/pastEvents';
	import { onProject } from '$lib/portal/projects';
	import { WEEKDAYS, clock, dayKey, shortDay } from '$lib/portal/format';

	const STATUS = { present: 'Attended', makeup: 'Make-up', excused: 'Absent', absent: 'Absent', unmarked: 'Not marked', upcoming: 'Upcoming' };
	const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
	const monthName = (key: string) => MONTH.format(new Date(key + '-15T12:00:00Z'));
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

	/** Programs come first in a term, then projects, then events. */
	const PROGRAM = 0, PROJECT = 1, EVENT = 2;
	type Entry = {
		id: string; term: string; group: number; what: string; note?: string; day?: string;
		/** Said when it is opened, above the rest. */
		lines?: string[]; links?: { href: string; label: string }[]; past?: PastEntry; photos?: string;
		weeks?: ReturnType<typeof fellowWeeks>; cohorts?: ReturnType<typeof facilitated>; months?: ReturnType<typeof monthRecord>[];
		log?: (LogEntry & { project: Project })[]; events?: Pick<PortalEvent, 'id' | 'title' | 'start'>[];
	};

	$: reader = $me!;
	// A person's history is their own: nobody opens someone else's.
	const other = undefined as typeof reader | undefined;
	$: person = other ?? reader;
	$: self = person.id === reader.id;
	// Attendance goes to the person themselves and to organizers.
	$: marks = self || can(reader.role, 'register');
	$: calendar = ($page.data.calendar ?? []) as PortalEvent[];

	let past: OwnPast = { lines: [], days: [] };
	let reading = false, failed = false;
	onMount(() => {
		read();
		if (insider(reader)) readEventHistory();
	});
	async function read() {
		if (!$live) return;
		[reading, failed] = [true, false];
		const response = await fetch('/portal/api/history/').catch(() => null);
		const body = response?.ok ? ((await response.json().catch(() => null)) as (OwnPast & { whole: boolean }) | null) : null;
		if (body) past = body;
		[reading, failed] = [false, !body?.whole];
	}

	$: entries = build($db, person, marks, calendar, past, $eventHistory.photos);
	function build(d: typeof $db, p: typeof person, seesMarks: boolean, extra: PortalEvent[], before: OwnPast, photos: Record<string, string>): Entry[] {
		const list: Entry[] = [];
		const now = TERM.label;
		// Events on MAIA's shared calendars are not in the database; check-ins at them are.
		const all = [...new Map([...extra, ...d.events].map(event => [event.id, event])).values()];
		const names = (ids: string[]) => ids.map(id => d.people.find(item => item.id === id)?.name ?? '').filter(Boolean).join(' and ');
		const mine = p.id === reader.id;
		const photosOf = (entry?: PastEntry) => (entry ? photos[entry.id] : undefined);

		const cohort = d.cohorts.find(c => c.id === p.cohortId);
		if (cohort) {
			const weeks = fellowWeeks(d, p);
			const came = weeks.filter(row => row.status === 'present' || row.status === 'makeup').length;
			const held = weeks.filter(row => row.status !== 'upcoming').length;
			list.push({
				id: 'fellow', term: now, group: PROGRAM, what: 'AISF', note: `Fellow${seesMarks ? `, ${came} of ${held} sessions` : ''}`,
				lines: [`Cohort ${cohort.id}, ${WEEKDAYS[cohort.day]}s ${clock(cohort.time)}${cohort.room ? `, ${cohort.room}` : ''}, with ${names(cohort.facilitatorIds)}`],
				links: mine ? [{ href: '/portal/aisf/', label: 'AISF page' }] : [], weeks
			});
		}

		const ran = facilitated(d, p);
		if (ran.length) {
			const sessions = ran.reduce((sum, row) => sum + row.sessions, 0);
			list.push({
				id: 'facilitator', term: now, group: PROGRAM, what: 'AISF', note: `Facilitator, ${plural(sessions, 'session')}`,
				links: mine ? [{ href: '/portal/aisf/?view=attendance', label: 'AISF page' }] : [], cohorts: ran
			});
		}

		if (p.role !== 'fellow' && seesMarks) {
			const months = lastMonths(4).map(month => monthRecord(d, p.id, month, all));
			list.push({
				id: 'meetings', term: now, group: PROGRAM, what: 'Member Meetings', note: `${months[0].attended} of ${MEETINGS_PER_MONTH} this month`,
				links: mine && standing(p) === 'active' ? [{ href: '/portal/meetings/', label: 'Member Meetings page' }] : [], months
			});
		}

		const went = all.filter(event => event.source !== 'aisf' && (d.checkins[event.id] ?? []).includes(p.id)).sort((a, b) => b.start.localeCompare(a.start));
		const termIn = (event: PortalEvent) => termOf(dayKey(event.start)) || now;

		// Programs other than AISF and member meetings, such as a reading group, with the sessions they were checked in at.
		const programs = d.projects.filter(item => item.tool === 'activity' && item.status !== 'proposed');
		for (const program of programs) {
			const sessions = went.filter(event => event.projectId === program.id);
			const live = program.status === 'active' && onProject(program, p.id);
			for (const when of new Set([...(live ? [now] : []), ...sessions.map(termIn)])) {
				const events = sessions.filter(event => termIn(event) === when);
				list.push({
					id: `program:${program.id}:${when}`, term: when, group: PROGRAM, what: program.name,
					note: `${program.leadIds.includes(p.id) ? 'Facilitator' : 'Participant'}${events.length ? `, ${plural(events.length, 'session')}` : ''}`,
					links: insider(reader) ? [{ href: `/portal/projects/${program.id}/`, label: 'Program page' }] : [], events
				});
			}
		}

		for (const [index, item] of pastAisf(p).entries()) {
			const count = item.sessions ?? item.weeks?.length;
			const [, what, role] = item.what.match(/^(AISF) (fellow|facilitator)$/i) ?? [, item.what, ''];
			list.push({
				id: `past:${index}`, term: item.when ?? '', group: PROGRAM, what: what!, note: [role && role[0].toUpperCase() + role.slice(1), count && item.status === 'Attended' ? '' : item.status, count ? plural(count, 'session') : ''].filter(Boolean).join(', '),
				lines: [item.cohort ? `Cohort: ${item.cohort}` : '', item.weeks?.length ? `Weeks ${item.weeks.join(', ')}` : ''].filter(Boolean)
			});
		}

		// Fellows, members and affiliates cannot open a project, so theirs is a plain line.
		if (insider(reader)) for (const item of ownProjects(d, p)) {
			const project = d.projects.find(one => one.id === item.id)!;
			const worked = hours(item.log);
			list.push({
				id: `project:${item.id}`, term: item.term, group: PROJECT, what: item.name, note: `${item.place}${worked ? `, ${worked} h` : ''}`,
				links: [{ href: `/portal/projects/${item.id}/`, label: 'Project page' }], photos: photosOf(entryOf(item.name, { term: item.term })),
				log: item.log.map(entry => ({ ...entry, project }))
			});
		}
		else for (const item of p.wasOn ?? ownProjects(d, p)) list.push({ id: `project:${item.id}`, term: item.term, group: PROJECT, what: item.name, note: item.place });

		const eventLine = (id: string, term: string, what: string, role: string, came: string, days: string[], entry?: PastEntry): Entry => {
			const whole = entry && partOf(entry), run = whole && d.projects.find(project => insider(reader) && entryOf(project.name, { day: whole.from })?.id === whole.id);
			// An event's own dates are surer than the day on record, which may be the day a form was filled in. Some names say them already.
			const when = /\(\w{3} \d/.test(what) ? '' : entry ? datesOf(entry) : days.length === 1 ? shortDay(days[0]) : '';
			return {
				id, term, group: EVENT, what, note: [role, came || (days.length > 1 && !entry ? `${days.length} days` : when), entry?.place].filter(Boolean).join(', '), day: entry?.from ?? days[0] ?? '', past: entry,
				photos: photosOf(entry), links: run ? [{ href: `/portal/projects/${run.id}/`, label: whole!.title }] : [],
				...(days.length > 1 && !entry ? { events: days.map(day => ({ id: day, title: what, start: day })) } : {})
			};
		};
		// Member meetings and programs have entries of their own.
		const events = went.filter(event => !isMeeting(event) && !programs.some(program => program.id === event.projectId));
		const here = new Set([
			...went.map(event => [termIn(event), event.title]), ...list.map(item => [item.term, item.what]), [now, 'Member meetings']
		].map(both => both.join('|').toLowerCase()));
		const at = events.map(event => eventLine(event.id, termIn(event), event.title, '', '', [dayKey(event.start)], entryOf(event.title, { day: dayKey(event.start) })));
		// The same event can go by another name in MAIA People.
		const others = ownPast(before, here).map(line => eventLine(`own:${line.term}:${line.what}`, line.term, line.what, line.role, line.came, line.days, entryOf(line.what, line)))
			.filter(line => !line.past || !at.some(other => other.past?.id === line.past!.id));
		// Those with no day on record come last.
		return [...list, ...[...at, ...others].sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))];
	}

	const detail = (item: Entry) => (item.past ? entryDetail(item.past) : {});
	const opens = (item: Entry) => !!(item.lines?.length || item.links?.length || item.weeks?.length || item.cohorts?.length || item.months?.length || item.log?.length || item.events?.length || detail(item).about || detail(item).image);
	$: terms = [...new Set(entries.map(item => item.term))].sort((a, b) => rank(b) - rank(a)).map(term => ({
		when: shortTerm(term), lines: entries.filter(item => item.term === term).sort((a, b) => a.group - b.group).map(item => ({ id: item.id, what: item.what, when: term, note: item.note, group: item.group, photos: item.photos, opens: opens(item) }))
	}));
	const entry = (id = '') => entries.find(item => item.id === id)!;
</script>

{#if failed}<p class="p-small p-bad" role="alert">Some of your earlier events could not be read. <button type="button" class="p-link" on:click={read}>Try again</button></p>
{:else if reading}<p class="p-small p-muted" role="status">Loading earlier events</p>{/if}
{#if terms.length}
	<div class="p-card box">
		<HistoryTerms {terms} large let:line>
			{@const item = entry(line.id)}
			{@const { about, image } = detail(item)}
			<div class="open">
				{#if about || image}<div class="event">
					{#if image}<img src={image.src} alt={image.alt} loading="lazy" />{/if}
					{#if about}<p>{about}</p>{/if}
				</div>{/if}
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
				{:else if item.log?.length}
					<ActivityStream entries={item.log} named={false} step={15} />
				{:else if item.events?.length}
					<ul class="rows">{#each item.events as event (event.id)}<li><span>{event.title}</span>{#if event.start}<span class="p-muted">{shortDay(event.start)}</span>{/if}</li>{/each}</ul>
				{/if}
				{#if item.links?.length}<p class="links">{#each item.links as link (link.href)}<a class="p-link" href={link.href}>{link.label}</a>{/each}</p>{/if}
			</div>
		</HistoryTerms>
	</div>
{:else if !reading}<p class="p-muted">Nothing on record yet.</p>{/if}

<style>
	.box { padding: 4px 18px; }
	/* What a line opens to, set in from the lines around it. */
	.open { padding: 6px 0 8px 14px; font-size: 14px; overflow-x: auto; }
	.open p { margin: 0 0 6px; max-width: 68ch; }
	.event { display: flex; align-items: center; gap: 16px; margin-bottom: 8px; }
	.event img { flex: none; width: 200px; aspect-ratio: 3 / 2; object-fit: cover; border-radius: var(--p-radius); }
	.event p { margin: 0; }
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
	@media (max-width: 640px) {
		.box { padding: 2px 14px; }
		.open { padding-left: 0; }
		.event { flex-direction: column; align-items: flex-start; gap: 8px; }
		.event img { width: 100%; }
	}
</style>
