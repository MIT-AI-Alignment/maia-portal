<script lang="ts">
	// A project's updates (pulse.ts): the box to write the one that is due, for the people on the project and exec, then
	// every one written, newest first. The box opens a week before the date; until then a button opens it.
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Who from './Who.svelte';
	import Heart from './Heart.svelte';
	import { savePulse } from '../store';
	import { shortDay } from '../format';
	import { PULSE_LENGTH, hasPulse, pulseNow, pulses, writesPulse } from '../pulse';
	import type { Person, Project } from '../model';

	export let project: Project;
	export let person: Person;

	const FIRST = 3;
	let all = false;
	/** The due date being written, and its words so far. `was` is what it said when the box opened. */
	let draft: { due: string; words: string; was: string } | null = null;
	let shut = false;
	let problem = '';

	$: now = pulseNow(project);
	$: live = hasPulse(project);
	$: writes = writesPulse(project, person);
	$: list = pulses(project);
	$: shown = all ? list : list.slice(0, FIRST);
	// A date from another year carries the year, and the date column widens to hold it.
	$: dates = shown.some(item => shortDay(item.due).includes(',')) ? '6.6em' : '3.8em';
	// Opens by itself when one is due soon or late, unless it was cancelled.
	$: if (writes && now.open && !draft && !shut) draft = { due: now.due, words: '', was: '' };
	$: fresh = !!draft && !list.some(item => item.due === draft?.due);

	const write = (due: string, words = '') => ((draft = { due, words, was: words }), (problem = ''));
	function cancel() {
		if (fresh) shut = true;
		draft = null;
		problem = '';
	}
	function save() {
		if (!draft) return;
		problem = savePulse(project.id, draft.due, draft.words, draft.was) ?? '';
		if (!problem) draft = null;
	}
</script>

<section class="p-card pulse" id="status">
	<header>
		<h2>Updates</h2>
		{#if live}
			<div class="side">
				<span class="p-small" class:p-warn={now.late} class:p-muted={!now.late}>{!now.due ? 'None due until next semester' : now.late ? `${shortDay(now.due)} is late` : now.written ? `${shortDay(now.due)} is written` : `Due ${shortDay(now.due)}`}</span>
				{#if writes && now.due && !now.written && !draft}<button type="button" class="p-btn small" title="Write the update due {shortDay(now.due)}" on:click={() => write(now.due)}>Write</button>{/if}
			</div>
		{/if}
	</header>
	{#if draft && fresh}
		<form class="p-pad write" on:submit|preventDefault={save} transition:slide={{ duration: 220, easing: cubicOut }}>
			<label class="p-field"><span>What got done since {shortDay(now.since)}, and what’s next?</span><textarea class="p-input" bind:value={draft.words} maxlength={PULSE_LENGTH} rows="4" required></textarea></label>
			{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
			<div class="row">
				<button type="button" class="p-btn" title="Close without saving" on:click={cancel}>Cancel</button>
				<button type="submit" class="p-btn primary" title="Save this update. Anyone on the project can edit it later." disabled={!draft.words.trim()}>Save</button>
			</div>
		</form>
	{/if}
	{#if shown.length}
		<ol style:--dates={dates}>
			{#each shown as item (item.due)}
				<li>
					<span class="when">{shortDay(item.due)}</span>
					{#if draft?.due === item.due}
						<form class="what write" on:submit|preventDefault={save}>
							<textarea class="p-input" aria-label="Update for {shortDay(item.due)}" bind:value={draft.words} maxlength={PULSE_LENGTH} rows="4" required></textarea>
							{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
							<div class="row">
								<button type="button" class="p-btn small" title="Keep it as it was" on:click={cancel}>Cancel</button>
								<button type="submit" class="p-btn small primary" title="Save the changes" disabled={!draft.words.trim() || draft.words === draft.was}>Save</button>
							</div>
						</form>
					{:else}
						<div class="what">
							<p>{item.text}</p>
							<span class="by p-small p-muted"><Who id={item.by} />{#if writes}<button type="button" class="p-link undo" title="Change this update" on:click={() => write(item.due, item.text)}>Edit</button>{/if}<Heart {project} {item} /></span>
						</div>
					{/if}
				</li>
			{/each}
		</ol>
		{#if list.length > FIRST && !all}<div class="more"><button type="button" class="p-btn small" title="Show every update this project has written" on:click={() => (all = true)}>Show all {list.length}</button></div>{/if}
	{:else if !(draft && fresh)}
		<p class="p-empty">Nothing written yet.</p>
	{/if}
</section>

<style>
	.pulse { margin-bottom: 20px; scroll-margin-top: 72px; }
	.side { display: flex; align-items: center; gap: 12px; }
	.write { display: flex; flex-direction: column; gap: 12px; }
	.write textarea { min-height: 104px; }
	.row { display: flex; justify-content: flex-end; gap: 8px; }
	/* Set like the activity ledger below it: the date on the left, the words beside it. */
	ol { list-style: none; margin: 0; padding: 14px 16px; display: flex; flex-direction: column; gap: 16px; }
	.write + ol { border-top: 1px solid var(--maia-border); }
	li { display: flex; align-items: baseline; gap: 12px; }
	.when { flex: none; width: var(--dates); font-size: 13px; font-weight: 600; color: var(--maia-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.what { flex: 1; min-width: 0; }
	.what p { margin: 0; max-width: 72ch; white-space: pre-line; overflow-wrap: anywhere; }
	.by { display: inline-flex; align-items: center; gap: 10px; margin-top: 3px; }
	.undo { color: var(--maia-accent); }
	.p-empty { margin: 0; }
	.more { padding: 0 16px 14px; }
</style>
