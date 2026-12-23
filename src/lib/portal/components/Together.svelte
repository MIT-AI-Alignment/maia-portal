<script lang="ts">
	// What you and the person whose profile is open have done together, term by term, with each session and event both of
	// you were at. Read when the profile opens. Nothing is shown when there is nothing on record. It comes last on the
	// panel, so nothing above it moves when it arrives.
	import { page } from '$app/stores';
	import { db, live, me } from '../store';
	import { shortDay } from '../format';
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
	const keyOf = (line: Shared) => `${line.when}|${line.what}`;
</script>

{#if shared.length}
	<section class="shared">
		<h3>You and {person.name.split(' ')[0]}</h3>
		<div class="terms">
			{#each terms as term (term)}
				<section class="term" aria-label={term}>
					<span class="when">{term}</span>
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
	.shared { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--maia-border); }
	h3 { margin: 0 0 2px; font-size: 14px; }
	p { margin: 12px 0 0; }
	ul { list-style: none; margin: 0; padding: 0; }
	.terms { font-size: 13.5px; line-height: 1.45; }
	/* The term is at the top right, above the dates, and only the first name gives way to it. */
	.term { padding: 11px 0; border-top: 1px solid var(--maia-border); }
	.term:first-child { border-top: 0; padding-top: 8px; }
	.term:last-child { padding-bottom: 0; }
	.when { float: right; margin-left: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
	.term > ul > li + li { margin-top: 11px; }
	.what { font-weight: 600; overflow-wrap: anywhere; }
	.note { color: var(--maia-muted); font-size: 12.5px; }
	/* Columns that may shrink, so a long title is cut and the dates stay inside the panel. */
	.items { margin-top: 4px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; font-size: 13px; }
	.items li { display: flex; justify-content: space-between; gap: 14px; color: var(--maia-muted); }
	.items .p-cut { min-width: 0; color: color-mix(in srgb, var(--maia-ink) 82%, transparent); }
	time { flex: none; font-variant-numeric: tabular-nums; }
	.more { margin-top: 4px; font-size: 13px; }
</style>
