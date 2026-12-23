<script lang="ts">
	// A bell in the top right corner. Nothing opens by itself: the number is how many things wait on this person
	// that they have not checked yet (notices.ts), and pressing it lists all of them, then what they have to be at in the next two
	// days (duties.ts). The one exception is a session they run, on now or within the hour, whose flag shows on its
	// own with Take attendance until closed.
	// On localhost, ?flags=YYYY-MM-DD shows them as if it were that day, for trying it out.
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { page } from '$app/stores';
	import { db, me } from '$lib/portal/store';
	import { duties, type Duty } from '$lib/portal/duties';
	import { flagPreview } from '$lib/portal/design';
	import { dayKey, relativeDay, shortDay, time } from '$lib/portal/format';
	import { checkedKey, notices, unchecked } from '$lib/portal/notices';
	import { notOpen } from '$lib/portal/opening';
	import { checkNotice, dismissNotice } from '$lib/portal/store';

	const KEY = 'maia-portal:flags-closed';
	let ready = false;
	let closed: string[] = [];
	let now = new Date();

	onMount(() => {
		try {
			closed = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
		} catch {
			// Nothing remembered.
		}
		const pretend = new URLSearchParams(location.search).get('flags');
		if (pretend && /^\d{4}-\d{2}-\d{2}$/.test(pretend) && ['localhost', '127.0.0.1'].includes(location.hostname)) now = new Date(pretend + 'T09:00:00-05:00');
		ready = true;
	});

	$: real = $me ? duties($db, $me, ($page.data.calendar ?? []) as never[], now) : [];
	// Two made-up flags while the design panel's Flags tab is styling them.
	const inHours = (h: number) => new Date(Date.now() + h * 36e5).toISOString();
	$: samples = $flagPreview ? [
		{ id: 'sample-aisf', role: 'Facilitating', icon: 'fa-solid fa-chalkboard-user', title: 'AISF week 7, cohort U01', start: inHours(3), end: inHours(5), place: '26-142', href: '/portal/aisf/' },
		{ id: 'sample-dinner', role: 'Going', icon: 'fa-solid fa-calendar-check', title: 'Member dinner', start: inHours(26), end: inHours(28), place: 'MAIA office', href: '/portal/events/' }
	] : [];
	// The same notices the Home badge counts. Home lists forecasts and polls that close soon with the events.
	$: todos = $me ? notices($db, $me).filter(item => !notOpen($me, item.href.split(/[?#]/)[0])) : [];
	// A heart on a thank-you asks for nothing, so it is not under To do.
	$: groups = [{ heading: 'To do', items: todos.filter(item => item.kind !== 'hearted') }, { heading: 'Appreciation', items: todos.filter(item => item.kind === 'hearted') }];
	$: fresh = todos.filter(item => $me && unchecked($me, item)).length;
	$: flags = [...samples, ...real].map(item => (takes(item) ? { ...item, href: item.href + '&scan=1' } : item));

	function close(id: string) {
		closed = [...closed, id];
		try {
			sessionStorage.setItem(KEY, JSON.stringify(closed));
		} catch {
			// Hidden for this page only.
		}
	}
	// The session whose attendance they take now, unless they closed it.
	$: urgent = flags.find(item => takes(item) && !closed.includes(item.id));

	let open = false;
	let corner: HTMLElement;
	$: listing = open || $flagPreview;
	// Moving to another page closes the list.
	$: $page.url.pathname, (open = false);
	function outside(event: MouseEvent) {
		if (open && !event.composedPath().includes(corner)) open = false;
	}
	function escape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !open) return;
		open = false;
		corner.querySelector<HTMLElement>('.bell')?.focus();
	}
	// From an hour before a session they run, the flag opens its attendance with the camera ready.
	const takes = (item: Duty) => ['Facilitating', 'Covering'].includes(item.role) && Date.parse(item.start) - 36e5 <= now.getTime();
	const whenOf = (item: Duty) => (started(item) ? 'Happening now' : `${relativeDay(dayKey(item.start), now)}, ${time(item.start)}${item.end ? '–' + time(item.end) : ''}`) + (item.place ? `, ${item.place}` : '');
	const started = (item: Duty) => Date.parse(item.start) <= now.getTime();
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<svelte:window on:click={outside} on:keydown={escape} />

{#if (ready || $flagPreview) && (flags.length || todos.length)}
	<div class="anchor"><div class="corner" bind:this={corner}>
		<button type="button" class="bell" aria-expanded={listing} aria-label="Notifications{fresh ? `, ${fresh} to check` : ''}" title="What is waiting on you and what you have to be at soon" on:click={() => (open = !open)}>
			<i class="fa-regular fa-bell" aria-hidden="true"></i>{#if fresh}<span class="p-num">{fresh}</span>{/if}
		</button>
		{#if listing}
			<div class="panel" role="region" aria-label="Notifications" transition:fade={{ duration: calm ? 0 : 120 }}>
				{#each groups as { heading, items }}{#if items.length}
					<h2>{heading}</h2>
					<ul>
						{#each items as item (checkedKey(item))}
							{@const fresh = !!$me && unchecked($me, item)}
							{@const note = [item.note, item.until ? `By ${shortDay(item.until)}` : ''].filter(Boolean).join(', ')}
							<li class:fresh>
								<span class="mark">{#if fresh}<button type="button" title="Mark as checked. It stays here until it is done." aria-label="Mark as checked: {item.text}" on:click|stopPropagation={() => checkNotice(checkedKey(item))}><span class="p-count">1</span></button>{/if}</span>
								<span class="text notice">{item.text}{#if note}<span class="when">{note}</span>{/if}</span>
								<span class="acts">
									<a class="p-btn small" href={item.href} on:click={() => { checkNotice(checkedKey(item)); open = false; }}>{item.action}</a>
									{#if item.dismiss}<button type="button" class="x" title="Stop showing this. Nothing else changes." aria-label="Dismiss {item.text}" on:click|stopPropagation={() => dismissNotice(item.dismiss ?? '')}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/if}{/each}
				{#if flags.length}
					<h2>Soon</h2>
					<ul>
						{#each flags as item (item.id)}
							<li><a class="text" href={item.href} on:click={() => (open = false)}>{item.title}<span class="when">{whenOf(item)}</span></a><span class="when">{item.role}</span></li>
						{/each}
					</ul>
				{/if}
			</div>
		{:else if urgent}
			<div class="panel urgent" role="region" aria-label="Your session" transition:fade={{ duration: calm ? 0 : 120 }}>
				<span class="text">{urgent.title}<span class="when">{whenOf(urgent)}</span></span>
				<span class="acts">
					<a class="p-btn small primary" href={urgent.href} on:click={() => close(urgent?.id ?? '')}>Take attendance</a>
					<button type="button" class="x" title="Hide this until you next open the portal" aria-label="Hide {urgent.title}" on:click={() => close(urgent?.id ?? '')}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
				</span>
			</div>
		{/if}
	</div></div>
{/if}

<style>
	/* Place and look can be set from the design panel's Flags tab, through the --fl-* properties. It scrolls away with the page. */
	.anchor { position: relative; z-index: 70; height: 0; }
	.corner {
		position: var(--fl-position, absolute); top: var(--fl-top, 4px); bottom: var(--fl-bottom, auto); left: var(--fl-left, auto);
		right: var(--fl-right, 8px); transform: var(--fl-shift, none); width: min(var(--fl-width, 340px), calc(100% - 16px));
		display: flex; flex-direction: var(--fl-stack, column); align-items: flex-end; gap: 4px; pointer-events: none;
	}
	.corner > * { pointer-events: auto; }
	.bell { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 32px; height: 28px; padding: 0 8px; border-radius: var(--p-radius); color: var(--maia-muted); font-size: 15px; }
	.bell .p-num { font-size: 12.5px; font-weight: 600; }
	.bell:hover, .bell[aria-expanded='true'] { color: var(--maia-ink); background: color-mix(in srgb, var(--maia-ink) 8%, transparent); }
	.panel {
		width: 100%; max-height: min(70vh, 520px); overflow-y: auto; padding: 4px 14px 6px; color: var(--maia-ink);
		background: var(--fl-bg, color-mix(in srgb, var(--maia-card) 82%, transparent)); border: 1px solid var(--maia-border); border-radius: var(--fl-radius, var(--p-radius));
		-webkit-backdrop-filter: var(--fl-blur, blur(18px) saturate(1.4)); backdrop-filter: var(--fl-blur, blur(18px) saturate(1.4));
	}
	h2 { margin: 10px 0 2px; font-size: 12.5px; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--maia-muted); }
	ul { list-style: none; margin: 0; padding: 0; }
	li, .urgent { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	li { padding: 9px 0; }
	li + li { border-top: 1px solid var(--maia-border); }
	.urgent { padding: 10px 14px; }
	.text { display: flex; flex-direction: column; min-width: 0; font-size: 14px; line-height: 1.35; color: inherit; text-decoration: none; }
	a.text:hover { color: var(--maia-accent); }
	.mark { flex: none; display: grid; place-items: center; width: 24px; height: 24px; margin: 0 -4px 0 -6px; }
	.mark button { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; }
	.mark button:hover { background: var(--p-hover); }
	.mark .p-count { margin: 0; }
	.notice { flex: 1; color: var(--maia-muted); }
	.fresh .notice { color: var(--maia-ink); }
	.when { font-size: 12.5px; color: var(--maia-muted); }
	.acts { flex: none; display: flex; align-items: center; gap: 4px; }
	.x { width: 26px; height: 26px; border-radius: var(--p-radius); color: var(--maia-muted); font-size: 12px; }
	.x:hover { background: color-mix(in srgb, var(--maia-ink) 8%, transparent); color: var(--maia-ink); }
	/* On a phone the page's title reaches the corner, so it leaves room for the bell. */
	@media (max-width: 860px) { .bell { height: 36px; } :global(.portal .p-main:has(.anchor) .p-head) { padding-right: 44px; } }
</style>
