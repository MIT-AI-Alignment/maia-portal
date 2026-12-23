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
	const keyOf = (line: Shared) => `${line.when}|${line.what}`;
</script>

{#if shared.length}
	<section>
		<h3>You and {person.name.split(' ')[0]}</h3>
		<div class="terms">
			{#each terms as term (term)}
				<span class="when">{term}</span>
				<ul>
					{#each shared.filter(line => line.when === term) as line (keyOf(line))}
						{@const open = all.includes(keyOf(line)) || line.items.length <= FIRST}
						<li>
							<div class="what"><span>{line.what}</span>{#if timesMet(line) > 1}<strong>{timesMet(line)} {line.what.startsWith('AISF cohort') ? 'sessions' : 'times'}</strong>{/if}</div>
							{#if line.note}<div class="note">{line.note}</div>{/if}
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
			{/each}
		</div>
	</section>
{:else if failed}
	<p class="p-small p-bad" role="alert">What you have done together could not be read. <button type="button" class="p-link" on:click={() => read(person.id)}>Try again</button></p>
{/if}

<style>
	section { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--maia-border); }
	h3 { margin: 0 0 2px; font-size: 14px; }
	p { margin: 12px 0 0; }
	ul { list-style: none; margin: 0; padding: 0; }
	.terms { display: grid; grid-template-columns: 46px minmax(0, 1fr); font-size: 13.5px; }
	.when, .terms > ul { padding: 8px 0; border-top: 1px solid var(--maia-border); }
	.terms > :nth-child(-n + 2) { border-top: 0; }
	.when { display: grid; align-content: center; color: var(--maia-muted); font-variant-numeric: tabular-nums; }
	/* Columns that may shrink, so a long title is cut and the dates stay inside the panel. */
	.terms > ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
	.what { display: flex; justify-content: space-between; gap: 14px; }
	.what span { min-width: 0; overflow-wrap: anywhere; }
	.what strong { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
	.note { color: var(--maia-muted); font-size: 12.5px; }
	.items { margin-top: 4px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; font-size: 13px; }
	.items li { display: flex; justify-content: space-between; gap: 14px; color: var(--maia-muted); }
	.items .p-cut { min-width: 0; color: color-mix(in srgb, var(--maia-ink) 82%, transparent); }
	time { flex: none; font-variant-numeric: tabular-nums; }
	.more { margin-top: 4px; font-size: 13px; }
</style>
