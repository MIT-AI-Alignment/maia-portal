<script lang="ts">
	// What someone has done with MAIA: each term once, at the top right, beside each thing they did in it, with what
	// they were and how much they came to after its name. Used in an application (MaiaHistory), on a profile (FullHistory)
	// and for a person's own history (HistoryView), where a line with more behind it opens in place to show it.
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import type { PastLine } from '../applicantPast';

	/** A line with an `id` that `opens` is a button, and the default slot is what it opens. Lines of another `group` stand a little apart.
	 * `photos` is where an event's photos are. */
	export let terms: { when: string; lines: (PastLine & { id?: string; opens?: boolean; group?: number; photos?: string })[] }[];
	/** The size of the page's own text, where the list is the page and not a panel. */
	export let large = false;

	/** "Fellow, 6 sessions" as what they were and how much they came to. A count of sessions needs no "Attended". */
	const split = (note = '') => {
		const [, part, came] = note.match(/^(.*?)(?:^|, | )(\d+(?:\.\d+)?(?: of \d+)? (?:sessions?|weeks|days|h|this month)|\d+ of \d+|(?<=^|Attended )\d+)$/) ?? [];
		return came ? { part: part === 'Attended' ? (/[a-z]$/.test(came) ? '' : 'Attended ') : part && `${part}, `, came } : { part: note, came: '' };
	};
	let open: string[] = [];
	const toggle = (id: string) => (open = open.includes(id) ? open.filter(item => item !== id) : [...open, id]);
	const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<div class="terms" class:large>
	{#each terms as term (term.when)}
		<div class="term">
			<span class="when">{term.when || 'No date'}</span>
			<ul>
				{#each term.lines as line, i}
					{@const said = split(line.note)}
					{@const shown = !!line.id && open.includes(line.id)}
					<li class:apart={i > 0 && line.group !== term.lines[i - 1].group}>
						{#if line.opens && line.id}<button type="button" class="what" aria-expanded={shown} on:click={() => toggle(line.id ?? '')}>{line.what}</button>{:else}<span class="what">{line.what}</span>{/if}{#if line.note}{' '}<span class="note">{said.part}{#if said.came}<strong>{said.came}</strong>{/if}</span>{/if}{#if line.photos}{' '}<a class="p-link photos" href={line.photos} target="_blank" rel="noopener">Photos</a>{/if}{#if line.more}<span class="more">{line.more}</span>{/if}
						{#if shown}<div class="detail" transition:slide={{ duration: calm ? 0 : 220, easing: cubicOut }}><slot {line} /></div>{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/each}
</div>

<style>
	/* The term is at the top right of what was done in it, as in Together.svelte. */
	.terms { font-size: 13.5px; line-height: 1.45; }
	.term { padding: 9px 0; border-top: 1px solid var(--maia-border); }
	.term:first-child { border-top: 0; }
	.when { float: right; margin-left: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
	ul { list-style: none; margin: 0; padding: 0; }
	li { overflow-wrap: anywhere; }
	li + li { margin-top: 5px; }
	li.apart { margin-top: 12px; }
	/* The space is on the name, so a note that wraps starts at the left edge. */
	.what { margin-right: 5px; }
	button.what { display: inline; padding: 0; font: inherit; text-align: left; color: var(--maia-accent); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; text-decoration-color: color-mix(in srgb, var(--maia-accent) 35%, transparent); transition: text-decoration-color 140ms ease; }
	button.what:hover, button.what[aria-expanded='true'] { text-decoration-color: var(--maia-accent); }
	.note { color: var(--maia-muted); }
	.note strong { white-space: nowrap; font-weight: 600; font-variant-numeric: tabular-nums; }
	.note:has(+ .photos) { margin-right: 8px; }
	.more { display: block; font-size: 12.5px; color: var(--maia-muted); }
	.detail { clear: right; }
	.large { font-size: 15px; }
	.large .term { padding: 14px 0; }
	.large li + li { margin-top: 7px; }
	.large li.apart { margin-top: 16px; }
	.large .more { font-size: 13.5px; }
</style>
