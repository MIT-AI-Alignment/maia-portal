<script lang="ts">
	// A project's Biweekly Briefs (pulse.ts), newest first, with a button for the people on it and exec that opens the pop-up to
	// write the one that is due (PostUpdate.svelte).
	import Who from './Who.svelte';
	import Heart from './Heart.svelte';
	import DueMark from './DueMark.svelte';
	import PostButton from './PostButton.svelte';
	import UpdateText from './UpdateText.svelte';
	import DocLink from './DocLink.svelte';
	import { write } from '../updatePost';
	import { shortDay } from '../format';
	import { hasPulse, pulseName, pulseNow, pulses, writesPulse } from '../pulse';
	import type { Person, Project } from '../model';

	export let project: Project;
	export let person: Person;

	const FIRST = 3;
	let all = false;

	$: now = pulseNow(project);
	$: live = hasPulse(project);
	$: writes = writesPulse(project, person);
	$: list = pulses(project);
	$: shown = all ? list : list.slice(0, FIRST);
	// A date from another year carries the year, and the date column widens to hold it.
	$: dates = shown.some(item => item.term) ? '8.4em' : shown.some(item => pulseName(item).includes(',')) ? '7em' : '3.8em';
</script>

<section class="p-card pulse" id="status">
	<header>
		<h2>Biweekly Briefs</h2>
		{#if live || project.facts?.doc}
			<div class="side">
				{#if project.facts?.doc}<DocLink href={project.facts.doc} name={project.name} />{/if}
				{#if live}
				{#if now.open}<DueMark size={20} />{/if}
				<span class="p-small" class:p-warn={now.late} class:p-muted={!now.late}>{now.late ? `${shortDay(now.due)} is late` : now.written ? `${shortDay(now.due)} is written` : `Due ${shortDay(now.due)}`}</span>
				{#if writes && now.due && !now.written}<PostButton label="Write brief" title="Write the brief due {shortDay(now.due)}" on:click={() => write(project, now.due)} />{/if}
				{/if}
			</div>
		{/if}
	</header>
	{#if shown.length}
		<ol style:--dates={dates}>
			{#each shown as item (item.due)}
				<li>
					<span class="when" title={item.term ? undefined : 'The day it was due'}>{pulseName(item)}</span>
						<div class="what">
							<UpdateText text={item.text} />
							<span class="by p-small p-muted">{#if item.by}<Who id={item.by} />{/if}{#if writes}<button type="button" class="p-link undo" title="Change this brief" on:click={() => write(project, item.due, item.text)}>Edit</button>{/if}<Heart {project} {item} /></span>
						</div>
				</li>
			{/each}
		</ol>
		{#if list.length > FIRST && !all}<div class="more"><button type="button" class="p-btn small" title="Show every brief this project has written" on:click={() => (all = true)}>Show all {list.length}</button></div>{/if}
	{:else}
		<p class="p-empty">Nothing written yet.</p>
	{/if}
</section>

<style>
	.pulse { margin-bottom: 20px; scroll-margin-top: 72px; }
	header { flex-wrap: wrap; gap: 8px 12px; }
	.side { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; white-space: nowrap; }
	/* Set like the activity ledger below it: the date on the left, the words beside it. */
	ol { list-style: none; margin: 0; padding: 14px 16px; display: flex; flex-direction: column; gap: 16px; }
	li { display: flex; align-items: center; gap: 12px; }
	@media (max-width: 560px) { li { flex-direction: column; align-items: flex-start; gap: 4px; } }
	.when { flex: none; width: var(--dates); font-size: 13px; font-weight: 600; color: var(--maia-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.what { flex: 1; min-width: 0; }
	.what > :global(.update) { max-width: 72ch; }
	.by { display: inline-flex; align-items: center; gap: 10px; margin-top: 3px; }
	.undo { color: var(--maia-accent); }
	.p-empty { margin: 0; }
	.more { padding: 0 16px 14px; }
</style>
