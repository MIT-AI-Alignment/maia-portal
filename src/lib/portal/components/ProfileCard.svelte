<script lang="ts">
	// The panel that opens at the side when a name is clicked: who they are, what they do at MAIA, their bio.
	// An applicant with no account has no profile, so it shows their history with MAIA instead (ApplicantCard).
	// The page stays usable beside it: it scrolls on its own, another name swaps who it shows, and it
	// closes with its button, Escape, or by going to another page. On a phone it rises from the bottom.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/stores';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { peopleById } from '../store';
	import { profile } from '../profile';
	import ApplicantCard from './ApplicantCard.svelte';
	import ProfileBody from './ProfileBody.svelte';

	$: person = $profile ? $peopleById.get($profile.id) : undefined;
	$: applicant = $profile?.applicant;
	$: name = applicant?.name ?? person?.name ?? '';
	const close = () => profile.set(null);
	// A link can open someone's profile on arrival (/portal/people/?person=<id>, from Atlas in Slack).
	afterNavigate(() => {
		const id = $page.url.searchParams.get('person');
		if (id) profile.set({ id, x: 0, y: 0 });
		else close();
	});
	let panel: HTMLElement;
	// A new person starts at the top of the panel.
	$: if (panel && $profile) panel.scrollTop = 0;
	/** Moved to the portal's root, so that it can also be used over a page that covers the others (overPage). */
	function lift(node: HTMLElement) {
		(node.closest('.portal') ?? document.body).appendChild(node);
		return { destroy: () => node.remove() };
	}
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const phone = () => typeof innerWidth === 'number' && innerWidth <= 640;
</script>

<svelte:window on:keydown={event => event.key === 'Escape' && $profile && close()} />

{#if $profile && (applicant || person)}
	<aside class="p-card p-panel" role="dialog" aria-label={name} bind:this={panel} use:lift transition:fly={{ x: phone() ? 0 : 24, y: phone() ? 24 : 0, duration: calm ? 0 : 200, easing: cubicOut }}>
		<button type="button" class="shut" title="Close {name.split(' ')[0]}’s profile" aria-label="Close" on:click={close}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
		{#if applicant}<ApplicantCard {applicant} />{:else if person}<ProfileBody {person} />{/if}
	</aside>
{/if}

<style>
	.p-panel {
		position: fixed; z-index: 71; top: 12px; right: 12px; width: 420px; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px);
		padding: 18px 20px 20px; overflow-y: auto; overscroll-behavior: contain;
		box-shadow: 0 12px 40px rgba(0, 0, 0, 0.28);
	}
	/* Solid in place of a card's glass, so a résumé, the list or a phone's tab bar under it never shows through its text. */
	aside.p-card.p-panel { background: color-mix(in srgb, var(--maia-card) 45%, var(--maia-canvas)) !important; }
	/* Above a résumé held to the right half of the window (split.ts). */
	:global(body:has(.split-screen)) .p-panel { z-index: 1001; }
	/* Above the page a project or program opens with (Welcome). */
	:global(.portal:has(> .welcome)) .p-panel { z-index: 121; }
	.shut {
		position: sticky; top: 0; float: right; margin: -6px -8px 0 8px; z-index: 1;
		width: 30px; height: 30px; display: grid; place-items: center; border: 0; border-radius: var(--p-radius);
		background: var(--maia-card); color: var(--maia-muted); font-size: 15px; cursor: pointer;
	}
	.shut:hover { color: var(--maia-ink); background: var(--p-hover); }
	.shut:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 1px; }
	@media (max-width: 640px) {
		.p-panel { top: auto; left: 0; right: 0; bottom: 0; width: auto; max-width: none; max-height: 82vh; border-radius: var(--p-radius) var(--p-radius) 0 0; padding-bottom: calc(20px + env(safe-area-inset-bottom)); }
	}
</style>
