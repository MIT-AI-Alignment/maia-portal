<script lang="ts">
	// What a project update says: its sentences, then its bullets under their headings (updateText.ts).
	import { DID, NEXT, updateParts } from '../updateText';
	export let text: string;
	$: parts = updateParts(text);
</script>

<div class="update">
	{#if parts.words}<p>{parts.words}</p>{/if}
	{#each [{ title: DID, items: parts.did }, { title: NEXT, items: parts.next }] as { title, items }}
		{#if items.length}<h4>{title}</h4><ul>{#each items as item}<li>{item}</li>{/each}</ul>{/if}
	{/each}
</div>

<style>
	.update { overflow-wrap: anywhere; line-height: 1.5; }
	p { margin: 0; white-space: pre-line; }
	h4 { margin: 12px 0 2px; font-family: inherit; font-size: 13px; font-weight: 600; letter-spacing: normal; text-transform: none; color: var(--maia-muted); }
	h4:first-child { margin-top: 0; }
	ul { margin: 0; padding: 0 0 0 18px; list-style: disc; }
	li { margin: 0; padding: 0; }
	li + li { margin-top: 2px; }
	li::marker { color: var(--maia-accent); }
</style>
