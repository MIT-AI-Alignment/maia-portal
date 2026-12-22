<script lang="ts">
	// What a lead sees at the top of the Projects page when an update is late or due within a week. Three of the versions in
	// updateOptions.ts are here; the fourth ("card") is on the project's own card.
	import Avatar from './Avatar.svelte';
	import DueMark from './DueMark.svelte';
	import PostButton from './PostButton.svelte';
	import { me } from '../store';
	import { write } from '../updatePost';
	import type { Owed } from '../updatePost';
	import { trying } from '../updateOptions';
	import type { Options } from '../updateOptions';

	export let owed: Owed[];
	export let kind: Options['reminder'];
</script>

{#each owed as { project, due, words } (project.id)}
	{#if kind === 'banner'}
		<section class="banner" aria-label="Update due">
			<DueMark size={36} />
			<div><h2>{project.name} update: {words.toLowerCase()}</h2><p>It goes in everyone’s Home feed.</p></div>
			<PostButton large title="Write the update for {project.name}" on:click={() => write(project, due)} />
		</section>
	{:else if kind === 'composer'}
		<section class="composer" aria-label="Update due">
			<div class="flag"><DueMark size={20} /><strong>{project.name} update: {words.toLowerCase()}</strong></div>
			<div class="row">
				{#if $me}<Avatar id={$me.id} name={$me.name} />{/if}
				<button type="button" class="ask" title="Write the update for {project.name}" on:click={() => write(project, due)}>What got done, and what’s next?</button>
			</div>
			<div class="end"><span class="p-small p-muted"><i class="fa-solid fa-earth-americas" aria-hidden="true"></i> Everyone’s Home feed</span><PostButton title="Write the update for {project.name}" on:click={() => write(project, due)} /></div>
		</section>
	{/if}
{/each}
{#if kind === 'floating' && owed.length}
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
	section { margin-bottom: 20px; }
	.banner { display: flex; align-items: center; gap: 16px; padding: 18px 20px; border: 1px solid #e5383b; border-radius: 14px; background: color-mix(in srgb, #e5383b 13%, var(--maia-card)); }
	.banner > div { flex: 1; min-width: 0; }
	.banner h2 { margin: 0; font-size: 18px; }
	.banner p { margin: 2px 0 0; font-size: 14.5px; }
	.composer { max-width: 720px; padding: 14px 18px; border: 1px solid var(--maia-border); border-radius: 14px; background: var(--maia-card); }
	.flag { display: flex; align-items: center; gap: 9px; padding-bottom: 12px; border-bottom: 1px solid var(--maia-border); }
	.flag strong { font-weight: 600; }
	.row { display: flex; align-items: center; gap: 12px; padding: 14px 0; }
	.row :global(.p-avatar) { width: 40px; height: 40px; border-radius: 50%; font-size: 14px; }
	.ask { flex: 1; min-width: 0; min-height: 44px; text-align: left; font-size: 19px; color: var(--maia-muted); cursor: text; }
	.ask:hover { color: var(--maia-ink); }
	.end { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.float { position: fixed; z-index: 40; right: 24px; bottom: 96px; display: flex; flex-direction: column; gap: 10px; max-width: calc(100vw - 32px); }
	/* Clear of the localhost bar. */
	.float.above { bottom: 160px; }
	.bubble { display: flex; align-items: center; gap: 12px; padding: 12px 12px 12px 16px; border: 1px solid #e5383b; border-radius: 999px; background: var(--maia-card); box-shadow: 0 8px 28px rgb(0 0 0 / 0.35); }
	.bubble > div { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
	.bubble strong { font-weight: 600; }
	@media (max-width: 560px) {
		.banner { flex-wrap: wrap; }
		.banner > div { flex-basis: 60%; }
		.banner :global(button) { width: 100%; }
		.float { right: 16px; bottom: 84px; }
		.float.above { bottom: 250px; }
	}
</style>
