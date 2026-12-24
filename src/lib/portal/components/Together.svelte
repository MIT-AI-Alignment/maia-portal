<script lang="ts">
	// What you and the person whose profile is open have done together, term by term, with each session and event both of
	// you were at. Read when the profile opens. Nothing is shown when there is nothing on record. It comes last on the
	// panel, so nothing above it moves when it arrives.
	import { page } from '$app/stores';
	import Avatar from './Avatar.svelte';
	import { db, live, me } from '../store';
	import { shortDay } from '../format';
	import { rolesByTerm } from '../history';
	import { timesMet, together, type Shared } from '../together';
	import type { Person, PortalEvent } from '../model';

	export let person: Person;
	/** A long list starts with this many. */
	const FIRST = 8;
	let shared: Shared[] = [];
	let failed = false;
	let all: string[] = [];

	$: read(person.id);
	async function read(id: string) {
		shared = [];
		failed = false;
		all = [];
		if (!$live) { shared = together($db, $me?.id ?? '', id, ($page.data.calendar ?? []) as PortalEvent[]); return; }
		const response = await fetch(`/portal/api/together/${encodeURIComponent(id)}`).catch(() => null);
		const body = response?.ok ? ((await response.json().catch(() => null)) as { shared: Shared[] } | null) : null;
		// Another profile may have been opened in the meantime.
		if (id !== person.id) return;
		if (body) shared = body.shared;
		else failed = true;
	}
	$: terms = [...new Set(shared.map(line => line.when))];
	/** Each one's part in it, then how often both were there: "Theo led, 3 times". */
	const about = (line: Shared) => [line.note, timesMet(line) > 1 && `${timesMet(line)} ${line.what.startsWith('AISF cohort') ? 'sessions' : 'times'}`].filter(Boolean).join(', ');
	$: mine = $me ? rolesByTerm($db, $me) : {};
	$: theirs = rolesByTerm($db, person);
	/** What each was that term: "Both organizers", or "You: Exec, April: Organizer". */
	const were = (term: string, mine: Record<string, string>, theirs: Record<string, string>) =>
		mine[term] && mine[term] === theirs[term] ? `Both ${mine[term].toLowerCase()}${mine[term] === 'Exec' ? '' : 's'}`
			: [mine[term] && `You: ${mine[term]}`, theirs[term] && `${person.name.split(' ')[0]}: ${theirs[term]}`].filter(Boolean).join(', ');
	const keyOf = (line: Shared) => `${line.when}|${line.what}`;
</script>

{#if shared.length}
	<section class="shared">
		<header>
			<span class="pair"><Avatar id={$me?.id} name={$me?.name ?? ''} /><Avatar id={person.id} name={person.name} /></span>
			<h3>You and {person.name.split(' ')[0]}</h3>
		</header>
		<div class="terms">
			{#each terms as term (term)}
				<section class="term" aria-label={term}>
					<div class="head"><span>{were(term, mine, theirs)}</span><span class="when">{term}</span></div>
					<ul>
						{#each shared.filter(line => line.when === term) as line (keyOf(line))}
							{@const open = all.includes(keyOf(line)) || line.items.length <= FIRST}
							<li>
								<div class="what">{line.what}</div>
								{#if about(line)}<div class="note">{about(line)}</div>{/if}
								{#if line.weeks}<div class="note">{line.weeks}</div>{/if}
								{#if line.items.length}
									<ul class="items">
										{#each open ? line.items : line.items.slice(0, FIRST) as item}
											<li><span class="p-cut">{item.text}</span>{#if item.at}<time datetime={item.at}>{shortDay(item.at)}</time>{/if}</li>
										{/each}
									</ul>
									{#if !open}<button type="button" class="p-link more" on:click={() => (all = [...all, keyOf(line)])}>Show all {line.items.length}</button>{/if}
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>
	</section>
{:else if failed}
	<p class="p-small p-bad" role="alert">What you have done together could not be read. <button type="button" class="p-link" on:click={() => read(person.id)}>Try again</button></p>
{/if}

<style>
	/* The foot of the panel in purple, out to its edges (ProfileCard's padding), so that it is not read as more about them.
	   Its words stay in ink: purple words are links. */
	.shared {
		--ground: color-mix(in srgb, var(--maia-accent) 18%, var(--maia-canvas)); --rule: color-mix(in srgb, var(--maia-accent) 45%, transparent);
		--soft: color-mix(in srgb, var(--maia-ink) 74%, var(--ground)); --foot: calc(20px + var(--safe, 0px));
		margin: 18px -20px calc(-1 * var(--foot)); padding: 14px 20px var(--foot); background: var(--ground);
	}
	:global(.dark) .shared { --ground: color-mix(in srgb, var(--maia-accent) 28%, var(--maia-canvas)); }
	header { display: flex; align-items: center; gap: 10px; }
	h3 { margin: 0; font-size: 14px; }
	.pair { flex: none; display: inline-flex; }
	/* The first sits on top, as in Faces. */
	.pair > :global(.p-avatar) { z-index: 1; background: var(--maia-canvas); box-shadow: 0 0 0 2px var(--ground); }
	.pair > :global(.p-avatar + .p-avatar) { z-index: 0; margin-left: -4px; }
	p { margin: 12px 0 0; }
	ul { list-style: none; margin: 0; padding: 0; }
	.terms { font-size: 13.5px; line-height: 1.45; }
	/* The term is at the top right, above the dates, across from what each was in it. */
	.head { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 6px; color: var(--soft); }
	.term { padding: 11px 0; border-top: 1px solid var(--rule); }
	.term:first-child { border-top: 0; padding-top: 10px; }
	.term:last-child { padding-bottom: 0; }
	.when { flex: none; color: var(--maia-ink); font-weight: 600; font-variant-numeric: tabular-nums; }
	.term > ul > li + li { margin-top: 11px; }
	.what { font-weight: 600; overflow-wrap: anywhere; }
	.note { color: var(--soft); font-size: 12.5px; }
	/* Columns that may shrink, so a long title is cut and the dates stay inside the panel. */
	.items { margin-top: 4px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; font-size: 13px; }
	.items li { display: flex; justify-content: space-between; gap: 14px; color: var(--soft); }
	.items .p-cut { min-width: 0; color: color-mix(in srgb, var(--maia-ink) 90%, transparent); }
	time { flex: none; font-variant-numeric: tabular-nums; }
	.more { margin-top: 4px; font-size: 13px; color: var(--maia-ink); }
	@media (max-width: 640px) { .shared { --safe: env(safe-area-inset-bottom); } }
</style>
