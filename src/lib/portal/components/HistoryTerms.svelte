<script lang="ts">
	// What someone has done with MAIA: each term once, at the top right, beside each thing they did in it, with what
	// they were and how much they came to after its name. Used in an application (MaiaHistory) and on a profile
	// (FullHistory). A person's own history is HistoryView.
	import type { PastLine } from '../applicantPast';

	/** Lines of another `group` stand a little apart. */
	export let terms: { when: string; lines: (PastLine & { group?: number })[] }[];
	/** The role they held in each term. */
	export let roles: Record<string, string> = {};

	/** "Fellow, 6 sessions" as what they were and how much they came to. A count of sessions needs no "Attended". */
	const split = (note = '') => {
		const [, part, came] = note.match(/^(.*?)(?:^|, | )(\d+(?:\.\d+)?(?: of \d+)? (?:sessions?|weeks|days|h|this month)|\d+ of \d+|(?<=^|Attended )\d+)$/) ?? [];
		return came ? { part: part === 'Attended' ? (/[a-z]$/.test(came) ? '' : 'Attended ') : part && `${part}, `, came } : { part: note, came: '' };
	};
</script>

<div class="terms">
	{#each terms as term (term.when)}
		<div class="term">
			<span class="when">{#if roles[term.when]}<span class="role">{roles[term.when]}</span>{/if}{term.when || 'No date'}</span>
			<ul>
				{#each term.lines as line, i}
					{@const said = split(line.note)}
					<li class:apart={i > 0 && line.group !== term.lines[i - 1].group}>
						<span class="what">{line.what}</span>{#if line.note}{' '}<span class="note">{said.part}{#if said.came}<strong>{said.came}</strong>{/if}</span>{/if}{#if line.more}<span class="more">{line.more}</span>{/if}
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
	.role { margin-right: 8px; font-weight: 400; color: var(--maia-muted); }
	ul { list-style: none; margin: 0; padding: 0; }
	li { overflow-wrap: anywhere; }
	li + li { margin-top: 5px; }
	li.apart { margin-top: 12px; }
	/* The space is on the name, so a note that wraps starts at the left edge. */
	.what { margin-right: 5px; }
	.note { color: var(--maia-muted); }
	.note strong { white-space: nowrap; font-weight: 600; font-variant-numeric: tabular-nums; }
	.more { display: block; font-size: 12.5px; color: var(--maia-muted); }
</style>
