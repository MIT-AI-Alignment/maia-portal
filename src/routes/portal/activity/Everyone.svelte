<script lang="ts">
	// What work is being done across projects: hours by project and week, each project's latest status, then every
	// logbook entry, both narrowed by picking a cell, a project or a person.
	import Select from '$lib/portal/components/Select.svelte';
	import ActivityStream from '$lib/portal/components/ActivityStream.svelte';
	import { db, peopleById } from '$lib/portal/store';
	import { feed, lastWeeks, weekStart } from '$lib/portal/activity';
	import { dayKey, shortDay } from '$lib/portal/format';
	import { hasPulse, pulseNow, pulses } from '$lib/portal/pulse';

	const WEEKS = 10;
	const today = dayKey(new Date());
	const weeks = lastWeeks(WEEKS, today);

	$: all = feed($db);
	// One row per live project: hours and who logged them, week by week.
	$: rows = $db.projects.filter(p => p.status === 'active').map(project => {
		const cells = weeks.map(() => ({ hours: 0, people: new Set<string>() }));
		for (const entry of all) {
			const at = entry.project.id === project.id ? weeks.indexOf(weekStart(entry.date)) : -1;
			if (at < 0 || entry.status) continue;
			cells[at].hours += entry.hours;
			cells[at].people.add(entry.authorId);
		}
		return { project, cells, total: cells.reduce((sum, cell) => sum + cell.hours, 0) };
	}).sort((a, b) => a.project.name.localeCompare(b.project.name));
	$: totals = weeks.map((_, index) => rows.reduce((sum, row) => sum + row.cells[index].hours, 0));
	// Shade against a high-but-typical week so one very large cell does not wash out the rest;
	// the shade follows the square root, so a few hours still read beside dozens.
	$: busy = rows.flatMap(row => row.cells.map(cell => cell.hours)).filter(Boolean).sort((a, b) => a - b);
	$: top = busy[Math.floor(busy.length * 0.95)] ?? busy.at(-1) ?? 1;
	$: thisWeek = rows.reduce((sum, row) => ({ hours: sum.hours + row.cells[WEEKS - 1].hours, people: new Set([...sum.people, ...row.cells[WEEKS - 1].people]) }), { hours: 0, people: new Set<string>() });

	$: beats = $db.projects.filter(hasPulse).map(project => ({ project, now: pulseNow(project), latest: pulses(project)[0] }))
		.sort((a, b) => Number(b.now.late) - Number(a.now.late) || a.project.name.localeCompare(b.project.name));
	$: behind = beats.filter(beat => beat.now.late).length;

	// What the list below is narrowed to.
	let pick = { project: '', week: '', who: '' };
	const cell = (project: string, week: string) => (pick = pick.project === project && pick.week === week ? { ...pick, project: '', week: '' } : { ...pick, project, week });
	const column = (week: string) => (pick = { ...pick, week: pick.week === week ? '' : week });
	$: shown = all.filter(entry => (!pick.project || entry.project.id === pick.project) && (!pick.week || weekStart(entry.date) === pick.week) && (!pick.who || entry.authorId === pick.who));
	$: authors = [...new Set(all.map(entry => entry.authorId))].map(id => ({ value: id, label: $peopleById.get(id)?.name ?? 'Someone' })).sort((a, b) => a.label.localeCompare(b.label));
	const round = (value: number) => Math.round(value * 10) / 10;
