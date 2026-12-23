<script lang="ts">
	// What people post on their projects between briefs (updates.ts), a day at a time, newest first, for organizers and exec. Narrowed to
	// one project, and to one of its areas, with the lists above.
	import Select from '$lib/portal/components/Select.svelte';
	import UpdateLine from '$lib/portal/components/UpdateLine.svelte';
	import WriteUpdate from '$lib/portal/components/WriteUpdate.svelte';
	import { datedDay, dayKey } from '$lib/portal/format';
	import { MAIN_AREA, areasOf, onProject } from '$lib/portal/projects';
	import { db, me } from '$lib/portal/store';
	import { newsFeed, postsUpdates, type NewsItem } from '$lib/portal/updates';

	const STEP = 30;
	let shown = STEP;
	let project = '', area = '';

	$: person = $me!;
	// Your own projects first.
	$: mine = $db.projects.filter(p => postsUpdates(p, person)).sort((a, b) => Number(onProject(b, person.id)) - Number(onProject(a, person.id)) || a.name.localeCompare(b.name));
	$: all = newsFeed($db.projects, person);
	$: projects = [...new Map(all.map(line => [line.project.id, line.project])).values()].sort((a, b) => a.name.localeCompare(b.name));
	$: areas = areasOf(projects.find(p => p.id === project) ?? {});
	$: if (area && !areas.some(one => one.id === area)) area = '';
	$: project, area, (shown = STEP);
	$: lines = all.filter(({ project: p, item }) => (!project || p.id === project) && (!area || (item.part ?? MAIN_AREA) === area));
	$: days = lines.slice(0, shown).reduce((list, line) => {
		const date = dayKey(line.item.at);
		if (list.at(-1)?.date === date) list.at(-1)!.lines.push(line);
		else list.push({ date, lines: [line] });
		return list;
	}, [] as { date: string; lines: NewsItem[] }[]);

	const today = dayKey(new Date()), yesterday = dayKey(new Date(Date.now() - 864e5));
	const title = (date: string) => (date === today ? 'Today' : date === yesterday ? 'Yesterday' : datedDay(date));
</script>

<div data-tour="updates">
	{#if mine.length}<div class="p-card p-pad write"><WriteUpdate projects={mine} {person} named /></div>{/if}
	{#if all.length}
		<div class="filters">
			<Select small bind:value={project} label="Show updates of" options={[{ value: '', label: 'All projects' }, ...projects.map(p => ({ value: p.id, label: p.name }))]} />
			{#if areas.length}<Select small bind:value={area} label="Area" options={[{ value: '', label: 'All areas' }, ...areas.map(one => ({ value: one.id, label: one.name }))]} />{/if}
		</div>
	{/if}
	{#each days as { date, lines: items } (date)}
		<section>
			<h2>{title(date)}</h2>
			<ul class="p-card">{#each items as { project, item } (project.id + item.id)}<UpdateLine {project} {item} {person} named />{/each}</ul>
		</section>
	{:else}
		<p class="p-card p-empty">No updates yet.</p>
	{/each}
	{#if lines.length > shown}<button title="Show older updates" type="button" class="p-btn small" on:click={() => (shown += STEP)}>Show more</button>{/if}
</div>

<style>
	.write { margin-bottom: 24px; }
	.filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
	section { margin-bottom: 24px; }
	ul { list-style: none; margin: 8px 0 0; padding: 0; }
</style>
