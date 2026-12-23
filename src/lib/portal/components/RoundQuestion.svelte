<script lang="ts">
	// What a round's question asks: its title, what settles it and, while it is open, where things stand today with the sources.
	// Lines of `detail` that start with "- " are a list. Words with a page behind them link to it.
	import Heart from './Heart.svelte';
	import type { Question } from '../model';
	import { LINKS, SOURCES } from '../rounds/welcome-2027';

	export let question: Question;
	export let closed = false;
	$: links = LINKS[question.id] ?? [];
	$: lines = question.detail.split('\n');
	$: list = lines.filter(line => line.startsWith('- ')).map(line => line.slice(2));

	type Part = { text: string; url?: string };
	/** A text in pieces, the first mention of each linked phrase being one of them. */
	function parts(text: string, links: [string, string][]): Part[] {
		const found = links.map(([words, url]) => ({ words, url, at: text.indexOf(words) })).filter(link => link.at >= 0).sort((a, b) => a.at - b.at);
		const out: Part[] = [];
		let from = 0;
		for (const { words, url, at } of found) {
			if (at < from) continue;
			out.push({ text: text.slice(from, at) }, { text: words, url });
			from = at + words.length;
		}
		return [...out, { text: text.slice(from) }];
	}
</script>

<div class="asks"><h3>{question.title}</h3><Heart on="question:{question.id}" /></div>
<p class="p-small detail">{#each parts(lines.filter(line => !line.startsWith('- ')).join(' '), links) as { text, url }}{#if url}<a class="p-link bare" href={url} target="_blank" rel="noopener">{text}</a>{:else}{text}{/if}{/each}</p>
{#if list.length}
	<ul class="p-small">{#each list as item (item)}<li>{#each parts(item, links) as { text, url }}{#if url}<a class="p-link bare" href={url} target="_blank" rel="noopener">{text}</a>{:else}{text}{/if}{/each}</li>{/each}</ul>
{/if}
{#if question.today && !closed}<p class="p-small p-muted detail">{#each parts(question.today, links.filter(([words]) => !question.detail.includes(words))) as { text, url }}{#if url}<a class="p-link bare" href={url} target="_blank" rel="noopener">{text}</a>{:else}{text}{/if}{/each}</p>{/if}
{#if SOURCES[question.id] && !closed}<p class="p-small sources">{#each SOURCES[question.id] as [name, url] (url)}<a class="p-link bare" href={url} target="_blank" rel="noopener">{name}</a>{/each}</p>{/if}

<style>
	.asks { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
	.asks h3 { margin: 0; font-family: inherit; font-size: 16px; font-weight: 600; line-height: 1.35; text-transform: none; letter-spacing: 0; }
	.detail { margin: 6px 0 0; max-width: 70ch; }
	ul { margin: 8px 0 0; padding: 0; list-style: none; max-width: 70ch; columns: 2 220px; column-gap: 24px; }
	li { break-inside: avoid; padding: 1px 0; }
	.sources { display: flex; flex-wrap: wrap; gap: 2px 16px; margin: 6px 0 0; }
</style>
