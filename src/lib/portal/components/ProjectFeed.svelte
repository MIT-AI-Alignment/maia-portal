<script lang="ts">
	// Home's feed of project updates (pulse.ts), newest first: who wrote it, for which project, and what they said.
	// A lead with one to write is asked for it at the top, from a week before it is due.
	import Avatar from './Avatar.svelte';
	import Heart from './Heart.svelte';
	import Who from './Who.svelte';
	import { db, peopleById } from '../store';
	import { ago, dayKey, shortDay } from '../format';
	import { PULSE_DATES, hasPulse, pulseFeed, pulseNow } from '../pulse';
	import type { Person } from '../model';

	export let person: Person;

	const FIRST = 5;
	let all = false;

	$: feed = pulseFeed($db.projects, person);
	$: shown = all ? feed : feed.slice(0, FIRST);
	$: owed = $db.projects.filter(p => hasPulse(p) && p.leadIds.includes(person.id) && !p.inactiveIds.includes(person.id))
		.map(project => ({ project, now: pulseNow(project) })).filter(item => item.now.open);
	const next = PULSE_DATES.find(date => date >= dayKey(new Date()));
</script>

<section class="feed" aria-label="Project updates">
	<header>
		<h2>Project updates</h2>
		{#if next}<span class="p-small p-muted">Next due {shortDay(next)}</span>{/if}
	</header>
	<ul class="p-card">
		{#each owed as { project, now } (project.id)}
			<li class="ask">
				<span><strong>{project.name}</strong><span class="p-small" class:p-warn={now.late} class:p-muted={!now.late}>{now.late ? `The ${shortDay(now.due)} update is late` : `Your update is due ${shortDay(now.due)}`}</span></span>
				<a class="p-btn small primary" href="/portal/projects/{project.id}/#status" title="Write the update for {project.name}">Write</a>
			</li>
		{/each}
		{#each shown as { project, item } (project.id + item.due)}
			<li class="post">
				<Avatar small id={item.by} name={$peopleById.get(item.by)?.name ?? ''} />
				<div>
					<div class="top">
						<a href="/portal/projects/{project.id}/#status" title="Open the updates of {project.name}">{project.name}</a>
						<span class="p-small p-muted"><Who id={item.by} />, {ago(item.at)}</span>
					</div>
					<p>{item.text}</p>
					<Heart {project} {item} />
				</div>
			</li>
		{:else}
			<li class="p-muted">No updates yet.</li>
		{/each}
	</ul>
	{#if feed.length > FIRST && !all}<button type="button" class="p-btn small more" title="Show every project update" on:click={() => (all = true)}>Show all {feed.length}</button>{/if}
</section>

<style>
	.feed { margin-top: 28px; max-width: 1180px; }
	header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
	h2 { margin: 0; font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	ul { list-style: none; margin: 0; padding: 0; }
	li { padding: 14px 16px; }
	li + li { border-top: 1px solid var(--maia-border); }
	.ask { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.ask > span { display: flex; flex-direction: column; min-width: 0; }
	.ask .p-btn { flex: none; }
	.post { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; align-items: start; }
	.top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
	.top a { font-weight: 600; color: inherit; }
	.top a:hover { color: var(--maia-accent); }
	p { margin: 4px 0 8px; max-width: 72ch; white-space: pre-line; overflow-wrap: anywhere; font-size: 14.5px; }
	.more { margin-top: 10px; }
</style>
