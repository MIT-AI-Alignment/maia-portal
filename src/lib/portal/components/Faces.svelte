<script lang="ts">
	// People's photos in an overlapping row, each ringed in the card's colour so the edges read. The first sits on top.
	// With `peek`, pressing one opens that person's profile. How many more there are is said beside the row, by the page.
	import { profile } from '$lib/portal/profile';
	import { peopleById } from '$lib/portal/store';
	import Avatar from './Avatar.svelte';
	export let ids: string[];
	export let small = false;
	export let peek = false;
	/** What hovering says, when it is more than the name. */
	export let label: ((id: string, name: string) => string) | undefined = undefined;
	$: faces = ids.map(id => {
		const name = $peopleById.get(id)?.name ?? 'Someone';
		return { id, name, title: label?.(id, name) ?? name };
	});
	function open(event: MouseEvent, id: string) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		profile.set({ id, x: box.left, y: box.bottom });
	}
</script>

{#if faces.length}
	<span class="faces" class:small>
		{#each faces as { id, name, title }, i (id)}
			{#if peek}<button type="button" class="face" style:z-index={faces.length - i} data-peek-person={id} aria-haspopup="dialog" aria-label={title} {title} on:click|stopPropagation={event => open(event, id)}><Avatar {small} {id} {name} /></button>
			{:else}<span class="face" style:z-index={faces.length - i} {title}><Avatar {small} {id} {name} /></span>{/if}
		{/each}
	</span>
{/if}

<style>
	/* Above a card's stretched link, so hovering a face says whose it is. */
	.faces { --over: 6px; --ring: 2px; position: relative; z-index: 1; isolation: isolate; display: inline-flex; flex-wrap: wrap; row-gap: 6px; min-width: 0; padding-left: var(--over); }
	.small { --over: 4px; --ring: 1.5px; }
	.face { position: relative; display: inline-flex; margin-left: calc(-1 * var(--over)); padding: 0; border: 0; border-radius: 50%; background: none; }
	.face :global(.p-avatar) { width: 32px; height: 32px; font-size: 11px; box-shadow: 0 0 0 var(--ring) var(--maia-card); }
	.small .face :global(.p-avatar) { width: 22px; height: 22px; font-size: 9px; }
	button.face { cursor: pointer; }
	button.face:hover, button.face:focus-visible { z-index: 99 !important; }
</style>
