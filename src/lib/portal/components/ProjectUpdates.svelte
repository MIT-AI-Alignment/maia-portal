<script lang="ts">
	// A project's updates on its own page (updates.ts), newest first, with the box to post one for the people on it and exec.
	import DocLink from './DocLink.svelte';
	import UpdateLine from './UpdateLine.svelte';
	import WriteUpdate from './WriteUpdate.svelte';
	import type { Person, Project } from '../model';
	import { postsUpdates } from '../updates';

	export let project: Project;
	export let person: Person;

	const FIRST = 5;
	let all = false;
	$: list = project.updates ?? [];
	$: posts = postsUpdates(project, person);
</script>

<section class="p-card" id="updates">
	<header><h2>Updates</h2>{#if project.facts?.doc}<span class="doc"><DocLink href={project.facts.doc} name={project.name} /></span>{/if}</header>
	{#if posts}<div class="p-pad"><WriteUpdate projects={[project]} {person} /></div>{/if}
	{#if list.length}
		<ul class:under={posts}>{#each all ? list : list.slice(0, FIRST) as item (item.id)}<UpdateLine {project} {item} {person} />{/each}</ul>
		{#if list.length > FIRST && !all}<div class="more"><button type="button" class="p-btn small" title="Show every update posted on this project" on:click={() => (all = true)}>Show all {list.length}</button></div>{/if}
	{:else if !posts}
		<p class="p-empty">No updates yet.</p>
	{/if}
</section>

<style>
	section { margin-bottom: 20px; scroll-margin-top: 72px; }
	.doc { margin-left: auto; }
	ul { list-style: none; margin: 0; padding: 0; }
	.under { border-top: 1px solid var(--maia-border); }
	.more { padding: 0 16px 14px; }
	.p-empty { margin: 0; }
</style>
