<script lang="ts">
	import { db, setDecision } from '$lib/portal/store';
	import { DECISIONS, type Decision } from '$lib/portal/model';
	import { shortDay } from '$lib/portal/format';

	let query = '';
	let filter = 'all';
	$: rows = $db.applications
		.filter(a => filter === 'all' || (filter === 'undecided' ? !a.decision : a.decision === filter))
		.filter(a => !query.trim() || `${a.name} ${a.course} ${a.year}`.toLowerCase().includes(query.trim().toLowerCase()))
		.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
	$: counts = [...DECISIONS.map(d => [d, $db.applications.filter(a => a.decision === d).length] as const),
		['Undecided', $db.applications.filter(a => !a.decision).length] as const];

	function change(id: string, event: Event) {
		setDecision(id, ((event.currentTarget as HTMLSelectElement).value || undefined) as Decision | undefined);
	}
</script>

<section class="p-card">
	<header>
		<div class="tools">
			<input class="p-input" type="search" bind:value={query} placeholder="Search name, course, year" aria-label="Search applications" />
			<select class="p-input" bind:value={filter} aria-label="Filter by decision">
				<option value="all">All decisions</option>
				<option value="undecided">Undecided</option>
				{#each DECISIONS as d}<option value={d}>{d}</option>{/each}
			</select>
		</div>
		<span class="p-small p-muted">{counts.map(([label, n]) => `${n} ${label.toLowerCase()}`).join(' · ')}</span>
	</header>
	<div class="p-table-wrap">
		<table class="p-table">
			<thead><tr><th>Applicant</th><th>Year</th><th>Course</th><th>Track</th><th>ML background</th><th>Submitted</th><th>Cohort</th><th>Final decision</th></tr></thead>
			<tbody>
				{#each rows as a (a.id)}
					<tr>
						<td>{a.name}<div class="p-small p-muted">{a.email}</div></td>
						<td>{a.year}</td>
						<td>{a.course}</td>
						<td>{a.track}</td>
						<td class="p-num">{a.mlBackground}/5</td>
						<td class="p-muted">{shortDay(a.submittedAt)}</td>
						<td>{a.cohortId ?? '–'}</td>
						<td>
							<select class="p-input decision" value={a.decision ?? ''} on:change={event => change(a.id, event)} aria-label="Decision for {a.name}">
								<option value="">Undecided</option>
								{#each DECISIONS as d}<option value={d}>{d}</option>{/each}
							</select>
						</td>
					</tr>
				{:else}
					<tr><td colspan="8" class="p-muted">No applications match.</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<style>
	.tools { display: flex; gap: 8px; flex-wrap: wrap; }
	.tools input { width: 240px; }
	.tools select { width: auto; }
	.decision { min-height: 30px; padding: 2px 8px; font-size: 13px; min-width: 130px; }
	header { flex-wrap: wrap; }
</style>
