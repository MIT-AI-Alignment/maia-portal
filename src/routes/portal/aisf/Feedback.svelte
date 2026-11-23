<script lang="ts">
	import { db } from '$lib/portal/store';
	import { TERM } from '$lib/portal/model';

	// Ratings are shown only as means over at least this many responses, so no
	// single fellow's answers can be read off the table.
	const MINIMUM = 3;
	const weeks = Array.from({ length: TERM.weeks }, (_, index) => index + 1);
	const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

	$: rows = weeks.map(week => {
		const forms = $db.forms.filter(f => f.week === week);
		const enough = forms.length >= MINIMUM;
		return {
			week, count: forms.length, enough,
			session: enough ? average(forms.map(f => f.session)) : 0,
			readings: enough ? average(forms.map(f => f.readings)) : 0,
			facilitation: enough ? average(forms.map(f => f.facilitation)) : 0
		};
	});
	$: byCohort = $db.cohorts.map(cohort => {
		const forms = $db.forms.filter(f => f.cohortId === cohort.id);
		const fellows = $db.people.filter(p => p.cohortId === cohort.id).length;
		return { cohort, count: forms.length, fellows, session: forms.length >= MINIMUM ? average(forms.map(f => f.session)) : undefined };
	});
	$: fellowCount = $db.people.filter(p => p.cohortId).length;
</script>

<div class="p-grid two">
	<section class="p-card">
		<header><h2>Ratings by week</h2><span class="p-small p-muted">Mean, 1–7</span></header>
		<div class="p-table-wrap">
			<table class="p-table">
				<thead><tr><th>Week</th><th>Forms</th><th>Session</th><th>Readings</th><th>Facilitation</th></tr></thead>
				<tbody>
					{#each rows as row}
						<tr>
							<td class="p-num">{row.week}</td>
							<td class="p-num">{row.count}<span class="p-muted">/{fellowCount}</span></td>
							{#if row.enough}
								{#each [row.session, row.readings, row.facilitation] as value}
									<td><span class="bar" style="width: {(value / 7) * 64}px"></span><span class="p-num">{value.toFixed(1)}</span></td>
								{/each}
							{:else}
								<td colspan="3" class="p-muted p-small">{row.count ? `Fewer than ${MINIMUM} responses` : 'No responses yet'}</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section class="p-card">
		<header><h2>By cohort</h2><span class="p-small p-muted">All weeks</span></header>
		<div class="p-table-wrap">
			<table class="p-table">
				<thead><tr><th>Cohort</th><th>Fellows</th><th>Forms</th><th>Session</th></tr></thead>
				<tbody>
					{#each byCohort as row}
						<tr>
							<td>{row.cohort.id}</td>
							<td class="p-num">{row.fellows}</td>
							<td class="p-num">{row.count}</td>
							<td class="p-num">{row.session === undefined ? '–' : row.session.toFixed(1)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="p-pad p-small p-muted">Written answers are not shown here. Means appear once a week or cohort has {MINIMUM} or more responses.</p>
	</section>
</div>

<style>
	.bar { display: inline-block; height: 6px; margin-right: 8px; background: var(--maia-accent); border-radius: 1px; vertical-align: middle; }
</style>
