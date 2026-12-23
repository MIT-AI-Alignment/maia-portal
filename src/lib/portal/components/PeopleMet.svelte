<script lang="ts">
	// The people you have been at the same sessions and events with, on the History tab of the Account page. A name opens
	// their profile, which ends with each of those sessions and events (Together.svelte).
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { db, live, me, peopleById } from '../store';
	import { everyoneMet, type Met } from '../together';
	import type { PortalEvent } from '../model';
	import Avatar from './Avatar.svelte';
	import Who from './Who.svelte';

	const FIRST = 6;
	let met: Met[] = [];
	let state: 'reading' | 'done' | 'failed' = 'reading';
	let all = false;

	async function read() {
		state = 'reading';
		if (!$live) { met = everyoneMet($db, $me?.id ?? '', ($page.data.calendar ?? []) as PortalEvent[]); state = 'done'; return; }
		const response = await fetch('/portal/api/together').catch(() => null);
		const body = response?.ok ? ((await response.json().catch(() => null)) as { met: Met[] } | null) : null;
		met = body?.met ?? [];
		state = body ? 'done' : 'failed';
	}
	onMount(read);
	$: known = met.filter(one => $peopleById.has(one.id));
</script>

{#if state === 'failed'}
	<p class="p-small p-bad" role="alert">Your history with people could not be read. <button type="button" class="p-link" on:click={read}>Try again</button></p>
{:else if known.length}
	<section class="p-card">
		<h2>History with people</h2>
		<ul>
			{#each all ? known : known.slice(0, FIRST) as one (one.id)}
				<li>
					<Avatar id={one.id} name={$peopleById.get(one.id)?.name ?? ''} />
					<span class="who"><Who id={one.id} /><span class="what p-cut">{one.what.join(', ')}</span></span>
					<span class="times">{#if one.times}<strong>{one.times === 1 ? 'Once' : `${one.times} times`}</strong>{/if}<span>{one.terms.join(', ')}</span></span>
				</li>
			{/each}
		</ul>
		{#if known.length > FIRST}<button type="button" class="p-btn small" aria-expanded={all} on:click={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${known.length}`}</button>{/if}
	</section>
{/if}

<style>
	section { margin-bottom: 24px; padding: 14px 16px 16px; }
	h2 { margin: 0 0 6px; font-size: 15px; font-weight: 600; }
	ul { list-style: none; margin: 0 0 10px; padding: 0; }
	ul:last-child { margin: 0; }
	li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--maia-border); }
	li:first-child { border-top: 0; }
	li > :global(.p-avatar) { flex: none; width: 30px; height: 30px; font-size: 11.5px; }
	.who { flex: 1; min-width: 0; font-size: 14.5px; }
	.what, .times { font-size: 13px; color: var(--maia-muted); }
	.times { flex: none; max-width: 45%; text-align: right; font-variant-numeric: tabular-nums; }
	.times > * { display: block; }
	.times strong { font-weight: 600; font-size: 13.5px; color: var(--maia-ink); }
</style>
