<script lang="ts">
	// What a round's question asks: its title, what settles it and, while it is open, where things stand today with the sources.
	import Heart from './Heart.svelte';
	import type { Question } from '../model';
	import { SOURCES } from '../rounds/welcome-2027';

	export let question: Question;
	export let closed = false;
</script>

<div class="asks"><h3>{question.title}</h3><Heart on="question:{question.id}" /></div>
<p class="p-small detail">{question.detail}</p>
{#if question.today && !closed}<p class="p-small p-muted detail">{question.today}</p>{/if}
{#if SOURCES[question.id] && !closed}<p class="p-small sources">{#each SOURCES[question.id] as [name, url] (url)}<a class="p-link" href={url} target="_blank" rel="noopener">{name}</a>{/each}</p>{/if}

<style>
	.asks { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
	.asks h3 { margin: 0; font-family: inherit; font-size: 16px; font-weight: 600; line-height: 1.35; text-transform: none; letter-spacing: 0; }
	.detail { margin: 6px 0 0; max-width: 70ch; }
	.sources { display: flex; flex-wrap: wrap; gap: 2px 16px; margin: 6px 0 0; }
</style>
