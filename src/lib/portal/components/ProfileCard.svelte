<script lang="ts">
	// The panel that opens at the side when a name is clicked: who they are, what they do at MAIA, their bio.
	// The page stays usable beside it: it scrolls on its own, another name swaps who it shows, and it
	// closes with its button, Escape, or by going to another page. On a phone it rises from the bottom.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/stores';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { peopleById } from '../store';
	import { profile } from '../profile';
	import ProfileBody from './ProfileBody.svelte';

	$: person = $profile ? $peopleById.get($profile.id) : undefined;
	const close = () => profile.set(null);
	// A link can open someone's profile on arrival (/portal/people/?person=<id>, from Atlas in Slack).
	afterNavigate(() => {
		const id = $page.url.searchParams.get('person');
		if (id) profile.set({ id, x: 0, y: 0 });
		else close();
	});
	let panel: HTMLElement;
	// A new person starts at the top of the panel.
	$: if (panel && $profile?.id) panel.scrollTop = 0;
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const phone = () => typeof innerWidth === 'number' && innerWidth <= 640;
</script>

<svelte:window on:keydown={event => event.key === 'Escape' && $profile && close()} />

{#if person && $profile}
	<aside class="p-card p-panel" role="dialog" aria-label={person.name} bind:this={panel} transition:fly={{ x: phone() ? 0 : 24, y: phone() ? 24 : 0, duration: calm ? 0 : 200, easing: cubicOut }}>
		<button type="button" class="shut" title="Close {person.name.split(' ')[0]}’s profile" aria-label="Close" on:click={close}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
		<ProfileBody {person} />
	</aside>
{/if}

<style>
	.p-panel {
		position: fixed; z-index: 71; top: 12px; right: 12px; width: 380px; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px);
		padding: 18px 20px 20px; overflow-y: auto; overscroll-behavior: contain;
		box-shadow: 0 12px 40px rgba(0, 0, 0, 0.28);
	}
	.shut {
		position: sticky; top: 0; float: right; margin: -6px -8px 0 8px; z-index: 1;
		width: 30px; height: 30px; display: grid; place-items: center; border: 0; border-radius: 6px;
		background: var(--maia-card); color: var(--maia-muted); font-size: 15px; cursor: pointer;
	}
	.shut:hover { color: var(--maia-ink); background: var(--p-hover); }
	.shut:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 1px; }
	@media (max-width: 640px) {
		.p-panel { top: auto; left: 0; right: 0; bottom: 0; width: auto; max-width: none; max-height: 82vh; border-radius: 14px 14px 0 0; padding-bottom: calc(20px + env(safe-area-inset-bottom)); }
	}
</style>