</script>

	<section class="p-card grid-card" data-tour="hours">
		<header><h2>Hours by week</h2><span class="p-muted">This week {round(thisWeek.hours)} h from {thisWeek.people.size} {thisWeek.people.size === 1 ? 'person' : 'people'}</span></header>
		<div class="p-table-wrap">
			<table class="heat">
				<thead>
					<tr>
						<th></th>
						{#each weeks as week, index (week)}
							<th class:on={pick.week === week}><button type="button" title="Show only the week of {shortDay(week)} below" aria-pressed={pick.week === week} on:click={() => column(week)}>{index === WEEKS - 1 ? 'This week' : shortDay(week)}</button></th>
						{/each}
						<th class="sum">Total</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as row, r (row.project.id)}
						<tr class:dim={pick.project && pick.project !== row.project.id}>
							<th scope="row"><i class={row.project.icon} aria-hidden="true"></i><a href="/portal/projects/{row.project.id}/" title="Open {row.project.name}">{row.project.name}</a></th>
							{#each row.cells as item, c (c)}
								<td>
									<button type="button" class="cell" class:empty={!item.hours} class:deep={item.hours / top > 0.4} class:on={pick.project === row.project.id && pick.week === weeks[c]}
										style:--v={Math.sqrt(Math.min(1, item.hours / top))} style:--d="{(r + c) * 16}ms" aria-pressed={pick.project === row.project.id && pick.week === weeks[c]}
										title="{row.project.name}, week of {shortDay(weeks[c])}: {item.hours ? `${round(item.hours)} h from ${item.people.size} ${item.people.size === 1 ? 'person' : 'people'}` : 'nothing logged'}"
										on:click={() => cell(row.project.id, weeks[c])}>{item.hours ? round(item.hours) : ''}</button>
								</td>
							{/each}
							<td class="sum p-num">{row.total ? round(row.total) : ''}</td>
						</tr>
					{/each}
				</tbody>
				<tfoot>
					<tr><th scope="row">All projects</th>{#each totals as value}<td class="p-num">{value ? round(value) : ''}</td>{/each}<td class="sum p-num">{round(totals.reduce((sum, value) => sum + value, 0))}</td></tr>
				</tfoot>
			</table>
		</div>
	</section>

	<!-- Each project's latest status. Late ones first: they are what someone has to do something about. -->
	{#if beats.length}
		<section class="p-card beats" data-tour="status">
			<header><h2>Status</h2>{#if behind}<span class="p-small p-warn">{behind} late</span>{/if}</header>
			<ul class="p-list">
				{#each beats as { project, now, latest } (project.id)}
					<li>
						<a class="name" href="/portal/projects/{project.id}/#status" title="Open the status of {project.name}"><i class={project.icon} aria-hidden="true"></i><span class="p-cut">{project.name}</span></a>
						<span class="words" class:p-muted={!latest}>{#if latest}<span class="p-clamp">{latest.text}</span>{:else}Nothing written yet{/if}</span>
						<span class="date p-small" class:p-warn={now.late} class:p-muted={!now.late}>{now.late ? `${shortDay(now.due)} late` : latest ? shortDay(latest.due) : `Due ${shortDay(now.due)}`}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section class="p-card" data-tour="log">
		<header class="bar">
			<h2>Logged{pick.week ? `, week of ${shortDay(pick.week)}` : ''}</h2>
			<div class="filters">
				{#if pick.week}<button type="button" class="p-btn small" title="Show every week again" on:click={() => (pick = { ...pick, week: '' })}>All weeks</button>{/if}
				<Select small bind:value={pick.project} label="Project" options={[{ value: '', label: 'All projects' }, ...rows.map(row => ({ value: row.project.id, label: row.project.name }))]} />
				<Select small searchable bind:value={pick.who} label="Person" options={[{ value: '', label: 'Everyone' }, ...authors]} />
			</div>
		</header>
		{#key `${pick.project}${pick.week}${pick.who}`}<ActivityStream entries={shown} />{/key}
	</section>

<style>
	.grid-card { margin-bottom: 20px; }
	.heat { width: 100%; border-collapse: separate; border-spacing: 4px; padding: 10px 12px 12px; font-size: 13px; }
	.heat th { font-weight: 500; color: var(--maia-muted); white-space: nowrap; text-align: center; }
	.heat thead th button { padding: 3px 6px; border-radius: 5px; font-size: 12px; color: var(--maia-muted); transition: color 140ms ease, background-color 140ms ease; }
	.heat thead th button:hover, .heat thead th.on button { color: var(--maia-ink); background: var(--p-hover); }
	.heat th[scope='row'] { text-align: left; padding-right: 14px; font-size: 14px; color: var(--maia-ink); }
	.heat th[scope='row'] i { color: var(--maia-accent); font-size: 12px; width: 16px; margin-right: 8px; text-align: center; }
	.heat th[scope='row'] a:hover { color: var(--maia-accent); }
	.heat td { padding: 0; text-align: center; }
	.heat tbody tr > * { transition: opacity 220ms ease; }
	.heat tr.dim > * { opacity: 0.4; }
	.heat .sum { text-align: right; padding-left: 12px; color: var(--maia-ink); width: 52px; }
	.heat tfoot :is(th, td) { padding-top: 8px; color: var(--maia-muted); }
	/* One hue, deeper with more hours. Cells settle in from the top left. */
	.cell {
		width: 100%; min-width: 46px; height: 30px; border-radius: 6px; font-variant-numeric: tabular-nums; color: var(--maia-ink);
		background: color-mix(in srgb, var(--maia-accent) calc(10% + var(--v) * 68%), transparent);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 14%, transparent);
		transition: filter 140ms ease, box-shadow 160ms ease, translate 160ms ease;
		animation: settle 380ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards; animation-delay: var(--d);
	}
	.cell.deep { color: #fff; }
	.cell.empty { background: color-mix(in srgb, var(--maia-ink) 5%, transparent); box-shadow: none; }
	.cell:hover { filter: brightness(1.12); box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 22%, transparent), 0 3px 8px color-mix(in srgb, var(--maia-accent) 22%, transparent); }
	.cell.empty:hover { background: color-mix(in srgb, var(--maia-ink) 10%, transparent); box-shadow: none; }
	.cell.on { box-shadow: 0 0 0 2px var(--maia-card), 0 0 0 4px var(--maia-accent); }
	.beats { margin-bottom: 20px; }
	.beats li { display: grid; grid-template-columns: minmax(0, 220px) minmax(0, 1fr) auto; gap: 4px 20px; align-items: baseline; }
	.beats li + li { border-top: 1px solid var(--maia-border); }
	.name { display: flex; align-items: baseline; min-width: 0; font-weight: 600; font-size: 14px; }
	.name i { flex: none; color: var(--maia-accent); font-size: 12px; width: 16px; margin-right: 8px; text-align: center; }
	.name:hover { color: var(--maia-accent); }
	.words { min-width: 0; font-size: 14px; }
	.date { white-space: nowrap; }
	@media (max-width: 700px) {
		.beats li { grid-template-columns: minmax(0, 1fr) auto; }
		.words { grid-area: 2 / 1 / auto / -1; }
	}
	.bar { flex-wrap: wrap; gap: 10px; }
	.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	@keyframes settle { from { opacity: 0; scale: 0.86; } }
	@media (prefers-reduced-motion: reduce) { .cell { animation: none; } }
</style>
