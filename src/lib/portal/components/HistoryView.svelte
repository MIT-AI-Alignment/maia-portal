<script lang="ts">
	// One person's own history, by term, newest first. Events with pictures are shown by
	// them; programs (AISF, reading groups), projects and events without a picture are tiles. Member
	// meetings are left out (David, 24 Dec 2026). The role held in a term is beside its name. A purple name opens in place (HistoryDetail). Photos come from the event's folder in Drive and go only to those
	// it is shared with (api/event-photo); anyone else sees the picture the website has. Workshops, retreats and other events
	// from before the portal, and who ran them, come from MAIA People (ownPast.ts). The History tab of the Account page.
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import HistoryDetail, { type Detail } from '$lib/portal/components/HistoryDetail.svelte';
	import { db, me } from '$lib/portal/store';
	import { TERM, can, standing, type PortalEvent } from '$lib/portal/model';
	import { hours } from '$lib/portal/activity';
	import { eventHistory, photoUrl, readEventHistory } from '$lib/portal/eventHistory';
	import { AISF_PROJECT, facilitated, fellowWeeks, hoursShown, ownProjects, pastAisf, rank, roleTermsShown, rolesByTerm, shortTerm, termOf, withParts } from '$lib/portal/history';
	import { MEMBER_MEETINGS, isMeeting } from '$lib/portal/meetings';
	import { insider } from '$lib/portal/opening';
	import { ownHistory, readOwnHistory } from '$lib/portal/ownHistory';
	import { longTerm, ownPast, type OwnPast } from '$lib/portal/ownPast';
	import { datesOf, entryDetail, entryOf, partOf, type PastEntry } from '$lib/portal/pastEvents';
	import { onProject } from '$lib/portal/projects';
	import { WEEKDAYS, clock, dayKey, shortDay } from '$lib/portal/format';

	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

	/** Programs come first in a term, then projects, then events. */
	const PROGRAM = 0, PROJECT = 1, EVENT = 2;
	type Entry = Detail & {
		id: string; term: string; group: number; what: string; note?: string; day?: string;
		/** When an event was. */
		when?: string;
		/** A dot for each session or meeting, filled for those they were at. */
		pips?: boolean[]; icon?: string;
		/** Where its photos are, and those shown here. */
		photos?: string; past?: PastEntry; pictures?: Picture[];
	};
	type Picture = { src: string; set?: string; alt: string };

	$: reader = $me!;
	// A person's history is their own: nobody opens someone else's.
	const other = undefined as typeof reader | undefined;
	$: person = other ?? reader;
	$: self = person.id === reader.id;
	// Attendance goes to the person themselves and to organizers.
	$: marks = self || can(reader.role, 'register');
	$: calendar = ($page.data.calendar ?? []) as PortalEvent[];

	// Asked for by the Account page, so that it is here sooner.
	$: ({ past, reading, failed } = $ownHistory);
	onMount(() => { if (insider(reader)) readEventHistory(); });

	$: entries = build($db, person, marks, calendar, past, $eventHistory.photos, broken);
	function build(d: typeof $db, p: typeof person, seesMarks: boolean, extra: PortalEvent[], before: OwnPast, photos: Record<string, string>, lost: string[]): Entry[] {
		const list: Entry[] = [];
		const now = TERM.label;
		// Events on MAIA's shared calendars are not in the database; check-ins at them are.
		const all = [...new Map([...extra, ...d.events].map(event => [event.id, event])).values()];
		const names = (ids: string[]) => ids.map(id => d.people.find(item => item.id === id)?.name ?? '').filter(Boolean).join(' and ');
		const mine = p.id === reader.id;
		const photosOf = (entry?: PastEntry) => (entry ? photos[entry.id] : undefined);
		const dots = (on: number, of = on) => (on ? Array.from({ length: Math.max(on, of) }, (_, n) => n < on) : undefined);
		const picturesOf = (entry?: PastEntry): Picture[] => {
			if (!entry) return [];
			// Named in pastEvents.ts, so they are asked for at once; one that is not there is left out when it fails.
			const own = (insider(reader) ? entry.shots ?? [] : []).map((name, n) => ({
				src: photoUrl(entry.id, name, 800), set: ([400, 800, 1600] as const).map(width => `${photoUrl(entry.id, name, width)} ${width}w`).join(', '), alt: `${entry.title}, photo ${n + 1}`
			}));
			const { image } = entryDetail(entry);
			const kept = own.filter(picture => !lost.includes(picture.src));
			return kept.length || !image ? kept : [image];
		};

		const cohort = d.cohorts.find(c => c.id === p.cohortId);
		if (cohort) {
			const weeks = fellowWeeks(d, p);
			const came = weeks.filter(row => row.status === 'present' || row.status === 'makeup').length;
			const held = weeks.filter(row => row.status !== 'upcoming').length;
			list.push({
				id: 'fellow', term: now, group: PROGRAM, what: 'AISF', note: `Fellow${seesMarks ? `, ${came} of ${held} sessions` : ''}`,
				lines: [`Cohort ${cohort.id}, ${WEEKDAYS[cohort.day]}s ${clock(cohort.time)}${cohort.room ? `, ${cohort.room}` : ''}, with ${names(cohort.facilitatorIds)}`],
				links: mine ? [{ href: '/portal/aisf/', label: 'AISF page' }] : [], weeks,
				icon: 'fa-solid fa-graduation-cap', pips: seesMarks ? weeks.map(row => row.status === 'present' || row.status === 'makeup') : undefined
			});
		}

		const ran = facilitated(d, p);
		if (ran.length) {
			const sessions = ran.reduce((sum, row) => sum + row.sessions, 0);
			list.push({
				id: 'facilitator', term: now, group: PROGRAM, what: 'AISF', note: `Facilitator, ${plural(sessions, 'session')}`,
				links: mine ? [{ href: '/portal/aisf/?view=attendance', label: 'AISF page' }] : [], cohorts: ran,
				icon: 'fa-solid fa-chalkboard-user', pips: dots(sessions)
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
					links: insider(reader) ? [{ href: `/portal/projects/${program.id}/`, label: 'Program page' }] : [], events, icon: program.icon, pips: dots(events.length)
				});
			}
		}

		for (const [index, item] of pastAisf(p).entries()) {
			const count = item.sessions ?? item.weeks?.length;
			const [, what, role] = item.what.match(/^(AISF) (fellow|facilitator)$/i) ?? [, item.what, ''];
			list.push({
				id: `past:${index}`, term: item.when ?? '', group: PROGRAM, what: what!, note: [role && role[0].toUpperCase() + role.slice(1), count && item.status === 'Attended' ? '' : item.status, count ? plural(count, 'session') : ''].filter(Boolean).join(', '),
				icon: 'fa-solid fa-graduation-cap', pips: item.weeks?.length ? Array.from({ length: Math.max(8, ...item.weeks) }, (_, n) => item.weeks!.includes(n + 1)) : dots(count ?? 0, 8),
				lines: [item.cohort ? `Cohort: ${item.cohort}` : '', item.weeks?.length ? `Weeks ${item.weeks.join(', ')}` : ''].filter(Boolean)
			});
		}

		// AISF is a program and the project that runs it: one tile, with the program.
		const addProject = (item: Entry, place: string, worked = '') => {
			const program = item.id.startsWith(`project:${AISF_PROJECT}:`) && list.find(one => one.group === PROGRAM && one.what === 'AISF' && one.term === item.term);
			if (!program) return void list.push(item.id.startsWith(`project:${AISF_PROJECT}:`) ? { ...item, group: PROGRAM } : item);
			Object.assign(program, { note: [withParts(program.note ?? '', [place]), worked].filter(Boolean).join(', '), links: [...(program.links ?? []), ...(item.links ?? [])], log: item.log });
		};
		// Fellows, members and affiliates cannot open a project, so theirs is a plain line.
		if (insider(reader)) for (const item of ownProjects(d, p)) {
			const project = d.projects.find(one => one.id === item.id)!;
			const worked = hoursShown(item.term) ? hours(item.log) : 0;
			addProject({
				id: `project:${item.id}:${item.term}`, term: item.term, group: PROJECT, what: item.name, note: `${item.place}${worked ? `, ${worked} h` : ''}`,
				links: [{ href: `/portal/projects/${item.id}/`, label: 'Project page' }], photos: photosOf(entryOf(item.name, { term: item.term })), icon: item.icon,
				log: item.log.map(entry => ({ ...entry, project }))
			}, item.place, worked ? `${worked} h` : '');
		}
		else for (const item of p.wasOn ?? ownProjects(d, p)) addProject({ id: `project:${item.id}:${item.term}`, term: item.term, group: PROJECT, what: item.name, note: item.place, icon: item.icon }, item.place);

		const eventLine = (id: string, term: string, what: string, role: string, came: string, days: string[], entry?: PastEntry): Entry => {
			const whole = entry && partOf(entry), run = whole && d.projects.find(project => insider(reader) && entryOf(project.name, { day: whole.from })?.id === whole.id);
			// An event's own dates are surer than the day on record, which may be the day a form was filled in. Some names say them: "Workshop 2 (Nov 13-15)".
			const [, name = what, said] = what.match(/^(.*?) \((\w{3} \d[^)]*)\)$/) ?? [];
			const own = entry && !entry.several, when = own ? datesOf(entry) : said ? said.replace(/\s*-\s*/, ' – ') : days.length === 1 ? shortDay(days[0]) : '';
			return {
				id, term, group: EVENT, what: name, when: days.length > 1 && !own ? `${days.length} days` : when, note: [role, came, entry?.place].filter(Boolean).join(', '), day: (own ? undefined : days[0]) ?? entry?.from ?? '', past: entry,
				icon: 'fa-regular fa-calendar', pictures: picturesOf(entry), about: entry && entryDetail(entry).about,
				photos: photosOf(entry), links: run ? [{ href: `/portal/projects/${run.id}/`, label: whole!.title }] : [],
				...(days.length > 1 && !own ? { events: days.map(day => ({ id: day, title: what, start: day })) } : {})
			};
		};
		// Programs have entries of their own.
		const events = went.filter(event => !isMeeting(event) && !programs.some(program => program.id === event.projectId));
		const here = new Set([
			...went.map(event => [termIn(event), event.title]), ...list.map(item => [item.term, item.what])
		].map(both => both.join('|').toLowerCase()));
		const at = events.map(event => eventLine(event.id, termIn(event), event.title, '', '', [dayKey(event.start)], entryOf(event.title, { day: dayKey(event.start) })));
		// The same event can go by another name in MAIA People.
		const others = ownPast(before, here).map(line => eventLine(`own:${line.term}:${line.what}`, line.term, line.what, line.role, line.came, line.days, entryOf(line.what, line)))
			.filter(line => !line.past || !at.some(other => other.past?.id === line.past!.id));
		// Those with no day on record come last.
		const lines = [...at, ...others].sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''));
		// Two of a term's workshops share their photos, which are shown once.
		for (const [n, line] of lines.entries()) if (line.past?.several && lines.findIndex(other => other.past?.id === line.past!.id) < n) line.pictures = [];
		return [...list, ...lines].filter(item => !MEMBER_MEETINGS.test(item.what));
	}

	const opens = (item: Entry) => !!(item.about || item.lines?.length || item.links?.length || item.weeks?.length || item.cohorts?.length || item.log?.length || item.events?.length);

	/** The most pictures an event has beside others, and on a row of its own. */
	const FEW = 3, MANY = 5;
	type Shown = { item: Entry; span: number; pictures: Picture[] };
	/** Events with pictures, on a grid of six: the one with the most first, across the page, then two to a row, with another
	 * across the page at the end where one would be left alone. Where each has one picture they go three to a row. */
	function arrange(items: Entry[]): Shown[] {
		const count = (item: Entry) => item.pictures?.length ?? 0;
		const most = (list: Entry[]) => list.reduce((a, b) => (count(b) > count(a) ? b : a));
		const show = (item: Entry, span: number): Shown => ({ item, span, pictures: item.pictures!.slice(0, span === 6 ? MANY : span === 3 ? FEW : 1) });
		if (!items.some(item => count(item) > 1)) {
			// Two rows of two instead of three and one.
			const left = items.length % 3, pairs = left === 1 ? 4 : left;
			return items.map((item, n) => show(item, items.length - n <= pairs ? 3 : 2));
		}
		const lead = most(items);
		const rest = items.filter(item => item !== lead);
		const last = rest.length % 2 ? most(rest) : undefined;
		return [show(lead, 6), ...rest.filter(item => item !== last).map(item => show(item, 3)), ...(last ? [show(last, 6)] : [])];
	}
	$: roles = rolesByTerm($db, person);
	$: terms = [...new Set([...entries.map(item => item.term), ...roleTermsShown(roles).map(longTerm)])].sort((a, b) => rank(b) - rank(a)).map(term => {
		const all = entries.filter(item => item.term === term).sort((a, b) => a.group - b.group);
		const plain = all.filter(item => !item.pictures?.length);
		return { term, first: plain.filter(item => item.group !== EVENT), events: arrange(all.filter(item => item.pictures?.length)), last: plain.filter(item => item.group === EVENT) };
	});

	/** Photos that could not be read are left out. */
	let broken: string[] = [];
	let open: string[] = [];
	const toggle = (id: string) => (open = open.includes(id) ? open.filter(item => item !== id) : [...open, id]);
	const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const slow = { duration: calm ? 0 : 220, easing: cubicOut };
	/** How wide a picture is drawn, for the browser to choose its size by: the first is twice the others. */
	const sizes = (span: number, n: number, of: number) => {
		const share = of < 2 ? 1 : of === 2 ? 1 / 2 : (n ? 1 : 2) / (of === 3 ? 3 : 4);
		return `(max-width: 700px) ${n ? '50vw' : '100vw'}, ${Math.round((760 * span * share) / 6)}px`;
	};
	/** Tiles in rows of up to four, as even as they go, so that each row fills the page: five as three and two. */
	function rows(items: Entry[]): Entry[][] {
		const count = Math.ceil(items.length / 4), out: Entry[][] = [];
		for (let from = 0, left = count; left; left--) {
			const take = Math.ceil((items.length - from) / left);
			out.push(items.slice(from, from + take));
			from += take;
		}
		return out;
	}
