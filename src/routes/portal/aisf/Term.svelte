<script lang="ts">
	// One cohort's feedback across the term: how it was rated week by week, and what its facilitators
	// wrote about fellows who stood out. Facilitators pick from their own cohorts; directors and exec from all.
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import LineChart from '$lib/portal/components/LineChart.svelte';
	import { db, me } from '$lib/portal/store';
	import { can, currentWeek, directsAisf } from '$lib/portal/model';
	import { WEEKS } from '$lib/portal/aisf';
	import { WEEKDAYS, clock } from '$lib/portal/format';

	export let cohortId: string;

	const average = (values: number[]) => (values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null);
	$: mine = $db.cohorts.filter(c => c.facilitatorIds.includes($me!.id));
	$: everyone = directsAisf($db, $me ?? undefined) || can($me!.role, 'approvals');
	$: choices = everyone ? $db.cohorts : mine;
	$: if (choices.length && !choices.some(c => c.id === cohortId)) cohortId = (mine[0] ?? choices[0]).id;
	$: fellows = new Set($db.people.filter(p => p.cohortId === cohortId).map(p => p.id));
	$: held = WEEKS.filter(week => week <= currentWeek());
	$: rated = held.map(week => {
		const forms = $db.forms.filter(f => f.cohortId === cohortId && f.week === week);
		return {
			week, forms: forms.length,
			content: average(forms.map(f => f.readings).filter(Boolean)),
			// Discussion quality and session enjoyment, averaged for each response.
			facilitation: average(forms.map(f => average([f.facilitation, f.session].filter(Boolean)) ?? 0).filter(Boolean))
		};
	});
	$: notes = $db.standouts.filter(s => fellows.has(s.personId)).sort((a, b) => a.week - b.week);
</script>

<div class="p-stack">
	<div class="pick">
		<Select bind:value={cohortId} label="Cohort" options={choices.map(c => ({ value: c.id, label: `${c.id}, ${WEEKDAYS[c.day]} ${clock(c.time)}${mine.includes(c) ? ', yours' : ''}` }))} />
	</div>

	{#if choices.length}
		<section class="p-card">
			<header><h2>Ratings by week</h2><span class="p-small p-muted">Average, out of 7</span></header>
			{#if rated.some(row => row.forms)}
				<div class="p-pad">
					<LineChart
						height={200} min={1} max={7} format={value => value.toFixed(1)} labels={rated.map(row => `W${row.week}`)}
						series={[{ name: 'Facilitation', values: rated.map(row => row.facilitation) }, { name: 'Content', values: rated.map(row => row.content) }]}
					/>
				</div>
				<div class="p-table-wrap">
					<table class="p-table">
						<thead><tr><th></th>{#each rated as row}<th>W{row.week}</th>{/each}</tr></thead>
						<tbody>
							<tr><td title="How informative fellows found the readings">Content</td>{#each rated as row}<td class="p-num">{row.content?.toFixed(1) ?? ''}</td>{/each}</tr>
							<tr><td title="Discussion quality and session enjoyment, averaged for each response">Facilitation</td>{#each rated as row}<td class="p-num">{row.facilitation?.toFixed(1) ?? ''}</td>{/each}</tr>
							<tr><td>Forms</td>{#each rated as row}<td class="p-num p-muted">{row.forms}</td>{/each}</tr>
						</tbody>
					</table>
				</div>
			{:else}
				<p class="p-empty">No weekly forms yet.</p>
			{/if}
		</section>
	{/if}

	<section class="p-card">
		<header><h2>Standouts</h2><span class="p-small p-muted">{notes.length}</span></header>
		{#if notes.length}
			<ul class="p-list">
				{#each notes as note (`${note.personId}:${note.week}`)}
					<li>
						<span class="p-small p-muted">Week {note.week}</span>
						<strong><Who id={note.personId} /></strong>
						{#if note.note}<span>{note.note}</span>{/if}
						<span class="p-small p-muted">marked by <Who id={note.by} fallback="a facilitator" /></span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="p-empty">Nobody in this cohort has been marked as standing out.</p>
		{/if}
	</section>
</div>

<style>
	.pick { display: flex; }
	h2 { font-size: 16px; }
	.p-list li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
	td:first-child { white-space: nowrap; }
</style>
