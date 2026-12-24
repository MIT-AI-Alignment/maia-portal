<script lang="ts">
	// The first time someone opens a project page, AISF or member meetings, one page with all of it: what it is and their
	// part in it, its Overview notes, where it talks and keeps its files, and who is on it. Then the page
	// guide. Projects share one guide: done on any of them, it no longer opens by itself on the others. The
	// first time has no Skip. Guide in the sidebar shows it again.
	import { overPage } from '../overPage';
	import { cubicOut } from 'svelte/easing';
	import { onDestroy } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, dismissNotice, me } from '../store';
	import Avatar from './Avatar.svelte';
	import { richHtml } from '../rich';
	import { openProfile, profile } from '../profile';
	import { guideKey, guideOf, guided, spaceFor, type Place, type Space } from '../welcome';

	/** Whether the page has a guide to go on to, and starting it. */
	export let canTour: () => boolean = () => false;
	export let onTour: (guide: string) => void = () => {};
	let tours = false;

	$: space = $me ? spaceFor($db, $me, $page.url) : null;
	export let available = false;
	$: available = !!space;

	let shown: Space | null = null;
	let sheet: HTMLElement;
	/** The guide being done for the first time; empty when it was opened again with Guide. */
	let first = '';
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	export function open(guide = '') {
		if (!space) return;
		shown = space;
		first = guide;
		tours = canTour();
		// Keys go to the sheet, not to whatever opened it.
		setTimeout(() => sheet?.focus({ preventScroll: true }));
	}
	function close(then?: () => void) {
		shown = null;
		profile.set(null);
		if (then) setTimeout(then, calm ? 0 : 200);
	}
	// With a guide to go on to, it is done at the end of that; otherwise here.
	function next() {
		const guide = first;
		if (guide && !tours) dismissNotice(guideKey(guide));
		close(tours ? () => onTour(guide) : undefined);
	}
	function go(place: Place) {
		if (place.href.startsWith('/portal/')) return close(() => goto(place.href));
		window.open(place.href, '_blank', 'noopener');
	}
	const external = (place: Place) => !place.href.startsWith('/portal/');

	function key(event: KeyboardEvent) {
		// Escape closes a profile opened from here first (ProfileCard).
		if (!shown || $profile) return;
		if (event.key === 'Escape') return first ? undefined : close();
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const typing = (event.target as HTMLElement | null)?.closest?.('a, button, input, textarea');
		if (event.key === 'Enter' && !typing) { event.preventDefault(); next(); }
	}

	let soon: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(soon));
	afterNavigate(() => {
		clearTimeout(soon);
		shown = null;
		soon = setTimeout(() => {
			if (space && $me && !$page.data.portal?.viewingAs && !guided($me, guideOf(space))) open(guideOf(space));
		}, 450);
	});

	// A plain fade.
	const fade = (node: Element, { duration = 180 } = {}) => ({ duration: calm ? 0 : duration, easing: cubicOut, css: (t: number) => `opacity: ${t}` });
</script>

<svelte:window on:keydown={key} />

{#if shown}
	<div class="welcome" use:overPage role="dialog" aria-modal="true" aria-label={shown.name} tabindex="-1" bind:this={sheet} transition:fade>
		<header class="top">
			{#if !first}<button type="button" class="p-btn quiet" title="Close. Guide in the sidebar shows this again." on:click={() => close()}>Close</button>{/if}
		</header>

		<div class="stage">
			<div class="screen">
				<div class="title">
					<span class="mark"><i class={shown.icon} aria-hidden="true"></i></span>
					<div>
						<h1>{shown.name}</h1>
						{#if shown.role}<p class="role">{shown.role}</p>{/if}
					</div>
				</div>
				{#if shown.about}<p class="about">{shown.about}</p>{/if}
				{#if shown.notes}<div class="notes p-rich">{@html richHtml(shown.notes)}</div>{/if}

				{#if shown.places.length}
					<section>
						<h2>Where things are</h2>
						<ul class="places">
							{#each shown.places as place}
								<li>
									<a href={place.href} target={external(place) ? '_blank' : undefined} rel="noopener" on:click|preventDefault={() => go(place)} title="Open {place.title}">
										<i class={place.icon} aria-hidden="true"></i>
										<span class="words"><strong class="p-cut">{place.title}</strong><span class="p-cut">{place.detail}</span></span>
									</a>
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				{#if shown.people.length}
					<section>
						<h2>People <span class="p-muted p-num">{shown.people.length}</span></h2>
						<ul class="people">
							{#each shown.people as person (person.id)}
								<li>
									<button type="button" aria-haspopup="dialog" title="Open {person.name}’s profile" on:click={event => openProfile(event, person.id)}>
										<Avatar name={person.name} id={person.id} />
										<span class="words"><strong class="p-cut">{person.name}</strong><span class="p-cut">{person.part}</span>{#if person.detail}<span class="p-cut">{person.detail}</span>{/if}</span>
									</button>
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				<button type="button" class="p-btn primary go" on:click={next}>{tours ? 'Show me around' : 'Done'}</button>
			</div>
		</div>
	</div>
{/if}

<style>
	/* The whole screen, plain: the page's own background, one column. */
	.welcome {
		position: fixed; inset: 0; z-index: 120; outline: none; overflow: hidden;
		display: grid; grid-template-rows: auto 1fr; background: var(--maia-canvas);
	}
	.top { display: flex; justify-content: flex-end; align-items: center; padding: 16px 20px 0 24px; min-height: 48px; }
	.stage { min-height: 0; overflow-y: auto; padding: 8px 24px max(40px, env(safe-area-inset-bottom)); }
	.screen { width: 100%; max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; align-items: stretch; }
	.title { display: flex; align-items: center; gap: 16px; }
	.mark {
		flex: none; display: grid; place-items: center; width: 52px; height: 52px;
		border: 1px solid var(--maia-border); border-radius: var(--p-radius, 4px); color: var(--maia-accent); font-size: 22px;
	}
	h1 { margin: 0; font-size: clamp(26px, 5vw, 34px); line-height: 1.15; text-wrap: balance; }
	.role { margin: 4px 0 0; font-size: 14px; color: var(--maia-muted); }
	.about { margin: 20px 0 0; font-size: 17px; line-height: 1.55; max-width: 62ch; text-wrap: pretty; }
	.notes { margin-top: 12px; color: var(--maia-muted); max-width: 62ch; }
	section { margin-top: 32px; }
	h2 { margin: 0 0 10px; font-size: 13px; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); }
	.people button { width: 100%; font: inherit; color: inherit; text-align: left; cursor: pointer; }
	.places a, .people button {
		display: flex; align-items: center; gap: 12px; padding: 10px 12px; min-width: 0;
		border: 1px solid var(--maia-border); border-radius: var(--p-radius, 4px); background: var(--maia-card);
	}
	.places a { color: inherit; text-decoration: none; }
	/* The same size as the photos on the project cards. */
	.people :global(.p-avatar) { width: 32px; height: 32px; font-size: 12px; }
	:is(.places a, .people button):hover { background: var(--p-hover); }
	.places i { flex: none; width: 18px; text-align: center; color: var(--maia-muted); font-size: 15px; }
	.words { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
	.words strong { font-size: 14px; font-weight: 600; }
	.words span { font-size: 13px; color: var(--maia-muted); }
	.go { margin-top: 36px; align-self: flex-start; min-width: 160px; }
	@media (max-width: 640px) {
		ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.places a, .people button { padding: 8px 10px; gap: 10px; }
		.go { width: 100%; }
	}
</style>
