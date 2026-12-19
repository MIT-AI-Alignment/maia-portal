<script lang="ts">
	// The spring check-in's answers, for exec: one row per member or past member (affiliate) it asks, with how
	// they answered or that they have not. Exec make an affiliate who is staying a member again, and an active
	// member who is leaving an affiliate. While the form is a draft, only the example data has answers.
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import { db, live, me, setStanding } from '$lib/portal/store';
	import { can, standing } from '$lib/portal/model';
	import { shortDay } from '$lib/portal/format';
	import { STAYING, ticked } from '$lib/portal/portalForms';
	import { EXAMPLE_CHECK_INS, askedOf, standingAfter, type CheckIn } from '$lib/portal/springCheckIn';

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
	$: canSet = can($me?.role, 'roles');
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
					<tr><th>Member</th><th>Now</th><th>Spring</th><th>Cambridge</th><th>Section</th><th>AISF</th><th>Helping with</th><th>Working on</th><th>Answered</th>{#if canSet}<th></th>{/if}</tr>
				</thead>
				<tbody>
					{#each rows as { person, check } (person.id)}
						{@const a = check?.answers ?? {}}
						{@const next = check && person.id !== $me?.id ? standingAfter(person, a) : undefined}
						<tr class:quiet={!check}>
							<td class="name"><Who id={person.id} /></td>
							<td><RoleTag role={person.role} standing={standing(person)} /></td>
							<td>{#if check}<span class="p-tag">{LABEL[a.staying] ?? a.staying}</span>{:else}<span class="p-muted">Not answered</span>{/if}</td>
							<td>{a.campus ?? ''}</td>
							<td>{a.section ?? ''}</td>
							<td>{a.facilitate ?? ''}</td>
							<td class="fill" title={plain(a.projects)}>{plain(a.projects)}</td>
							<td class="fill" title={[a.now, a.help, a.why].filter(Boolean).join('\n\n')}>{a.now ?? a.why ?? ''}</td>
							<td class="p-muted p-num">{check ? shortDay(check.at) : ''}</td>
							{#if canSet}
								<td class="act">
									{#if next === 'active'}<button type="button" class="p-btn small" title="Make {person.name} a member again" on:click={() => setStanding(person.id, 'active')}>Make member</button>
									{:else if next === 'inactive'}<button type="button" class="p-btn small" title="Mark {person.name} as an affiliate this spring" on:click={() => setStanding(person.id, 'inactive')}>Make affiliate</button>{/if}
								</td>
							{/if}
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
	th:nth-child(1) { width: 13%; }
	th:nth-child(2), th:nth-child(3) { width: 10%; }
	th:nth-child(4), th:nth-child(6) { width: 8%; }
	th:nth-child(5) { width: 10%; }
	th:nth-child(9) { width: 10%; }
	th:nth-child(10) { width: 13%; }
	td.act { text-align: right; white-space: nowrap; }
	td.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	tr.quiet td { color: var(--maia-muted); }
	@media (max-width: 860px) {
		table { min-width: 980px; }
	}
</style>
