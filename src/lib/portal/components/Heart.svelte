<script lang="ts">
	// The heart on a project update, an event, a forum post, logged work, a thank-you or feedback: outlined until
	// you press it, then filled. Pressing again takes yours back. Beside it are the faces of whoever hearted it, which open the list of names.
	import { scale } from 'svelte/transition';
	import { backOut } from 'svelte/easing';
	import { db, heart, heartPulse, me, peopleById } from '../store';
	import Avatar from './Avatar.svelte';
	import Who from './Who.svelte';
	import type { Project, Pulse } from '../model';

	/** A project update, or `on`: `event:<id>`, `post:<id>`, `question:<id>`, `log:<project>/<entry>`, `thanks:<id>` or `feedback:<id>`. */
	export let project: Project | undefined = undefined;
	export let item: Pulse | undefined = undefined;
	export let on = '';
	/** On what this person wrote themselves: shown once someone else hearted it, and not a button. */
	export let own = false;

	$: hearts = (item ? item.hearts : $db.hearts?.[on]) ?? [];
	const WHAT: Record<string, string> = { thanks: 'thank-you', log: 'work' };
	$: kind = on.split(':')[0];
	$: what = item ? 'update' : WHAT[kind] ?? kind;
	$: mine = !!$me && hearts.includes($me.id);
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	// You first, then by name.
	$: people = [...hearts].sort((a, b) => Number(b === $me?.id) - Number(a === $me?.id) || name(a).localeCompare(name(b)));
	$: names = people.map(id => (id === $me?.id ? 'You' : name(id))).join(', ');
	const FACES = 3;
	const SHAPE = 'M12 20.4C5.6 15.9 3 12.7 3 9.1 3 6.3 5.1 4.2 7.7 4.2c1.8 0 3.3 1 4.3 2.6 1-1.6 2.5-2.6 4.3-2.6 2.6 0 4.7 2.1 4.7 4.9 0 3.6-2.6 6.8-9 11.3z';

	// The sparks fly only when this person has just pressed it, never as a page opens.
	let popped = 0;
	function press() {
		popped = mine ? 0 : popped + 1;
		if (project && item) heartPulse(project.id, item.due);
		else heart(on);
	}
	const grow = (node: Element) => scale(node, { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260, start: 0.4, easing: backOut });

	// The list of names sits above everything on the page (popover), so no card cuts it off. Escape or a press elsewhere closes it.
	let faces: HTMLElement;
	let list: HTMLElement;
	let open = false;
	function place() {
		if (!open || !faces || !list) return;
		const box = faces.getBoundingClientRect();
		const [width, height] = [list.offsetWidth, list.offsetHeight];
		const below = box.bottom + 8 + height <= innerHeight - 8;
		list.style.left = `${Math.max(8, Math.min(box.left - 8, innerWidth - width - 8))}px`;
		list.style.top = `${below ? box.bottom + 8 : Math.max(8, box.top - 8 - height)}px`;
	}
	function toggled(event: Event) {
		open = (event as ToggleEvent).newState === 'open';
		place();
	}
	/** Scrolling the page closes the list; scrolling the list itself does not. */
	const scrolled = (event: Event) => open && !list.contains(event.target as Node) && list.hidePopover();
</script>

<svelte:window on:resize={place} on:scroll|capture={scrolled} />

