<script lang="ts">
	// The card that opens when a name is clicked: who they are, what they do at MAIA, their bio.
	import { afterNavigate } from '$app/navigation';
	import { peopleById } from '../store';
	import { profile } from '../profile';
	import ProfileBody from './ProfileBody.svelte';

	const WIDTH = 320;
	$: person = $profile ? $peopleById.get($profile.id) : undefined;
	let card: HTMLElement;
	let top = 0;
	// Below the name when there is room, otherwise as low as it fits.
	$: if ($profile && card) top = Math.max(8, Math.min($profile.y + 6, innerHeight - card.offsetHeight - 8));
	const close = () => profile.set(null);
	afterNavigate(close);
</script>

<svelte:window on:keydown={event => event.key === 'Escape' && close()} />

{#if person && $profile}
	<div class="veil" on:click={close} aria-hidden="true"></div>
	<div class="p-card card" role="dialog" aria-label={person.name} bind:this={card} style:left="{Math.max(8, Math.min($profile.x, innerWidth - WIDTH - 8))}px" style:top="{top}px" style:width="{WIDTH}px">
		<ProfileBody {person} />
	</div>
{/if}

<style>
	.veil { position: fixed; inset: 0; z-index: 60; }
	.card { position: fixed; z-index: 61; padding: 14px 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14); max-height: calc(100vh - 16px); overflow-y: auto; scrollbar-width: none; }
	.card::-webkit-scrollbar { display: none; }
</style>
