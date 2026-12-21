<script lang="ts">
	// Checking people in to one event, laid out like an AISF session's attendance: the event, the Scan QR codes
	// bar, then a card for each person invited (events.ts invitedTo). Anyone else let in shows after them.
	import Who from '$lib/portal/components/Who.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import Scanner from '$lib/portal/components/Scanner.svelte';
	import TakeAttendance from '$lib/portal/components/TakeAttendance.svelte';
	import { db, checkIn, markEvent } from '$lib/portal/store';
	import { absentKey, invitedTo } from '$lib/portal/events';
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
	$: absent = new Set($db.checkins[absentKey(event.id)] ?? []);
	$: here = invited.filter(id => present.has(id)).length;
	$: marked = invited.filter(id => present.has(id) || absent.has(id)).length;
	// Present or absent, by hand; clicking the same mark again clears it.
	const mark = (id: string, status: 'present' | 'absent') =>
		markEvent(event.id, id, (status === 'present' ? present.has(id) : absent.has(id)) ? null : status);
	$: sectionOf = new Map((event.signups ?? []).map(item => [item.personId, event.sections?.find(section => section.id === item.sectionId)?.name ?? '']));
</script>

<div class="p-stack">
	<div class="pick">
		<Select bind:value={eventId} label="Event" options={events.map(item => ({ value: item.id, label: `${shortDay(item.start)}, ${item.title}` }))} />
		<span class="p-small p-muted">{when(event.start, event.end)}{#if event.location}, {event.location}{/if}</span>
	</div>

	<section class="p-card">
		<header><h2>Attendance</h2><span class="p-small p-muted count">{marked} of {invited.length} marked{joined.length ? `, ${joined.length} joined` : ''}</span></header>
		<TakeAttendance {here} of={invited.length} on:scan={() => (scanning = true)} />
		{#if invited.length || joined.length}
			<ul class="people">
				{#each invited as id (id)}
					<li class:on={present.has(id)}>
						<div class="top"><span class="face" class:in={present.has(id)}><Avatar {id} name={name(id)} /></span><div class="who"><strong><Who {id} /></strong>{#if sectionOf.get(id)}<span class="p-small p-muted">{sectionOf.get(id)}</span>{/if}</div></div>
						<div class="marks" role="group" aria-label="Attendance for {name(id)}">
							<button type="button" class="present" class:on={present.has(id)} aria-pressed={present.has(id)} title="Mark present. Click again to clear." on:click={() => mark(id, 'present')}>Present</button>
							<button type="button" class="absent" class:on={absent.has(id)} aria-pressed={absent.has(id)} title="Mark not there. Click again to clear." on:click={() => mark(id, 'absent')}>Absent</button>
						</div>
					</li>
				{/each}
				{#each joined as id (id)}
					<li class="on">
						<div class="top"><span class="face in"><Avatar {id} name={name(id)} /></span><div class="who"><strong><Who {id} /></strong><span class="p-small p-muted">Not invited, joined</span></div></div>
						<div class="marks"><button type="button" class="present on" aria-pressed="true" title="Checked in. Click to undo." on:click={() => markEvent(event.id, id, null)}>Present</button></div>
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
	/* A square photo (initials until it loads) with a green tick once they are here. */
	.top { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.face { position: relative; flex: none; }
	.face :global(.p-avatar) { width: 40px; height: 40px; border-radius: 8px; font-size: 13px; }
	.face::after {
		content: '\f00c'; font: 900 9px/1 'Font Awesome 6 Free'; position: absolute; right: -2px; bottom: -2px; display: grid; place-items: center;
		width: 16px; height: 16px; border-radius: 50%; background: var(--p-ok); color: #fff; border: 2px solid var(--maia-canvas);
		transform: scale(0); transition: transform 180ms cubic-bezier(0.2, 0.9, 0.3, 1.3);
	}
	.face.in::after { transform: scale(1); }
	@media (prefers-reduced-motion: reduce) { .face::after { transition: none; } }

	/* Present or Absent, as on an AISF session. */
	.marks { display: flex; margin-top: auto; }
	.marks button {
		flex: 1; height: 28px; padding: 0 10px; font-size: 13px; color: var(--maia-muted); border: 1px solid var(--maia-border); margin-left: -1px;
		transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
	}
	.marks button:first-child { border-radius: 6px 0 0 6px; margin-left: 0; }
	.marks button:last-child { border-radius: 0 6px 6px 0; }
	.marks button:hover { background: var(--p-hover); color: var(--maia-ink); }
	.marks button.on { position: relative; color: #fff; font-weight: 600; }
	.marks .present.on { background: var(--p-ok); border-color: var(--p-ok); }
	.marks .absent.on { background: var(--p-bad); border-color: var(--p-bad); }
	:global(.dark) .marks button.on { color: #14121a; }
</style>
