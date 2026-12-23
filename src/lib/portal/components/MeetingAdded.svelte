<script lang="ts">
	// What the box for adding a member meeting turns into once it is saved: the sign-up link to share, and for a
	// meeting at the CIC the way to book a room.
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/stores';
	import { ROOM_HELP } from '../handbook';
	import { handbookOpen } from '../opening';
	import { ROOM_BOOKING, isExample, type PortalEvent } from '../model';
	import { rsvpHost } from '../events';
	import { day, time } from '../format';
	import { db, me, refresh } from '../store';

	export let meeting: PortalEvent;
	/** The portal is making its Luma page, which takes a few seconds. */
	export let luma: boolean;
	export let close: () => void;

	const EVERY = 2000;
	const PATIENCE = 40_000;

	$: url = $db.events.find(event => event.id === meeting.id)?.url;
	$: host = rsvpHost(url) || 'Sign-up';
	$: atOffice = !!meeting.sections?.some(section => section.place === 'office');
	let gone = false;
	let late = false;
	let copied = false;
	let done: HTMLButtonElement;
	let timer: ReturnType<typeof setTimeout>;

	onMount(() => {
		done.focus();
		const until = Date.now() + PATIENCE;
		const look = async () => {
			if (url) return;
			if (Date.now() > until) return void (late = true);
			await refresh();
			if (!gone) timer = setTimeout(look, EVERY);
		};
		if (luma) timer = setTimeout(look, EVERY);
	});
	onDestroy(() => {
		gone = true;
		clearTimeout(timer);
	});

	async function copy() {
		try {
			await navigator.clipboard.writeText(url!);
			copied = true;
		} catch {
			// The link is there to select by hand.
		}
	}
</script>

<p class="done" role="status"><i class="fa-solid fa-check" aria-hidden="true"></i>{meeting.title} is on the schedule</p>
<p class="p-muted">{day(meeting.start)}, {time(meeting.start)}{meeting.end ? ` – ${time(meeting.end)}` : ''}</p>

{#if $page.data.portal?.viewingAs && isExample($me?.id)}
	<p class="p-small">You added this as an example account, so only the example accounts see it. To add a real meeting, go back to your own account.</p>
{/if}

{#if url || luma}
	<div class="step" aria-live="polite">
		<h3>{host === 'Sign-up' && luma ? 'Luma' : host} link</h3>
		{#if url}
			<div class="row">
				<a class="link p-cut" href={url} target="_blank" rel="noopener">{url.replace(/^https:\/\//, '')}</a>
				<button type="button" class="p-btn small" on:click={copy}>{copied ? 'Copied' : 'Copy link'}</button>
			</div>
		{:else if late}
			<p class="p-muted">Luma is taking longer than usual. The link will be on the meeting once it is ready.</p>
		{:else}
			<p class="p-muted"><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Making the Luma page…</p>
		{/if}
	</div>
{/if}

{#if atOffice}
	<div class="step">
		<h3>Room at the CIC</h3>
		<div class="row">
			<a class="p-btn small primary" href={ROOM_BOOKING} target="_blank" rel="noopener">Book on Roomzilla</a>
			{#if handbookOpen($me)}<a class="help" href={ROOM_HELP} target="_blank" rel="noopener"><i class="fa-regular fa-circle-question" aria-hidden="true"></i>How do I book a Roomzilla?</a>{/if}
		</div>
	</div>
{/if}

<div class="go"><button bind:this={done} type="button" class="p-btn" on:click={close}>Done</button></div>

<style>
	p { margin: 0; }
	.done { font-size: 18px; color: var(--maia-ink); overflow-wrap: anywhere; }
	.done i { margin-right: 10px; color: var(--maia-accent); }
	.step { margin-top: 10px; padding: 12px 14px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); }
	h3 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
	.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
	.link { flex: 1 1 160px; min-width: 0; color: var(--maia-accent); }
	.help { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; color: var(--maia-muted); }
	.help:is(:hover, :focus-visible) { color: var(--maia-ink); }
	.go { display: flex; justify-content: flex-end; margin-top: 10px; }
</style>
