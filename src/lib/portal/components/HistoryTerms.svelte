<script lang="ts">
	// What someone has done with MAIA: each term once, then each thing they did in it, with what they were and how
	// much they came to on the right. Used in an application (MaiaHistory) and on a profile (FullHistory).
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
		<span class="when">{term.when || 'No date'}</span>
		<ul>
			{#each term.lines as line}
				{@const said = split(line.note)}
				<li><span>{line.what}{#if line.more}<span class="more">{line.more}</span>{/if}</span><span class="note">{said.part}{#if said.came}<strong>{said.came}</strong>{/if}</span></li>
			{/each}
		</ul>
	{/each}
</div>

<style>
	.terms { display: grid; grid-template-columns: 46px minmax(0, 1fr); font-size: 13.5px; }
	.when, ul { padding: 8px 0; border-top: 1px solid var(--maia-border); }
	.terms > :nth-child(-n + 2) { border-top: 0; }
	.when { display: grid; align-content: center; color: var(--maia-muted); font-variant-numeric: tabular-nums; }
	ul { list-style: none; margin: 0; display: grid; gap: 5px; }
	/* A long status wraps on its side instead of squeezing it. */
	li { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
	li > span:first-child { flex: 1 1 40%; min-width: 0; overflow-wrap: anywhere; }
	.note { flex: 0 1 auto; max-width: 60%; text-align: right; color: var(--maia-muted); }
	.note strong { white-space: nowrap; font-weight: 600; color: var(--maia-ink); font-variant-numeric: tabular-nums; }
	.more { display: block; font-size: 12.5px; color: var(--maia-muted); }
</style>
