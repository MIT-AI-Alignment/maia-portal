<script lang="ts">
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db } from '$lib/portal/store';
	import { currentWeek, type RegisterStatus } from '$lib/portal/model';
	import { WEEKS } from '$lib/portal/aisf';

	const MARKS: Record<RegisterStatus, [string, string]> = {
		present: ['✓', 'Attended'], makeup: ['✓', 'Make-up attended'], excused: ['○', 'Excused'], absent: ['–', 'Not marked']
	};
	const now = currentWeek();

	/** Set to show one cohort only, without the cohort picker. */
	export let cohort = '';
	/** With one cohort: the week being marked above, and how to switch to another week. */
	export let week = 0;
	export let pick: ((week: number) => void) | undefined = undefined;
	let cohortId = '';
	$: if (cohort) cohortId = cohort;
	let query = '';
	$: fellows = $db.people
		// Everyone leaves out the example cohort; pick it to see it.
		.filter(p => p.cohortId && (!cohortId || p.cohortId === cohortId))
		.filter(p => !query.trim() || `${p.name} ${p.course} ${p.year}`.toLowerCase().includes(query.trim().toLowerCase()))
		.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
	$: stars = new Set($db.standouts.map(s => `${s.personId}:${s.week}`));
	$: marks = new Map($db.register.map(r => [`${r.personId}:${r.week}`, r.status]));
	$: count = (week: number) => fellows.filter(f => ['present', 'makeup'].includes(marks.get(`${f.id}:${week}`) ?? '')).length;
</script>

<section class="p-card">
	<header>
		<div class="filters">
			<input class="p-input" type="search" bind:value={query} placeholder="Search name, course, year" aria-label="Search fellows" />
			{#if !cohort}<Select bind:value={cohortId} label="Cohort" options={[{ value: '', label: 'All cohorts' }, ...$db.cohorts.map(c => ({ value: c.id, label: c.id }))]} />{/if}
		</div>
		<span class="p-small p-muted">{fellows.length} people</span>
	</header>
	<p class="legend p-small p-muted"><span class="p-ok">✓</span> Attended <span class="makeup">✓</span> Make-up attended <span class="star">★</span> Standout <span class="excused">○</span> Excused</p>
	<div class="p-table-wrap">
		<table class="p-table">
			<thead>
				<tr><th>Name</th><th>Cohort</th>{#each WEEKS as n}<th class="center" class:now={n === now} class:open={n === week}>{#if pick}<button type="button" class="wk" title="Mark week {n} above" aria-pressed={n === week} on:click={() => pick?.(n)}>W{n}</button>{:else}W{n}{/if}</th>{/each}</tr>
			</thead>
			<tbody>
				{#each fellows as fellow (fellow.id)}
					<tr>
						<td class="who"><Who id={fellow.id} /><div class="p-small p-muted" title={fellow.course}>{[fellow.year, fellow.course].filter(Boolean).join(', ')}</div></td>
						<td><a class="p-link" href="?view=attendance&cohort={fellow.cohortId}" title="This cohort’s attendance">{fellow.cohortId}</a></td>
						{#each WEEKS as n}
							{@const value = marks.get(`${fellow.id}:${n}`)}
							{@const star = stars.has(`${fellow.id}:${n}`)}
							<td class="center {value ?? ''}" class:star class:now={n === now} class:open={n === week} title={star ? 'Standout' : value ? MARKS[value][1] : 'Not marked'}>{star ? '★' : value ? MARKS[value][0] : '–'}</td>
						{/each}
					</tr>
				{:else}
					<tr><td colspan={WEEKS.length + 2} class="p-muted">Nobody matches.</td></tr>
				{/each}
			</tbody>
			<tfoot>
				<tr><td colspan="2" class="p-muted">Attended</td>{#each WEEKS as n}<td class="center p-num p-muted" class:now={n === now} class:open={n === week}>{count(n)}</td>{/each}</tr>
			</tfoot>
		</table>
	</div>
</section>

<style>
	.filters { display: flex; flex-wrap: wrap; gap: 8px; }
	.filters input { width: 240px; }
	.filters select { width: auto; }
	.legend { margin: 0; padding: 8px 16px; border-bottom: 1px solid var(--maia-border); }
	.legend span { margin-left: 8px; }
	.legend span:first-child { margin-left: 0; }
	.now { background: color-mix(in srgb, var(--maia-accent) 7%, transparent); }
	.open { box-shadow: inset 1px 0 0 var(--maia-accent), inset -1px 0 0 var(--maia-accent); }
	.wk { font: inherit; color: var(--maia-muted); padding: 2px 4px; border-radius: 4px; }
	.wk:hover, .wk[aria-pressed='true'] { color: var(--maia-accent); }
	/* Fields of study are free text from the application; keep each fellow to two lines. */
	.who { max-width: 260px; }
	.who div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	td.center { color: var(--maia-muted); }
	td.present { color: var(--p-ok); }
	td.makeup, .makeup { color: var(--maia-accent); }
	td.excused, .excused { color: var(--p-warn); }
	td.star, .star { color: var(--p-warn); }
	tfoot td { padding: 8px 12px; border-top: 1px solid var(--maia-border); font-size: 12px; }
</style>
