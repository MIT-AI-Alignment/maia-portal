<script lang="ts">
	import { db, me, peopleById, setRegister } from '$lib/portal/store';
	import { TERM, currentWeek, type RegisterStatus } from '$lib/portal/model';
	import { WEEKDAYS, clock } from '$lib/portal/format';

	const OPTIONS: [RegisterStatus, string][] = [['present', 'P'], ['makeup', 'M'], ['excused', 'E'], ['absent', 'A']];
	const weeks = Array.from({ length: TERM.weeks }, (_, index) => index + 1);
	const week = currentWeek();

	$: mine = $db.cohorts.filter(c => c.facilitatorIds.includes($me!.id));
	let cohortId = '';
	$: if (!cohortId) cohortId = (mine[0] ?? $db.cohorts[0]).id;
	$: cohort = $db.cohorts.find(c => c.id === cohortId)!;
	$: fellows = $db.people.filter(p => p.cohortId === cohortId).sort((a, b) => a.name.localeCompare(b.name));
	$: status = (personId: string, n: number) => $db.register.find(r => r.personId === personId && r.week === n)?.status ?? '';
	$: hasForm = (personId: string, n: number) => $db.forms.some(f => f.personId === personId && f.week === n);
	$: presentCount = (n: number) => fellows.filter(f => ['present', 'makeup'].includes(status(f.id, n))).length;

	function change(personId: string, n: number, event: Event) {
		setRegister(personId, n, ((event.currentTarget as HTMLSelectElement).value || null) as RegisterStatus | null);
	}
</script>

<section class="p-card">
	<header>
		<label class="p-row pick">
			<span class="p-label">Cohort</span>
			<select class="p-input" bind:value={cohortId}>
				{#each $db.cohorts as c}
					<option value={c.id}>{c.id} · {WEEKDAYS[c.day]} {clock(c.time)}{mine.includes(c) ? ' · yours' : ''}</option>
				{/each}
			</select>
		</label>
		<span class="p-small p-muted">{cohort.room} · {cohort.facilitatorIds.map(id => $peopleById.get(id)?.name).join(', ')}</span>
	</header>
	<div class="p-table-wrap">
		<table class="p-table">
			<thead>
				<tr><th>Fellow</th>{#each weeks as n}<th class="center" class:now={n === week}>W{n}</th>{/each}</tr>
			</thead>
			<tbody>
				{#each fellows as fellow (fellow.id)}
					<tr>
						<td class="who">{fellow.name}<div class="p-small p-muted" title={fellow.course}>{[fellow.year, fellow.course].filter(Boolean).join(' · ')}</div></td>
						{#each weeks as n}
							{@const value = status(fellow.id, n)}
							<td class="center" class:now={n === week}>
								<select class="mark {value}" {value} on:change={event => change(fellow.id, n, event)} aria-label="{fellow.name}, week {n}">
									<option value="">–</option>
									{#each OPTIONS as [key, short]}<option value={key}>{short}</option>{/each}
								</select>
								<span class="form" class:done={hasForm(fellow.id, n)} title={hasForm(fellow.id, n) ? 'Weekly form submitted' : 'No weekly form'}></span>
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
			<tfoot>
				<tr><td class="p-muted">Present</td>{#each weeks as n}<td class="center p-num p-muted" class:now={n === week}>{presentCount(n)}/{fellows.length}</td>{/each}</tr>
			</tfoot>
		</table>
	</div>
	<p class="p-pad p-small p-muted">P present · M makeup · E excused · A absent. The bar under a mark is filled when the fellow submitted that week’s form. Attendance is recorded here separately from the form.</p>
</section>

<style>
	.pick { gap: 10px; }
	/* Fields of study are free text from the application; keep each fellow to two lines. */
	.who { max-width: 240px; }
	.who div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.now { background: color-mix(in srgb, var(--maia-accent) 7%, transparent); }
	.mark {
		width: 40px; height: 28px; border: 1px solid var(--maia-border); border-radius: 5px; background: transparent; text-align: center;
		text-align-last: center; font-family: 'IBM Plex Mono', monospace; font-size: 13px; appearance: none; cursor: pointer; padding: 0;
	}
	.mark.present, .mark.makeup { color: var(--p-ok); border-color: color-mix(in srgb, var(--p-ok) 50%, transparent); }
	.mark.absent { color: var(--p-bad); border-color: color-mix(in srgb, var(--p-bad) 50%, transparent); }
	.mark.excused { color: var(--maia-muted); }
	.form { display: block; width: 40px; height: 2px; margin: 3px auto 0; background: var(--maia-border); }
	.form.done { background: var(--maia-accent); }
	tfoot td { padding: 8px 12px; border-top: 1px solid var(--maia-border); font-size: 12px; }
</style>
