<script lang="ts">
	// What someone has done with MAIA: each term once, at the top right, beside each thing they did in it, with what
	// they were and how much they came to after its name. Used in an application (MaiaHistory) and on a profile (FullHistory).
	import type { PastLine } from '../applicantPast';

	export let terms: { when: string; lines: PastLine[] }[];
	/** "Fellow, 6 sessions" as what they were and how much they came to. A count of sessions needs no "Attended". */
	const split = (note = '') => {
		const [, part, came] = note.match(/^(.*?),? ?(\d+(?: of \d+)?(?: (?:sessions?|weeks))?)$/) ?? [];
		return came ? { part: part !== 'Attended' ? `${part}, ` : /[a-z]$/.test(came) ? '' : 'Attended ', came } : { part: note, came: '' };
	};
</script>

<div class="terms">
	{#each terms as term (term.when)}
		<div class="term">
			<span class="when">{term.when || 'No date'}</span>
			<ul>
				{#each term.lines as line}
					{@const said = split(line.note)}
					<li><span class="what">{line.what}</span>{#if line.note}{' '}<span class="note">{said.part}{#if said.came}<strong>{said.came}</strong>{/if}</span>{/if}{#if line.more}<span class="more">{line.more}</span>{/if}</li>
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
	/* The space is on the name, so a note that wraps starts at the left edge. */
	.what { margin-right: 5px; }
	.note { color: var(--maia-muted); }
	.note strong { white-space: nowrap; font-weight: 600; font-variant-numeric: tabular-nums; }
	.more { display: block; font-size: 12.5px; color: var(--maia-muted); }
</style>
