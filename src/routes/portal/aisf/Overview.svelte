<script lang="ts">
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, peopleById } from '$lib/portal/store';
	import { currentWeek } from '$lib/portal/model';
	import { WEEKS, attended, movement, sessionOf, weekLabel } from '$lib/portal/aisf';
	import { shortDay, time } from '$lib/portal/format';

	export let open: (cohortId: string, week: number) => void;

	let week = currentWeek();
	$: rows = $db.cohorts
		.map(cohort => {
			const session = sessionOf($db, cohort.id, week);
			const regular = $db.people.filter(p => p.cohortId === cohort.id).length;
			const { joining, elsewhere } = movement($db, cohort.id, week);
			return {
				cohort, session, regular, joining: joining.length, elsewhere: elsewhere.length,
				expected: regular + joining.length - elsewhere.length, actual: attended($db, cohort.id, week).size
			};
		})
		.sort((a, b) => a.session.start.localeCompare(b.session.start));
	// Totals leave out the example cohort.
	$: total = (key: 'regular' | 'joining' | 'elsewhere' | 'expected' | 'actual') => rows.reduce((sum, row) => sum + row[key], 0);
</script>

<section class="p-card">
	<header>
		<Select bind:value={week} label="Week" options={WEEKS.map(n => ({ value: n, label: weekLabel(n) }))} />
		<span class="p-small p-muted">{rows.length} sessions</span>
	</header>
	<div class="p-table-wrap">
		<table class="p-table">
			<thead>
				<tr>
					<th>Session</th><th class="l">Facilitators</th><th>Room</th>
					<th class="n">Regular</th><th class="n">Joining</th><th class="n">Elsewhere</th><th class="n">Expected</th><th class="n">Attended</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.cohort.id)}
					<tr>
						<td>
							<button title="Open this cohort’s session for the week" type="button" class="p-link cohort" on:click={() => open(row.cohort.id, week)}>{row.cohort.id}</button>
							<div class="p-small p-muted">{shortDay(row.session.start)}, {time(row.session.start)}</div>
						</td>
						<td class="l">{#each row.cohort.facilitatorIds as id}<div><Who {id} /></div>{/each}</td>
						<td>{row.cohort.room}</td>
						<td class="n p-num">{row.regular}</td>
						<td class="n p-num" class:p-ok={row.joining}>{row.joining ? `+${row.joining}` : 0}</td>
						<td class="n p-num" class:p-bad={row.elsewhere}>{row.elsewhere ? `−${row.elsewhere}` : 0}</td>
						<td class="n p-num"><strong>{row.expected}</strong></td>
						<td class="n p-num">{row.actual}</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr>
					<td colspan="3">Total</td>
					<td class="n p-num">{total('regular')}</td><td class="n p-num">+{total('joining')}</td><td class="n p-num">−{total('elsewhere')}</td>
					<td class="n p-num">{total('expected')}</td><td class="n p-num">{total('actual')}</td>
				</tr>
			</tfoot>
		</table>
	</div>
	<p class="p-pad p-small p-muted note">
		Joining and Elsewhere are make-ups arranged for the week. Attended counts fellows marked present plus weekly forms naming the session.
	</p>
</section>

<style>
	.week { width: auto; }
	.n { text-align: right; }
	.cohort { font-weight: 650; }
	strong { font-weight: 650; }
	tfoot td { padding: 8px 12px; border-top: 1px solid var(--maia-border); font-weight: 600; }
	.note { border-top: 1px solid var(--maia-border); margin: 0; }
</style>
