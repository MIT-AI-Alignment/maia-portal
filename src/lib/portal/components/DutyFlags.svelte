<script lang="ts">
	// Flags in the top right when the portal loads: anything this person has to be at in the
	// next two days (an AISF session they run or attend, an event they registered for, a
	// one-on-one), then what is waiting on them with no date (notices, unanswered polls; home.ts). Closing one hides
	// it until the browser tab is closed; Dismiss on a notice hides it for good.
	// On localhost, ?flags=YYYY-MM-DD shows them as if it were that day, for trying it out.
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { page } from '$app/stores';
	import { db, me } from '$lib/portal/store';
	import { duties, type Duty } from '$lib/portal/duties';
	import { flagPreview } from '$lib/portal/design';
	import { dayKey, relativeDay, time } from '$lib/portal/format';
	import { notices } from '$lib/portal/notices';
	import { notOpen, notOpenFor } from '$lib/portal/opening';
	import { dues, type Due } from '$lib/portal/home';
	import { dismissNotice } from '$lib/portal/store';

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
		// A while after the page appears, so the flags drift in rather than just being there.
		const timer = setTimeout(() => (ready = true), 1400);
		return () => clearTimeout(timer);
	});

	$: real = $me ? duties($db, $me, ($page.data.calendar ?? []) as never[], now).filter(item => !closed.includes(item.id)) : [];
	// Two made-up flags while the design panel's Flags tab is styling them.
	const inHours = (h: number) => new Date(Date.now() + h * 36e5).toISOString();
	$: samples = $flagPreview ? [
		{ id: 'sample-aisf', role: 'Facilitating', icon: 'fa-solid fa-chalkboard-user', title: 'AISF week 7, cohort U01', start: inHours(3), end: inHours(5), place: '26-142', href: '/portal/aisf/' },
		{ id: 'sample-dinner', role: 'Going', icon: 'fa-solid fa-calendar-check', title: 'Member dinner', start: inHours(26), end: inHours(28), place: 'MAIA office', href: '/portal/events/' }
	] : [];
	// At most three reminders at once, so the corner never fills up.
	$: todos = $me ? dues($db, $me, notices($db, $me).filter(item => !notOpen($me!.role, item.href.split(/[?#]/)[0])), !notOpenFor($me.role), now).now
		.map(item => ({ ...item, id: 'todo:' + item.href + item.text })).filter(item => !closed.includes(item.id)).slice(0, 3) : [];
	function closeTodo(item: Due & { id: string }) {
		closed = [...closed, item.id];
		try {
			sessionStorage.setItem(KEY, JSON.stringify(closed));
		} catch {
			// Hidden for this page only.
		}
	}
	$: flags = [...samples, ...real].map(item => (takes(item) ? { ...item, href: item.href + '&scan=1' } : item));

	function close(item: Duty) {
		closed = [...closed, item.id];
		try {
			sessionStorage.setItem(KEY, JSON.stringify(closed));
		} catch {
			// Hidden for this page only.
		}
	}
	// From an hour before a session they run, the flag opens its attendance with the camera ready.
	const takes = (item: Duty) => ['Facilitating', 'Covering'].includes(item.role) && Date.parse(item.start) - 36e5 <= now.getTime();
	const started = (item: Duty) => Date.parse(item.start) <= now.getTime();
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

{#if (ready || $flagPreview) && (flags.length || todos.length)}
	<div class="flags" role="region" aria-label="Coming up for you">
		{#each flags as item, i (item.id)}
			<div class="flag" in:fly={{ x: calm ? 0 : 40, duration: calm ? 0 : 900, delay: calm ? 0 : i * 350, easing: cubicOut }} out:fly={{ x: calm ? 0 : 24, duration: calm ? 0 : 200 }}>
				<span class="mark"><i class={item.icon} aria-hidden="true"></i></span>
				<a class="body" href={item.href} on:click={() => close(item)}>
					<span class="role">{item.role}</span>
					<strong>{item.title}</strong>
					<span class="when">
						{started(item) ? 'Happening now' : `${relativeDay(dayKey(item.start), now)}, ${time(item.start)}${item.end ? '–' + time(item.end) : ''}`}{#if item.place}<span class="place">, {item.place}</span>{/if}
					</span>
					{#if takes(item)}<span class="p-btn small primary take"><i class="fa-solid fa-qrcode" aria-hidden="true"></i>Take attendance</span>{/if}
				</a>
				<button type="button" class="x" title="Hide this until you next open the MAIA portal" aria-label="Hide {item.title}" on:click={() => close(item)}>
					<i class="fa-solid fa-xmark" aria-hidden="true"></i>
				</button>
			</div>
		{/each}
		{#each todos as item, i (item.id)}
			<div class="flag todo" in:fly={{ x: calm ? 0 : 40, duration: calm ? 0 : 900, delay: calm ? 0 : (flags.length + i) * 350, easing: cubicOut }} out:fly={{ x: calm ? 0 : 24, duration: calm ? 0 : 200 }}>
				<span class="mark"><i class="fa-solid fa-list-check" aria-hidden="true"></i></span>
				<div class="body">
					<span class="role">To do</span>
					<a class="text" href={item.href} on:click={() => closeTodo(item)}>{item.text}</a>
					{#if item.note}<span class="when">{item.note}</span>{/if}
					<span class="acts">
						<a class="p-btn small primary" href={item.href} on:click={() => closeTodo(item)}>{item.action}</a>
						{#if item.dismiss}<button type="button" class="p-btn small quiet" title="Stop showing this. Nothing else changes." on:click={() => { dismissNotice(item.dismiss ?? ''); closeTodo(item); }}>Dismiss</button>{/if}
					</span>
				</div>
				<button type="button" class="x" title="Hide this until you next open the MAIA portal" aria-label="Hide {item.text}" on:click={() => closeTodo(item)}>
					<i class="fa-solid fa-xmark" aria-hidden="true"></i>
				</button>
			</div>
		{/each}
	</div>
{/if}

<style>
	/* Every look here can be set from the design panel's Flags tab, through the --fl-* properties. */
	.flags {
		position: fixed; z-index: 70; top: var(--fl-top, 14px); bottom: var(--fl-bottom, auto); left: var(--fl-left, auto);
		right: var(--fl-right, calc(var(--dp-w, 0px) + 14px)); transform: var(--fl-shift, none); width: min(var(--fl-width, 340px), calc(100vw - 28px));
		display: flex; flex-direction: column; gap: 8px; pointer-events: none;
	}
	.flag {
		pointer-events: auto; position: relative; display: flex; align-items: flex-start; gap: 12px; padding: 12px 36px 12px 12px;
		background: var(--fl-bg, color-mix(in srgb, var(--maia-card) 82%, transparent)); color: var(--maia-ink);
		border: 1px solid var(--fl-border, color-mix(in srgb, var(--maia-accent) 45%, var(--maia-border))); border-radius: var(--fl-radius, max(var(--p-radius, 8px), 6px));
		-webkit-backdrop-filter: var(--fl-blur, blur(18px) saturate(1.4)); backdrop-filter: var(--fl-blur, blur(18px) saturate(1.4));
	}
	/* The flag's pole: a bar of the accent down its left edge. */
	.flag::before { display: var(--fl-pole, block); content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 3px; border-radius: 0 3px 3px 0; background: var(--maia-accent); }
	.mark {
		flex: none; width: 34px; height: 34px; border-radius: var(--fl-mark-radius, 50%); display: var(--fl-mark, grid); place-items: center; font-size: 14px;
		color: var(--maia-accent); background: color-mix(in srgb, var(--maia-accent) 16%, transparent);
	}
	.body { display: flex; flex-direction: column; min-width: 0; gap: 1px; color: inherit; text-decoration: none; }
	.role { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--maia-accent); }
	/* Long names end in … instead of making the flag taller. */
	:is(strong, .when) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	strong { font-size: 14px; font-weight: 600; line-height: 1.3; }
	.body:hover strong { color: var(--maia-accent); }
	.when { font-size: 12.5px; color: var(--maia-muted); }
	.text { font-size: 14px; font-weight: 600; line-height: 1.3; color: inherit; text-decoration: none; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.text:hover { color: var(--maia-accent); }
	.acts { display: flex; gap: 6px; margin-top: 8px; }
	.take { align-self: flex-start; margin-top: 8px; gap: 8px; }
	.x { position: absolute; top: 8px; right: 8px; width: 24px; height: 24px; border-radius: 6px; color: var(--maia-muted); font-size: 12px; }
	.x:hover { background: color-mix(in srgb, var(--maia-ink) 8%, transparent); color: var(--maia-ink); }
	/* Two reminders at most beside the event flags, one on a phone, so the corner never covers the page. */
	.todo ~ .todo ~ .todo { display: none; }
	@media (max-width: 860px) { .todo ~ .todo { display: none; } }
	@media (max-width: 860px) { .flags { top: 10px; right: 10px; left: 10px; width: auto; } }
</style>
