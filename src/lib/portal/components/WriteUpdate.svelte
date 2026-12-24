<script lang="ts">
	// The box an update on a project is written in (updates.ts), on the Updates tab, where the project is chosen first, and on the
	// project's own page. On a project with areas it says which one it is about, and goes to that area's Slack channel.
	import { onDestroy } from 'svelte';
	import AreaPick from './AreaPick.svelte';
	import Select from './Select.svelte';
	import { keepDraft, keptDraft } from '../drafts';
	import { UPDATE_LENGTH, type Person, type Project } from '../model';
	import { areaFor, areasOf } from '../projects';
	import { postUpdate } from '../store';

	/** The projects this person can post on. With one, there is nothing to choose. */
	export let projects: Project[];
	export let person: Person;
	/** Say which project it is even when there is only one, where the page does not. */
	export let named = false;

	// An update not posted yet is there again when the page opens (drafts.ts).
	const DRAFT = named ? 'update' : `update:${projects[0]?.id}`;
	const left = keptDraft<{ chosen: string; words: string; part?: string }>(DRAFT, { chosen: '', words: '', part: undefined });
	let { chosen, words, part } = left;
	$: keepDraft(DRAFT, words.trim() ? { chosen, words, part } : null);
	let problem = '';
	let sent = false;
	let timer: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(timer));

	$: project = projects.find(p => p.id === chosen) ?? (projects.length === 1 ? projects[0] : undefined);
	$: areas = project ? areasOf(project) : [];
	let startedOn = left.words ? (projects.find(p => p.id === chosen) ?? (projects.length === 1 ? projects[0] : undefined))?.id ?? '' : '';
	$: if ((project?.id ?? '') !== startedOn) {
		startedOn = project?.id ?? '';
		part = project && areaFor(project, person.id);
	}
	$: ready = !!project && !!words.trim() && (!areas.length || !!part);

	function post() {
		if (!project || !ready) return;
		problem = postUpdate(project.id, words, part) ?? '';
		if (problem) return;
		words = '';
		sent = true;
		clearTimeout(timer);
		timer = setTimeout(() => (sent = false), 2000);
	}
	const keys = (event: KeyboardEvent) => event.key === 'Enter' && (event.metaKey || event.ctrlKey) && post();
</script>

<form on:submit|preventDefault={post}>
	{#if projects.length > 1 || named || areas.length}
		<div class="about">
			{#if projects.length > 1}<Select small searchable={projects.length > 8} bind:value={chosen} label="Project" placeholder="Choose a project" options={projects.map(p => ({ value: p.id, label: p.name }))} />{:else if named && project}<strong><i class={project.icon} aria-hidden="true"></i>{project.name}</strong>{/if}
			{#if areas.length}<AreaPick {areas} bind:value={part} name="update-{projects.length > 1 ? 'any' : project?.id}" />{/if}
		</div>
	{/if}
	<textarea class="p-input" aria-label="Your update" bind:value={words} on:keydown={keys} maxlength={UPDATE_LENGTH} rows="2"></textarea>
	{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
	<div class="row">
		<button type="submit" class="p-btn small primary" disabled={sent || !ready} title={!project ? 'Choose the project first' : areas.length && !part ? 'Choose what it is about first' : 'Post it for organizers to read'}>{#if sent}<i class="fa-solid fa-check" aria-hidden="true"></i>Posted{:else}Post update{/if}</button>
	</div>
</form>

<style>
	form { display: flex; flex-direction: column; gap: 10px; }
	.about { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
	strong { font-size: 14px; }
	strong i { margin-right: 8px; font-size: 13px; color: var(--maia-accent); }
	textarea { min-height: 60px; }
	.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
	.row .p-btn { margin-left: auto; }
</style>