{#if own ? hearts.length : item || $db.hearts}
<span class="hearted">
	{#if own}
		<span class="heart on" role="img" aria-label="Hearted by {names}" title={names}><span class="glyph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPE} /></svg><span class="fill"></span></span></span>
	{:else}
		<button type="button" class="heart" class:on={mine} class:pop={mine && popped} aria-pressed={mine} aria-label="Heart this {what}" title={mine ? 'Take back your heart' : `Heart this ${what}`} on:click|stopPropagation={press}>
			<span class="glyph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPE} /></svg><span class="fill"></span></span>
			{#if mine && popped}{#key popped}<span class="sparks" aria-hidden="true">{#each { length: 8 } as _, i}<i style:--i={i}></i>{/each}</span>{/key}{/if}
		</button>
	{/if}
	{#if hearts.length && kind !== 'thanks'}
		<button type="button" class="faces" bind:this={faces} aria-expanded={open} aria-label="See who hearted this {what} ({hearts.length})" title={names} on:click|stopPropagation={() => list.togglePopover()}>
			{#each people.slice(0, FACES) as id (id)}<span class="face" in:grow><Avatar small {id} name={name(id)} /></span>{/each}{#if hearts.length > FACES}<span class="p-num">+{hearts.length - FACES}</span>{/if}
		</button>
		<div class="who" popover="auto" role="group" aria-label="Hearted by" bind:this={list} on:toggle={toggled}>
			<ul>
				{#each people as id (id)}<li><Avatar small {id} name={name(id)} /><Who {id} /></li>{/each}
			</ul>
		</div>
	{/if}
</span>
{/if}

<style>
	.hearted { --from: #8a5cf0; --via: #e0488f; --to: #ff8a5c; display: inline-flex; align-items: center; gap: 8px; vertical-align: middle; }
	/* An empty piece of text, so that a row lined up by its text centers the heart on the words beside it. */
	.hearted::before { content: '\200b'; width: 0; margin-right: -8px; font-size: 15px; line-height: 1; }
	.heart { position: relative; display: inline-flex; line-height: 0; color: var(--maia-muted); }
	/* A finger-sized target without a taller row. */
	button.heart::after { content: ''; position: absolute; inset: -11px -8px -11px -12px; }
	.glyph { position: relative; width: 20px; height: 20px; transition: scale 140ms ease; }
	svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linejoin: round; transition: stroke 140ms ease; }
	/* The colored heart lies over the outline, a little larger so none of the outline shows around it. */
	.fill {
		position: absolute; inset: -1px; background: linear-gradient(135deg, var(--from) 12%, var(--via) 52%, var(--to) 92%); opacity: 0; scale: 0.5;
		-webkit-mask: var(--heart) center / contain no-repeat; mask: var(--heart) center / contain no-repeat;
		--heart: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath stroke='%23000' stroke-width='1.6' stroke-linejoin='round' d='M12 20.4C5.6 15.9 3 12.7 3 9.1 3 6.3 5.1 4.2 7.7 4.2c1.8 0 3.3 1 4.3 2.6 1-1.6 2.5-2.6 4.3-2.6 2.6 0 4.7 2.1 4.7 4.9 0 3.6-2.6 6.8-9 11.3z'/%3E%3C/svg%3E");
		transition: opacity 120ms ease, scale 160ms ease;
	}
	.on .fill { opacity: 1; scale: 1; }
	.on svg { stroke: transparent; }
	button.heart:active .glyph { scale: 0.84; }
	@media (hover: hover) { button.heart:not(.on):hover { color: var(--via); } }

	/* Pressed: it dips, swells past its size and settles, while a ring of sparks leaves it. */
	.pop .glyph { animation: beat 460ms cubic-bezier(0.3, 0.7, 0.3, 1); }
	@keyframes beat { 0% { scale: 0.7; } 38% { scale: 1.32; } 66% { scale: 0.93; } 100% { scale: 1; } }
	.sparks { position: absolute; left: 50%; top: 50%; pointer-events: none; }
	.sparks i { position: absolute; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--via); opacity: 0; rotate: calc(var(--i) * 45deg + 22deg); animation: fly 520ms 70ms cubic-bezier(0.1, 0.7, 0.3, 1) both; }
	.sparks i:nth-child(3n) { background: var(--from); }
	.sparks i:nth-child(3n + 1) { background: var(--to); }
	@keyframes fly { 0% { transform: translateY(-9px) scale(0.5); opacity: 0; } 15% { opacity: 1; } 55% { transform: translateY(-19px) scale(1); opacity: 1; } 100% { transform: translateY(-22px) scale(0); opacity: 0; } }

	.faces { position: relative; display: inline-flex; align-items: center; font-size: 13px; line-height: 1; color: var(--maia-muted); }
	.faces::after { content: ''; position: absolute; inset: -10px -8px -10px -2px; }
	.face { display: inline-flex; border-radius: 50%; }
	.face + .face { margin-left: -3px; }
	.face :global(.p-avatar.small) { width: 20px; height: 20px; font-size: 8.5px; box-shadow: 0 0 0 1.5px var(--maia-card); }
	.faces .p-num { margin-left: 5px; }
	@media (hover: hover) { .faces:hover { color: var(--maia-ink); } }

	.who {
		position: fixed; inset: auto; margin: 0; padding: 6px; min-width: 180px; max-width: min(300px, calc(100vw - 16px)); max-height: min(320px, calc(100vh - 16px)); overflow-y: auto;
		border: 1px solid var(--maia-border); border-radius: 10px; background: var(--maia-card); color: var(--maia-ink); box-shadow: 0 10px 28px -12px rgb(0 0 0 / 0.45); font-size: 14px; line-height: 1.35;
	}
	.who ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
	.who li { display: flex; align-items: center; gap: 10px; padding: 6px 8px; }
	@media (prefers-reduced-motion: reduce) { .glyph, .fill { transition: none; } .pop .glyph { animation: none; } .sparks { display: none; } }
</style>
