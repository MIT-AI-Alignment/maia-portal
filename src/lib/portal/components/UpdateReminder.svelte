<script lang="ts">
	// The button a lead sees at the bottom right of the Projects page when an update is late or due within a week.
	import DueMark from './DueMark.svelte';
	import PostButton from './PostButton.svelte';
	import { write } from '../updatePost';
	import type { Owed } from '../updatePost';
	import { trying } from '../updateTrial';

	export let owed: Owed[];
</script>

{#if owed.length}
	<div class="float" class:above={trying}>
		{#each owed as { project, due, words } (project.id)}
			<div class="bubble">
				<DueMark size={26} />
				<div><strong>{words}</strong><span class="p-small p-muted">{project.name}, to everyone’s feed</span></div>
				<PostButton title="Write the update for {project.name}" on:click={() => write(project, due)} />
			</div>
		{/each}
	</div>
{/if}

<style>
	.float { position: fixed; z-index: 40; right: 24px; bottom: 96px; display: flex; flex-direction: column; gap: 10px; max-width: calc(100vw - 32px); }
	.bubble { display: flex; align-items: center; gap: 12px; padding: 12px 12px 12px 16px; border: 1px solid #e5383b; border-radius: 999px; background: var(--maia-card); box-shadow: 0 8px 28px rgb(0 0 0 / 0.35); }
	.bubble > div { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
	.bubble strong { font-weight: 600; }
	@media (max-width: 560px) {
		.float { right: 16px; bottom: 84px; }
		/* Clear of the localhost bar. */
		.float.above { bottom: 175px; }
	}
</style>
