<script lang="ts">
	// What everyone has logged lately, and each update written, a day at a time, across every project this person can see. Narrowed
	// to one project or one person with the two lists at the top.
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { feed } from '$lib/portal/activity';
	import { runsAisf } from '$lib/portal/aisf';
	import { datedDay, dayKey } from '$lib/portal/format';
	import type { LogEntry, Project, Pulse } from '$lib/portal/model';
	import { pickPeople } from '$lib/portal/pickPeople';
	import { heartOf, listsProject } from '$lib/portal/projects';
	import { halfFor, halfName } from '$lib/portal/pulse';
	import { db, me, peopleById } from '$lib/portal/store';
	import { updateParts } from '$lib/portal/updateText';

	type Line = Pick<LogEntry, 'id' | 'authorId' | 'date' | 'at' | 'hours' | 'text' | 'status'> & { project: Project; update?: Pulse };

	const STEP = 40;
	let shown = STEP;
	let project = '', who = '';
	// Starting over at the top when what is listed changes.
	$: project, who, (shown = STEP);

	/** Its sentences, or its bullets when it has none. */
	const said = (text: string) => {
		const { words, did, next } = updateParts(text);
		return words || [...did, ...next].join('. ');
	};
	$: written = $db.projects.filter(p => p.status === 'active').flatMap(p => (p.pulse ?? []).filter(item => !item.term).map((update): Line => ({
		id: `pulse-${update.due}`, authorId: update.by, date: dayKey(update.at), at: update.at, hours: 0, text: said(update.text), project: p, update
	})));
	$: all = $me ? [...(feed($db) as Line[]), ...written].filter(line => listsProject(line.project, $me!)).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)) : [];
	$: lines = all.filter(line => (!project || line.project.id === project) && (!who || line.authorId === who));
	$: days = lines.slice(0, shown).reduce((list, line) => {
		if (list[list.length - 1]?.date === line.date) list[list.length - 1].lines.push(line);
		else list.push({ date: line.date, lines: [line] });
		return list;
	}, [] as { date: string; lines: Line[] }[]);
	$: projects = [...new Map(all.map(line => [line.project.id, line.project])).values()].sort((a, b) => a.name.localeCompare(b.name));
	$: people = pickPeople([...new Set(all.map(line => line.authorId))].flatMap(id => $peopleById.get(id) ?? [])).sort((a, b) => a.label.localeCompare(b.label));

	const today = dayKey(new Date()), yesterday = dayKey(new Date(Date.now() - 864e5));
	const title = (date: string) => (date === today ? 'Today' : date === yesterday ? 'Yesterday' : datedDay(date));
	// A cohort code in an entry links to that cohort, for people who can open it.
	$: codes = new Set($db.cohorts.map(c => c.id));
	$: follows = !!$me && runsAisf($db, $me);
	$: words = (text: string) => text.split(/\b([A-Z]\d{2})\b/).map(part => ({ text: part, cohort: follows && codes.has(part) }));
</script>

<div data-tour="recent">
	<div class="filters">
		<Select small bind:value={project} label="Project" options={[{ value: '', label: 'All projects' }, ...projects.map(p => ({ value: p.id, label: p.name }))]} />
		<Select small searchable bind:value={who} label="Person" options={[{ value: '', label: 'Everyone' }, ...people]} />
	</div>
	{#each days as day (day.date)}
		<section>
			<h2>{title(day.date)}</h2>
			<ul class="p-card">
				{#each day.lines as line (line.project.id + line.id)}
					<li class:note={!!line.status}>
						<Avatar small id={line.authorId} name={$peopleById.get(line.authorId)?.name ?? ''} />
						<div class="what">
							<p><Who id={line.authorId} /> {#if line.update}<a class="p-link" href="/portal/projects/{line.project.id}/#status" title="Open the updates of {line.project.name}">wrote the {halfName(halfFor(line.update.due))} update</a>{:else}{#each words(line.text) as part}{#if part.cohort}<a class="p-link" href="/portal/aisf/?view=attendance&cohort={part.text}" title="This cohort’s attendance">{part.text}</a>{:else}{part.text}{/if}{/each}{/if}</p>
							<a class="where" href="/portal/projects/{line.project.id}/" title="Open {line.project.name}"><i class={line.project.icon} aria-hidden="true"></i>{line.project.name}</a>
							{#if line.update}<p class="quote p-clamp">{line.text}</p>{/if}
						</div>
						{#if !line.status && !line.update}<span class="hours p-num" title="Hours logged">{line.hours} h</span>{/if}
						<span class="give">{#if line.update}<Heart project={line.project} item={line.update} />{:else if !line.status}<Heart on={heartOf(line.project, line)} />{/if}</span>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="p-card p-empty">Nothing logged.</p>
	{/each}
	{#if lines.length > shown}<button title="Show older entries" type="button" class="p-btn small" on:click={() => (shown += STEP * 2)}>Show more</button>{/if}
</div>

<style>
	.filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
	section { margin-bottom: 24px; }
	h2 { margin: 0 0 8px; font-size: 15px; }
	ul { list-style: none; margin: 0; padding: 0; }
	li { display: flex; align-items: flex-start; gap: 12px; padding: 11px 16px; font-size: 15px; line-height: 1.45; }
	li + li { border-top: 1px solid var(--maia-border); }
	/* The project follows the words on their line, or drops below them when there is no room. */
	.what { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; }
	p { margin: 0; overflow-wrap: anywhere; }
	.quote { flex-basis: 100%; font-size: 14px; color: color-mix(in srgb, var(--maia-ink) 78%, transparent); }
	.where { white-space: nowrap; font-size: 13px; color: var(--maia-muted); }
	.where i { margin-right: 6px; font-size: 11px; color: var(--maia-accent); }
	.where:hover { color: var(--maia-ink); }
	.hours { flex: none; white-space: nowrap; }
	/* The hearts line up down the right whether or not anyone has given one. */
	.give { flex: none; display: inline-flex; min-width: 20px; padding-top: 1px; }
	.note { color: var(--maia-muted); }
</style>
