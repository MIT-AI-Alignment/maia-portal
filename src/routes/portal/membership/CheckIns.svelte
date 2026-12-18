<script lang="ts">
	// The spring check-in's answers, for exec: one row per member it asks, with how they answered or that
	// they have not. While the form is a draft, only the example data has answers.
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, live } from '$lib/portal/store';
	import { shortDay } from '$lib/portal/format';
	import { STAYING, ticked } from '$lib/portal/portalForms';
	import { EXAMPLE_CHECK_INS, askedOf, type CheckIn } from '$lib/portal/springCheckIn';

	const LABEL: Record<string, string> = { Yes: 'Staying', 'Taking the semester off': 'Semester off', 'Leaving MAIA': 'Leaving' };
	const ORDER = [...STAYING, ''];

	$: answered = new Map<string, CheckIn>(($live ? [] : EXAMPLE_CHECK_INS).map(c => [c.personId, c]));
	$: everyone = askedOf($db.people).map(p => ({ person: p, check: answered.get(p.id) }));
	$: staying = (row: (typeof everyone)[number]) => row.check?.answers.staying ?? '';
	$: counts = ORDER.map(option => ({ option, n: everyone.filter(row => staying(row) === option).length }));

	let filter = 'all';
	$: rows = everyone
		.filter(row => filter === 'all' || staying(row) === (filter === 'none' ? '' : filter))
		.sort((a, b) => ORDER.indexOf(staying(a)) - ORDER.indexOf(staying(b)) || a.person.name.localeCompare(b.person.name));
	const plain = (answer = '') => ticked(answer).join(', ');
</script>

<section class="p-card">
	<header>
		<div class="tools">
			<Select bind:value={filter} label="Filter by answer" options={[{ value: 'all', label: 'Everyone asked' }, ...STAYING.map(value => ({ value, label: LABEL[value] })), { value: 'none', label: 'Not answered' }]} />
			<span class="p-small p-muted">{counts.filter(c => c.n).map(c => `${c.n} ${(c.option ? LABEL[c.option] : 'not answered').toLowerCase()}`).join(', ')}</span>
		</div>
		<a class="p-btn" href="/portal/forms/spring-check-in/" title="See the form as members will">Open the form</a>
	</header>
	{#if rows.length}
		<div class="p-table-wrap">
			<table class="p-table">
				<thead>
					<tr><th>Member</th><th>Spring</th><th>Cambridge</th><th>Section</th><th>AISF</th><th>Helping with</th><th>Working on</th><th>Answered</th></tr>
				</thead>
				<tbody>
					{#each rows as { person, check } (person.id)}
						{@const a = check?.answers ?? {}}
						<tr class:quiet={!check}>
							<td class="name"><Who id={person.id} /></td>
							<td>{#if check}<span class="p-tag">{LABEL[a.staying] ?? a.staying}</span>{:else}<span class="p-muted">Not answered</span>{/if}</td>
							<td>{a.campus ?? ''}</td>
							<td>{a.section ?? ''}</td>
							<td>{a.facilitate ?? ''}</td>
							<td class="fill" title={plain(a.projects)}>{plain(a.projects)}</td>
							<td class="fill" title={[a.now, a.help, a.why].filter(Boolean).join('\n\n')}>{a.now ?? a.why ?? ''}</td>
							<td class="p-muted p-num">{check ? shortDay(check.at) : ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<p class="p-empty">No one with that answer.</p>
	{/if}
</section>

<style>
	header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
	.tools { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; min-width: 0; }
	table { table-layout: fixed; }
	th, td { text-align: left; }
	th:nth-child(1) { width: 17%; }
	th:nth-child(2) { width: 13%; }
	th:nth-child(3), th:nth-child(5) { width: 10%; }
	th:nth-child(4) { width: 12%; }
	th:nth-child(8) { width: 10%; }
	td.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	tr.quiet td { color: var(--maia-muted); }
	@media (max-width: 860px) {
		table { min-width: 860px; }
	}
</style>