</script>

{#if failed}<p class="p-small p-bad" role="alert">Some of your earlier events could not be read. <button type="button" class="p-link" on:click={() => readOwnHistory(reader.id)}>Try again</button></p>{/if}
{#if reading}<p class="p-small p-muted" role="status">Loading earlier events</p>{/if}
{#each terms as { term, first, events, last } (term)}
	<section class="term" aria-label={shortTerm(term) || 'No date'}>
		<h2>{shortTerm(term) || 'No date'}{#if roles[shortTerm(term)]}<span class="role">{roles[shortTerm(term)]}</span>{/if}</h2>
		{#each [first, last] as tiles, part}
			{#if part && events.length}
				<div class="events">
					{#each events as { item, span, pictures } (item.id)}
						<article style:--span={span}>
							<svelte:element this={item.photos ? 'a' : 'div'} class="pictures n{pictures.length}" class:wide={span === 6} {...(item.photos ? { href: item.photos, target: '_blank', rel: 'noopener', 'aria-label': `Photos of ${item.what}` } : {})}>
								{#each pictures as picture, n (picture.src)}<img src={picture.src} srcset={picture.set} sizes={picture.set && sizes(span, n, pictures.length)} alt={picture.alt} loading="lazy" on:error={() => (broken = [...broken, picture.src])} />{/each}
							</svelte:element>
							<div class="caption">
								<h3>{#if opens(item)}<button type="button" class="name" aria-expanded={open.includes(item.id)} on:click={() => toggle(item.id)}>{item.what}</button>{:else}{item.what}{/if}</h3>
								<span class="p-muted">{[item.when, item.note].filter(Boolean).join(', ')}</span>
								{#if item.photos}<a class="p-link photos" href={item.photos} target="_blank" rel="noopener">Photos</a>{/if}
							</div>
							{#if open.includes(item.id)}<div class="detail" transition:slide={slow}><HistoryDetail {item} {marks} cohort={person.cohortId} /></div>{/if}
						</article>
					{/each}
				</div>
			{/if}
			{#if tiles.length}
				<div class="tiles">
					{#each rows(tiles) as row (row[0].id)}
						<ul class="row" style:--count={row.length}>
							{#each row as item (item.id)}
								<li class="p-card tile">
									<div class="top">
										{#if item.pips?.length}<span class="pips" aria-hidden="true">{#each item.pips as on}<i class:on></i>{/each}</span>
										{:else if item.when}<span class="date">{item.when}</span>
										{:else}<i class="{item.icon ?? 'fa-regular fa-calendar'} icon" aria-hidden="true"></i>{/if}
									</div>
									<h3>{#if opens(item)}<button type="button" class="name" aria-expanded={open.includes(item.id)} on:click={() => toggle(item.id)}>{item.what}</button>{:else}{item.what}{/if}</h3>
									{#if item.note || item.photos}<p class="p-muted">{item.note ?? ''}{#if item.photos}<a class="p-link photos" href={item.photos} target="_blank" rel="noopener">Photos</a>{/if}</p>{/if}
								</li>
							{/each}
						</ul>
						<!-- What a tile opens to goes under its row. -->
						{#each row.filter(item => open.includes(item.id)) as item (item.id)}
							<section class="p-card p-pad" aria-label={item.what} transition:slide={slow}><h3>{item.what}</h3><div class="detail"><HistoryDetail {item} {marks} cohort={person.cohortId} /></div></section>
						{/each}
					{/each}
				</div>
			{/if}
		{/each}
	</section>
{:else}{#if !reading}<p class="p-muted">Nothing on record yet.</p>{/if}{/each}

<style>
	.term { display: grid; gap: 14px; }
	.term + .term { margin-top: 40px; }
	.term > h2 { font-size: 20px; line-height: 22px; letter-spacing: -0.02em; }
	.term > h2 { display: flex; align-items: center; gap: 10px; }
	.role { font-size: 14px; letter-spacing: 0; color: var(--maia-muted); }
	h3 { font-family: inherit; font-weight: 600; text-transform: none; letter-spacing: 0; font-size: 14px; line-height: 1.3; overflow-wrap: anywhere; }
	.name { padding: 0; border: 0; background: none; font: inherit; letter-spacing: inherit; text-transform: none; text-align: left; color: var(--maia-accent); cursor: pointer; text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; text-decoration-color: color-mix(in srgb, var(--maia-accent) 35%, transparent); transition: text-decoration-color 140ms ease; }
	.name:hover, .name[aria-expanded='true'] { text-decoration-color: var(--maia-accent); }
	.photos { font-size: 13px; }

	.events { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 28px 20px; }
	article { grid-column: span var(--span); min-width: 0; }
	/* One large picture and the rest beside it, two to a column. */
	.pictures { display: grid; gap: 4px; aspect-ratio: 16 / 10; border-radius: var(--p-radius); overflow: hidden; }
	.pictures.wide { aspect-ratio: 2 / 1; }
	.pictures img { display: block; width: 100%; height: 100%; min-width: 0; min-height: 0; object-fit: cover; background: color-mix(in srgb, var(--maia-ink) 8%, transparent); }
	a.pictures img { transition: filter 160ms ease; }
	a.pictures:hover img { filter: brightness(1.08); }
	.n2 { grid-template-columns: 1fr 1fr; }
	.n3 { grid-template: 1fr 1fr / 2fr 1fr; }
	.n4 { grid-template: 1fr 1fr / 2fr 1fr 1fr; }
	.n5 { grid-template: 1fr 1fr / 2fr 1fr 1fr; }
	.n3 img:first-child, .n4 img:first-child, .n5 img:first-child, .n4 img:nth-child(2) { grid-row: 1 / 3; }
	.caption { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 12px; margin-top: 8px; font-size: 13px; }
	.caption .photos { margin-left: auto; }
	.detail { margin-top: 8px; }

	.tiles { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
	.row { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(var(--count), minmax(0, 1fr)); gap: 12px; }
	.tile { padding: 14px; }
	.tile p { margin: 3px 0 0; display: flex; align-items: center; flex-wrap: wrap; gap: 2px 12px; font-size: 13px; }
	.top { display: flex; align-items: center; height: 20px; margin-bottom: 10px; }
	.date { font-size: 16px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
	.icon { font-size: 17px; color: var(--maia-muted); }
	.pips { display: flex; flex-wrap: wrap; gap: 5px; }
	.pips i { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--maia-accent) 50%, var(--maia-border)); }
	.pips i.on { background: var(--maia-accent); border-color: var(--maia-accent); }

	@media (max-width: 700px) {
		.events { grid-template-columns: minmax(0, 1fr); gap: 24px; }
		article { grid-column: auto; }
		.pictures, .pictures.wide { aspect-ratio: 4 / 3; }
		/* The large one on top, the rest in pairs under it. */
		.n3, .n4, .n5 { grid-template: 2fr 1fr / 1fr 1fr; }
		.n5 { grid-template: 2fr 1fr 1fr / 1fr 1fr; }
		.pictures.n5 { aspect-ratio: 1; }
		.n3 img:first-child, .n4 img:first-child, .n5 img:first-child { grid-area: 1 / 1 / 2 / 3; }
		.n4 img:nth-child(2) { grid-row: auto; }
		.n4 { grid-template-columns: 1fr 1fr 1fr; }
		.n4 img:first-child { grid-area: 1 / 1 / 2 / 4; }
		.tiles, .row { gap: 10px; }
		.row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.tile:last-child:nth-child(odd) { grid-column: 1 / -1; }
		.pips { gap: 4px; }
	}
</style>
