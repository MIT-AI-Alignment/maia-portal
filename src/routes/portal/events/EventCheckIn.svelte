<script lang="ts">
	// Checking people in to one event, laid out like an AISF session's attendance: the event, the Scan QR codes
	// bar, then a card for each person invited (events.ts invitedTo). Anyone else let in shows after them.
	import Who from '$lib/portal/components/Who.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import Scanner from '$lib/portal/components/Scanner.svelte';
	import TakeAttendance from '$lib/portal/components/TakeAttendance.svelte';
	import { db, checkIn, toggleCheckin } from '$lib/portal/store';
	import { invitedTo } from '$lib/portal/events';
	import { shortDay, when } from '$lib/portal/format';
	import type { PortalEvent } from '$lib/portal/model';

	/** The events this person checks people in to. */
	export let events: PortalEvent[];
	export let eventId: string;
	export let scanning = false;

	$: event = events.find(item => item.id === eventId)!;
	$: name = (id: string) => $db.people.find(p => p.id === id)?.name ?? 'Someone';
	$: invited = invitedTo($db, event).sort((a, b) => name(a).localeCompare(name(b)));
	$: present = new Set($db.checkins[event.id] ?? []);
	$: joined = [...present].filter(id => !invited.includes(id) && $db.people.some(p => p.id === id)).sort((a, b) => name(a).localeCompare(name(b)));
	$: here = invited.filter(id => present.has(id)).length;
	$: sectionOf = new Map((event.signups ?? []).map(item => [item.personId, event.sections?.find(section => section.id === item.sectionId)?.name ?? '']));
</script>

<div class="p-stack">
	<div class="pick">
		<Select bind:value={eventId} label="Event" options={events.map(item => ({ value: item.id, label: `${shortDay(item.start)}, ${item.title}` }))} />
		<span class="p-small p-muted">{when(event.start, event.end)}{#if event.location}, {event.location}{/if}</span>
	</div>

	<section class="p-card">
		<header><h2>Attendance</h2>{#if joined.length}<span class="p-small p-muted count">{joined.length} joined</span>{/if}</header>
		<TakeAttendance {here} of={invited.length} on:scan={() => (scanning = true)} />
		{#if invited.length || joined.length}
			<ul class="people">
				{#each invited as id (id)}
					<li class:on={present.has(id)}>
						<div class="top"><span class="face" class:in={present.has(id)}><Avatar {id} name={name(id)} /></span><div class="who"><strong><Who {id} /></strong>{#if sectionOf.get(id)}<span class="p-small p-muted">{sectionOf.get(id)}</span>{/if}</div></div>
						<button type="button" class="mark" class:on={present.has(id)} aria-pressed={present.has(id)} title={present.has(id) ? 'Checked in. Click to undo.' : 'Check {name(id)} in by hand'} on:click={() => toggleCheckin(event.id, id)}>{present.has(id) ? 'Present' : 'Check in'}</button>
					</li>
				{/each}
				{#each joined as id (id)}
					<li class="on">
						<div class="top"><span class="face in"><Avatar {id} name={name(id)} /></span><div class="who"><strong><Who {id} /></strong><span class="p-small p-muted">Not invited, joined</span></div></div>
						<button type="button" class="mark on" aria-pressed="true" title="Checked in. Click to undo." on:click={() => toggleCheckin(event.id, id)}>Present</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="p-empty">Nobody is invited yet. Scan people in, or check them in by name, as they arrive.</p>
		{/if}
	</section>
</div>

{#if scanning}
	<Scanner
		title="{shortDay(event.start)}, {event.title}"
		expected={invited.map(id => ({ id, name: name(id) }))}
		everyone={$db.people.map(p => ({ id: p.id, name: p.name }))}
		{present}
		checkIn={id => checkIn(event.id, id)}
		on:close={() => (scanning = false)}
	/>
{/if}

<style>
	.pick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
	.count { margin-left: auto; }
	/* One small card per person, as many across as fit, as on an AISF session. */
	.people { list-style: none; margin: 0; padding: 12px; display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); gap: 10px; }
	.people li { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px; border: 1px solid var(--maia-border); border-radius: 8px; background: var(--maia-canvas); }
	.who { display: flex; flex-direction: column; min-width: 0; }
	.who strong { font-weight: 600; }
	/* A round photo (initials until it loads) with a green tick once they are here. */
	.top { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.face { position: relative; flex: none; }
	.face :global(.p-avatar) { width: 40px; height: 40px; border-radius: 50%; font-size: 13px; }
	.face::after {
		content: '\f00c'; font: 900 9px/1 'Font Awesome 6 Free'; position: absolute; right: -2px; bottom: -2px; display: grid; place-items: center;
		width: 16px; height: 16px; border-radius: 50%; background: var(--p-ok); color: #fff; border: 2px solid var(--maia-canvas);
		transform: scale(0); transition: transform 180ms cubic-bezier(0.2, 0.9, 0.3, 1.3);
	}
	.face.in::after { transform: scale(1); }
	@media (prefers-reduced-motion: reduce) { .face::after { transition: none; } }

	.mark {
		margin-top: auto; height: 28px; font-size: 13px; color: var(--maia-muted); border: 1px solid var(--maia-border); border-radius: 6px;
		transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
	}
	.mark:hover { background: var(--p-hover); color: var(--maia-ink); }
	.mark.on { background: var(--p-ok); border-color: var(--p-ok); color: #fff; font-weight: 600; }
	:global(.dark) .mark.on { color: #14121a; }
</style>
