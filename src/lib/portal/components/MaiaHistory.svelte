<script lang="ts">
	// An applicant's history with MAIA: each term once, then each thing they did in it, with what they were and how
	// much they came to on the right. Read afresh when shown; until then it shows what the application carries.
	import { db } from '../store';
	import { applicantHistory } from '../applicantHistory';
	import { pastRead, readPast } from '../pastRead';
	import type { PastLine } from '../applicantPast';

	export let application: string;
	export let personId: string | undefined = undefined;
	export let past: PastLine[] = [];

	$: readPast(application);
	$: read = $pastRead[application];
	$: terms = applicantHistory($db, personId, read?.past ?? past);
	/** "Fellow, 6 sessions" as what they were and how much they came to. A count of sessions needs no "Attended". */
	const split = (note = '') => {
		const [, part, came] = note.match(/^(.*?),? ?(\d+(?: of \d+)?(?: (?:sessions?|weeks))?)$/) ?? [];
		return came ? { part: part !== 'Attended' ? `${part}, ` : /[a-z]$/.test(came) ? '' : 'Attended ', came } : { part: note, came: '' };
	};
</script>

{#if terms.length}
	<div class="terms">
		{#each terms as term (term.when)}
			<span class="when">{term.when || 'No date'}</span>
			<ul>
				{#each term.lines as line}
					{@const said = split(line.note)}
					<li><span>{line.what}</span><span class="note">{said.part}{#if said.came}<strong>{said.came}</strong>{/if}</span></li>
				{/each}
			</ul>
		{/each}
	</div>
{:else if read?.state === 'failed'}<p class="p-small p-bad" role="alert">Their history could not be read. <button type="button" class="p-link" on:click={() => readPast(application)}>Try again</button></p>
{:else if read?.state === 'done'}<p class="p-small p-muted">Nothing on record before this application.</p>
{:else}<p class="p-small p-muted" role="status">Loading history</p>{/if}

<style>
	.terms { display: grid; grid-template-columns: 46px minmax(0, 1fr); font-size: 13.5px; }
	.when, ul { padding: 8px 0; border-top: 1px solid var(--maia-border); }
	.terms > :nth-child(-n + 2) { border-top: 0; }
	.when { color: var(--maia-muted); font-variant-numeric: tabular-nums; }
	ul { list-style: none; margin: 0; display: grid; gap: 5px; }
	/* A long status wraps on its side instead of squeezing it. */
	li { display: flex; justify-content: space-between; gap: 14px; }
	li > span:first-child { flex: 1 1 40%; min-width: 0; overflow-wrap: anywhere; }
	.note { flex: 0 1 auto; max-width: 60%; text-align: right; color: var(--maia-muted); }
	.note strong { white-space: nowrap; font-weight: 600; color: var(--maia-ink); font-variant-numeric: tabular-nums; }
	p { margin: 6px 0 0; }
</style>
