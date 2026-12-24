<script lang="ts">
	// The reader's own AISF attendance, a card for each term they took part in, newest first. The latest term is session by session,
	// saying where and with whom when it was not their own cohort's. Earlier ones say which weeks they came to, where that was kept.
	import Who from '$lib/portal/components/Who.svelte';
	import { WEEK_TOPICS } from '$lib/portal/aisf';
	import { aisfTerms, shortTerm } from '$lib/portal/history';
	import { SITE } from '$lib/portal/site';
	import { db, me } from '$lib/portal/store';
	import { shortDay } from '$lib/portal/format';

	/** Leaves out the term that is running, for a page that shows it another way. */
	export let earlier = false;
	const STATUS = { present: 'Attended', makeup: 'Attended', excused: 'Absent', absent: 'Absent', unmarked: 'Not marked', upcoming: 'Upcoming' };
	const count = (came: number, held?: number) => (held ? `${came} of ${held} sessions` : `${came} session${came === 1 ? '' : 's'}`);
	$: own = $db.cohorts.find(c => c.id === $me?.cohortId);
	$: terms = aisfTerms($db, $me!).filter(term => !earlier || !term.rows);
</script>

{#each terms as term (term.term + term.what)}
	<section class="p-card">
		<header>
			<h2>{term.what === 'AISF fellow' ? 'Attendance' : term.what}, {shortTerm(term.term)}</h2>
			{#if term.came !== undefined}<span class="p-num">{count(term.came, term.held)}</span>{/if}
		</header>
		{#if term.rows}
			<ul class="p-list">
				{#each term.rows as row (row.week)}
					{@const came = row.status === 'present' || row.status === 'makeup'}
					{@const away = row.cohortId !== own?.id}
					<li class="session">
						<span class="week p-num">Week {row.week}</span>
						<span class="what">
							<a class="p-link" href="{SITE}/aisf/week{row.week}/" title="Open this week’s readings">{WEEK_TOPICS[row.week] ?? 'Readings'}</a>
							<span class="p-small p-muted">{[row.at && shortDay(row.at), away && `make-up with cohort ${row.cohortId}`].filter(Boolean).join(', ')}{#if away || row.ranBy.some(id => !own?.facilitatorIds.includes(id))}{#each row.ranBy as id, n (id)}{n ? ' and ' : ', run by '}<Who {id} />{/each}{/if}</span>
						</span>
						<span class="p-small" class:p-ok={came} class:p-muted={!came}>{STATUS[row.status]}</span>
					</li>
				{/each}
			</ul>
		{:else}
			<ul class="p-list">
				{#if term.cohort}<li class="p-row"><span class="p-muted">Cohort</span><span>{term.cohort}</span></li>{/if}
				{#if term.weeks.length}<li class="p-row"><span class="p-muted">Sessions attended</span><span class="p-num">{term.weeks.join(', ')}</span></li>{/if}
				{#if term.came === undefined}<li class="p-muted">{term.what === 'AISF facilitator' ? 'You facilitated this term.' : 'No attendance on record.'}</li>{/if}
			</ul>
		{/if}
	</section>
{/each}

<style>
	.session { display: grid; grid-template-columns: 60px minmax(0, 1fr) auto; gap: 12px; align-items: baseline; }
	.week { color: var(--maia-muted); font-size: 13.5px; }
	.what { display: flex; flex-direction: column; min-width: 0; }
	header { gap: 12px; }
	header span { white-space: nowrap; }
</style>
