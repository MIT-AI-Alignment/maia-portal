<script lang="ts">
	// The term at a glance: how many came each week, who is drifting, how sessions were
	// rated, and which cohorts are holding together. Everything is counted from the
	// register and the weekly forms.
	import { onMount } from 'svelte';
	import { db, peopleById } from '$lib/portal/store';
	import Who from '$lib/portal/components/Who.svelte';
	import { TERM } from '$lib/portal/model';
	import Select from '$lib/portal/components/Select.svelte';
	import LineChart from '$lib/portal/components/LineChart.svelte';
	import { WEEKDAYS } from '$lib/portal/format';
	import { currentWeek } from '$lib/portal/model';
	import { WEEKS, attended as attendedAt, recordedPresent, sessionOf } from '$lib/portal/aisf';

	const now = currentWeek();
	const GRACE = 2 * 864e5;
	const came = new Set(['present', 'makeup']);
	const average = (values: number[]) => (values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : 0);
	// Ratings are averaged over the people who gave one: each response counts once, however big its session was.
	const rating = (forms: { session: number; readings: number; facilitation: number }[], key: 'session' | 'readings' | 'facilitation') => average(forms.map(f => f[key]).filter(Boolean));

	// The example cohort and its people are left out of every number here.
	$: d = $db;
	$: fellows = d.people.filter(p => p.cohortId);
	// Who came each week. This term the weekly attendance form is the record: a fellow came when they sent it,
	// or when an organizer recorded them in Airtable's attendance table.
	$: attended = new Map(WEEKS.map(week => [week, TERM.attendance === 'forms'
		? new Set([...d.forms.filter(f => f.week === week), ...recordedPresent(d, week)].map(f => f.personId))
		: new Set(d.register.filter(r => r.week === week && came.has(r.status)).map(r => r.personId))]));
	$: weeks = WEEKS.map(week => {
		const forms = d.forms.filter(f => f.week === week);
		return {
			week, count: attended.get(week)!.size, share: fellows.length ? attended.get(week)!.size / fellows.length : 0,
			// A make-up is a form from a session other than the fellow's own cohort.
			makeups: TERM.attendance === 'forms'
				? d.forms.filter(f => f.week === week && f.cohortId !== fellows.find(p => p.id === f.personId)?.cohortId).length
				: d.register.filter(r => r.week === week && r.status === 'makeup').length,
			session: rating(forms, 'session'), readings: rating(forms, 'readings'), discussion: rating(forms, 'facilitation'),
			content: scored(forms, 'content') || null, run: scored(forms, 'facilitation') || null,
			forms: forms.length
		};
	});
	$: sessionsHeld = Math.min(now, WEEKS.length);
	$: total = (id: string) => WEEKS.filter(week => attended.get(week)!.has(id)).length;
	$: every = fellows.filter(f => total(f.id) === sessionsHeld).length;
	$: most = fellows.filter(f => total(f.id) >= Math.ceil(sessionsHeld * 0.75)).length;
	// Came at least once, then missed the two most recent weeks.
	$: drifting = fellows.filter(f => total(f.id) > 0 && sessionsHeld >= 3 && !attended.get(sessionsHeld)!.has(f.id) && !attended.get(sessionsHeld - 1)!.has(f.id));
	$: rated = weeks.filter(row => row.forms);
	$: ratings = rated.flatMap(row => [row.content, row.discussion, row.session]).filter((value): value is number => !!value);
	$: never = fellows.filter(f => total(f.id) === 0).length;
	// Cohorts, for the whole term or one week of it, best rated first.
	// Two things are rated: the curriculum (how informative the readings were) and the
	// facilitators (discussion quality and how much the session was enjoyed, averaged per
	// response). Keeping them apart shows whether a low week was the content or the room.
	type Form = { session: number; readings: number; facilitation: number };
	// The difference between them (Δ) shows where a cohort's sessions ran better or worse
	// than the material they were given.
	const MEASURES = {
		content: { label: 'Content', tip: 'How informative fellows found the readings. This is about the curriculum.' },
		delta: { label: 'Δ', tip: 'Facilitation minus content. Blue: the session was rated above its readings. Red: below.' },
		facilitation: { label: 'Facilitation', tip: 'Discussion quality and session enjoyment, averaged for each response. This is about the facilitators.' }
	};
	type Measure = keyof typeof MEASURES;
	let pick = 'all';
	let measure: Measure = 'facilitation';
	const score = (form: Form, by: 'content' | 'facilitation') => (by === 'content' ? form.readings : average([form.facilitation, form.session].filter(Boolean)));
	const scored = (forms: Form[], by: 'content' | 'facilitation') => average(forms.map(form => score(form, by)).filter(Boolean));
	/** The figure for a set of forms under the measure on show; null when there is nothing to go on. */
	const value = (forms: Form[], by: Measure): number | null => {
		if (by !== 'delta') return scored(forms, by) || null;
		const [ran, read] = [scored(forms, 'facilitation'), scored(forms, 'content')];
		return ran && read ? ran - read : null;
	};
	// The switch's thumb sits behind whichever option is chosen, sized to it.
	let options: Record<string, HTMLElement> = {};
	let thumb = { left: 3, width: 0 };
	const settle = () => { const on = options[measure]; if (on) thumb = { left: on.offsetLeft, width: on.offsetWidth }; };
	const choose = (key: string) => { measure = key as Measure; settle(); };
	onMount(() => { settle(); document.fonts?.ready.then(settle); });
	$: lines = [
		{ name: 'Discussion', colour: 'purple' as const, values: rated.map(row => row.discussion || null) },
		{ name: 'Enjoyment', colour: 'amber' as const, values: rated.map(row => row.session || null) },
		{ name: 'Content', colour: 'teal' as const, values: rated.map(row => row.content) }
	];
	$: held = weeks.filter(row => row.week <= sessionsHeld);
	$: weekOptions = [{ value: 'all', label: 'Whole term' }, ...held.map(row => ({ value: String(row.week), label: `Week ${row.week}` }))];
	const clock = (time: string) => {
		const [hour, minute] = time.split(':').map(Number);
		return `${hour % 12 || 12}${minute ? ':' + String(minute).padStart(2, '0') : ''} ${hour < 12 ? 'am' : 'pm'}`;
	};
	$: cohorts = d.cohorts.map(cohort => {
		const own = fellows.filter(f => f.cohortId === cohort.id);
		const span = pick === 'all' ? held.map(row => row.week) : [Number(pick)];
		const forms = d.forms.filter(f => f.cohortId === cohort.id && span.includes(f.week));
		const byWeek = WEEKS.map(week => {
			return value(d.forms.filter(f => f.cohortId === cohort.id && f.week === week), measure);
		});
		// The term figure weighs every response equally, so a week three people rated counts
		// for a tenth of a week thirty rated, rather than the two weeks being averaged as equals.
		const termRated = d.forms.filter(f => f.cohortId === cohort.id);
		// A session that ended two days ago with no forms is not going to get any; one that is
		// still to come, or only just over, may yet.
		const closed = WEEKS.map(week => {
			const session = sessionOf($db, cohort.id, week);
			return !!session && Date.parse(session.end ?? session.start) + GRACE < Date.now() && !d.forms.some(f => f.cohortId === cohort.id && f.week === week);
		});
		return {
			closed,
			id: cohort.id, when: `${WEEKDAYS[cohort.day]} ${clock(cohort.time)}`, size: own.length,
			facilitators: cohort.facilitatorIds.filter(id => $peopleById.has(id)),
			// Who came to this cohort's sessions: by the forms naming them this term (visitors making up here included, and fellows recorded by hand),
			// by the register otherwise (the cohort's own fellows).
			came: TERM.attendance === 'forms'
				? average(span.map(week => attendedAt(d, cohort.id, week).size))
				: own.length ? average(span.map(week => own.filter(f => attended.get(week)!.has(f.id)).length)) : 0,
			forms: forms.length,
			session: rating(forms, 'session'), readings: rating(forms, 'readings'), discussion: rating(forms, 'facilitation'),
			byWeek, term: value(termRated, measure), responses: termRated.length
		};
	});
	$: ranked = [...cohorts].sort((a, b) => b.session - a.session || a.id.localeCompare(b.id));
	// Cohorts stay in the same order whichever measure is on show, so a row can be followed across them.
	$: matrix = [...cohorts].sort((a, b) => a.id.localeCompare(b.id));
	// Shade from the lowest to the highest average on show, so the spread is visible at a glance.
	$: shown = matrix.flatMap(row => row.byWeek).filter((value): value is number => value !== null);
	// The scale runs between the 5th and 95th percentile of what is on show, so one odd
	// week (a 7.0 from two forms) does not flatten every other cell to the same colour.
	const centile = (values: number[], at: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.max(0, Math.round((values.length - 1) * at)))] ?? 0;
	const clamp = (n: number) => Math.max(0, Math.min(1, n));
	$: low = centile(shown, 0.05);
	$: high = centile(shown, 0.95);
	$: reach = Math.max(centile(shown.map(Math.abs), 0.9), 0.1);
	// Ratings run pale to strong across the spread actually on show, so close figures still
	// look different. Δ runs red through nothing to blue, the same distance either side of zero.
	$: shade = (figure: number | null) => {
		if (figure === null) return '';
		if (measure === 'delta') return `background: color-mix(in srgb, ${figure >= 0 ? 'var(--maia-accent)' : 'var(--p-bad)'} ${Math.round(clamp(Math.abs(figure) / reach) * 64)}%, transparent)`;
		return `background: color-mix(in srgb, var(--maia-accent) ${Math.round(clamp((figure - low) / (high - low || 1)) ** 1.3 * 68 + 2)}%, transparent)`;
	};
	const signed = (figure: number) => (Math.abs(figure) < 0.05 ? '0.0' : `${figure > 0 ? '+' : '−'}${Math.abs(figure).toFixed(1)}`);
	$: show = (figure: number | null) => (figure === null ? '' : measure === 'delta' ? signed(figure) : figure.toFixed(1));
	const one = (value: number | null) => (value ? value.toFixed(1) : '');
	const pct = (share: number) => `${Math.round(share * 100)}%`;
</script>

<div class="p-stack">
	<dl class="facts">
		<div><dt>Fellows</dt><dd class="p-num">{fellows.length}</dd></div>
		<div><dt>Came to most sessions</dt><dd class="p-num">{most} <span>{pct(most / (fellows.length || 1))}</span></dd></div>
		<div><dt>Came to every session</dt><dd class="p-num">{every}</dd></div>
		<div><dt>Missed the last two</dt><dd class="p-num">{drifting.length}</dd></div>
		<div><dt>Never came</dt><dd class="p-num">{never}</dd></div>
	</dl>

	<div class="pair">
		<section class="p-card">
			<header><h2>Attendance by week</h2><span class="p-small p-muted">Of {fellows.length} fellows</span></header>
			<div class="bars">
				{#each weeks as row, index}
					<div class="bar" class:future={row.week > now} title="Week {row.week}: {row.count} of {fellows.length} fellows, {pct(row.share)}">
						<span class="p-num p-small">{row.week > now ? '' : row.count}</span>
						<span class="p-num share">{row.week > now ? '' : pct(row.share)}</span>
						<div class="track"><div class="fill" style:height="{row.share * 100}%" style:animation-delay="{index * 60}ms"></div></div>
						<span class="p-small p-muted">W{row.week}</span>
					</div>
				{/each}
			</div>
		</section>

		<section class="p-card">
			<header><h2>Ratings by week</h2><span class="p-small p-muted">Average, out of 7</span></header>
			{#if rated.length}
				<div class="p-pad line">
					<!-- One chart each, on the same scale: the three run so close together that their numbers would cover each other. -->
					{#each lines as line, index}
						<h3>{line.name}</h3>
						<LineChart
							height={index === lines.length - 1 ? 102 : 84} axis={index === lines.length - 1} min={Math.max(1, Math.floor(Math.min(...ratings)))} max={7}
							format={value => value.toFixed(1)} labels={rated.map(row => `W${row.week}`)} order={[line.colour]} series={[line]}
						/>
					{/each}
				</div>
			{:else}
				<p class="p-empty">No weekly forms yet.</p>
			{/if}
		</section>
	</div>

	<section class="p-card">
		<header><h2>Cohorts</h2>
			<span class="picks"><Select small bind:value={pick} label="Week" options={weekOptions} /></span>
		</header>
		<div class="p-table-wrap">
			<table class="p-table">
				<thead><tr><th>Cohort</th><th class="l">Meets</th><th class="l wide">Facilitators</th><th>Fellows</th><th title={TERM.attendance === 'forms' ? 'Fellows who sent the weekly attendance form for this cohort’s session. This term the form is the record of who came, with the few fellows an organizer recorded by hand.' : 'The cohort’s fellows marked present or as a make-up'}>{pick === 'all' ? 'Came, per session' : 'Came'}</th>{#if TERM.attendance !== 'forms'}<th title="Weekly forms sent for this cohort’s sessions">Forms</th>{/if}<th>Session</th><th>Readings</th><th>Discussion</th></tr></thead>
				<tbody>
					{#each ranked as row (row.id)}
						<tr>
							<td><a class="p-link" href="?view=feedback&tab=summary&cohort={row.id}" title="This cohort’s ratings and standouts across the term">{row.id}</a></td>
							<td class="l nowrap">{row.when}</td>
							<td class="l">{#each row.facilitators as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}</td>
							<td class="p-num">{row.size}</td>
							<td class="p-num">{pick === 'all' ? row.came.toFixed(1) : row.came}</td>
							{#if TERM.attendance !== 'forms'}<td class="p-num">{row.forms}</td>{/if}
							<td class="p-num">{one(row.session)}</td>
							<td class="p-num">{one(row.readings)}</td>
							<td class="p-num">{one(row.discussion)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section class="p-card">
		<header><h2>Ratings by cohort and week</h2>
			<span class="switch" role="group" aria-label="What was rated">
				<span class="thumb" aria-hidden="true" style:left="{thumb.left}px" style:width="{thumb.width}px"></span>
				{#each Object.entries(MEASURES) as [key, item] (key)}
					<button type="button" class:on={measure === key} class:delta={key === 'delta'} aria-pressed={measure === key} aria-label={key === 'delta' ? 'Difference: facilitation minus content' : item.label} title={item.tip} bind:this={options[key]} on:click={() => choose(key)}>{item.label}</button>
				{/each}
			</span>
		</header>
		<div class="p-table-wrap">
			<table class="p-table heat">
				<thead><tr><th>Cohort</th><th class="l">Facilitators</th>{#each held as row}<th>W{row.week}</th>{/each}<th>Term</th></tr></thead>
				<tbody>
					{#each matrix as row (row.id)}
						<tr>
							<td><a class="p-link" href="?view=feedback&tab=summary&cohort={row.id}" title="This cohort’s ratings and standouts across the term">{row.id}</a></td>
							<td class="l">{#each row.facilitators as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}</td>
							{#each held as week}<td class="p-num" class:none={row.closed[week.week - 1]} style={shade(row.byWeek[week.week - 1])} title={row.closed[week.week - 1] ? 'The session is over and no forms came in' : undefined}>{show(row.byWeek[week.week - 1])}</td>{/each}
							<td class="p-num term" title="From {row.responses} weekly forms, each counted once">{show(row.term)}</td>
						</tr>
					{/each}
				</tbody>
				<tfoot>
					<tr>
						<td>All</td>
						<td title="Each response counts once"></td>
						{#each held as week}<td class="p-num">{show(value(d.forms.filter(f => f.week === week.week), measure))}</td>{/each}
						<td class="p-num term">{show(value(d.forms.filter(f => f.week <= sessionsHeld), measure))}</td>
					</tr>
				</tfoot>
			</table>
		</div>
	</section>
</div>

<style>
	.facts { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0; margin: 0; border: 1px solid var(--maia-border); border-radius: var(--p-radius); }
	.facts div { padding: 12px 16px; border-left: 1px solid var(--maia-border); }
	.facts div:first-child { border-left: 0; }
	dt { font-size: 13px; color: var(--maia-muted); }
	dd { display: flex; align-items: center; gap: 8px; margin: 2px 0 0; font-size: 22px; font-weight: 600; }
	dd span { font-size: 13px; font-weight: 400; color: var(--maia-muted); }
	.bars { flex: 1; display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 12px; padding: 16px; }
	.bar { display: flex; flex-direction: column; align-items: center; gap: 8px; min-height: 0; }
	.bar > span:first-child { font-size: 15px; font-weight: 600; color: var(--maia-ink); transition: color 160ms ease; }
	.share { margin-top: -6px; font-size: 12px; color: var(--maia-muted); }
	.line h3 { margin: 0; font-size: 13px; font-weight: 600; }
	.line h3:not(:first-child) { margin-top: 12px; }
	/* A slim meter per week: a hairline track, filled with the accent colour to the share who came. */
	.track {
		flex: 1; width: 8px; min-height: 120px; display: flex; align-items: flex-end; border-radius: 999px; overflow: hidden;
		background: color-mix(in srgb, var(--maia-ink) 8%, transparent); transition: background-color 200ms ease;
	}
	.fill {
		width: 100%; border-radius: 999px; transform-origin: bottom;
		background: linear-gradient(180deg, var(--maia-accent), color-mix(in srgb, var(--maia-accent) 70%, transparent));
		box-shadow: 0 0 10px color-mix(in srgb, var(--maia-accent) 35%, transparent);
		animation: grow 800ms cubic-bezier(0.22, 1, 0.36, 1) backwards; transition: height 500ms cubic-bezier(0.22, 1, 0.36, 1), filter 200ms ease;
	}
	:global(.dark) .fill { background: linear-gradient(180deg, color-mix(in srgb, var(--maia-accent) 80%, #fff), var(--maia-accent)); }
	:global(.dark) .track { background: color-mix(in srgb, #fff 9%, transparent); }
	.bar:hover .track { background: color-mix(in srgb, var(--maia-accent) 18%, transparent); }
	.bar:hover .fill { filter: brightness(1.12); }
	.bar:hover > span:first-child { color: var(--maia-accent); }
	@keyframes grow { from { transform: scaleY(0); } }
	@media (prefers-reduced-motion: reduce) { .fill { animation: none; } }
	.future { opacity: 0.4; }
	td:first-child, .nowrap { white-space: nowrap; }
	/* The cohort code sits in the middle of its column, in both tables. */
	.p-table th:first-child, .p-table td:first-child { text-align: center; }
	/* The two cards are the same height, each filling its own. */
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: stretch; }
	.pair > section { display: flex; flex-direction: column; }
	.line { flex: 1; display: flex; flex-direction: column; justify-content: center; }
	.picks { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
	/* Content or Facilitation: a clear thumb slides across to the one on show. */
	.switch { position: relative; display: inline-flex; padding: 3px; border-radius: var(--p-radius); border: 1px solid var(--maia-border); background: color-mix(in srgb, var(--maia-ink) 4%, transparent); }
	.switch button { position: relative; z-index: 1; padding: 4px 16px; border-radius: var(--p-radius); font-size: 13px; color: var(--maia-muted); transition: color 200ms ease; }
	.switch button.on { color: var(--maia-ink); font-weight: 600; }
	/* A light wash of the accent colour, so it reads as part of the portal and not a grey chip. */
	.thumb {
		position: absolute; top: 3px; bottom: 3px; border-radius: var(--p-radius);
		background: color-mix(in srgb, var(--maia-accent) 14%, var(--maia-card));
		border: 1px solid color-mix(in srgb, var(--maia-accent) 38%, transparent);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		transition: left 380ms cubic-bezier(0.3, 1.35, 0.5, 1), width 380ms cubic-bezier(0.3, 1.35, 0.5, 1);
	}
	/* A capital delta as it is set in a book: thin left stroke, heavy right. */
	.switch .delta { font-family: 'Times New Roman', Times, Georgia, serif; font-size: 17px; line-height: 1; padding: 3px 14px; }
	@media (prefers-reduced-motion: reduce) { .thumb { transition: none; } }
	.heat td { border-right: 2px solid var(--maia-card); }
	.term { font-weight: 600; }
	/* Over, and nothing was sent: hatched, so it reads as missing and not as still to come. */
	.heat td.none { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--maia-ink) 13%, transparent) 0 1.5px, transparent 1.5px 7px); }
	tfoot td { border-top: 1px solid var(--maia-border); font-weight: 600; }
	.wide { min-width: 200px; }
	@media (max-width: 900px) { .pair { grid-template-columns: minmax(0, 1fr); } }
	@media (max-width: 760px) {
		.facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.facts div { border-left: 0; border-top: 1px solid var(--maia-border); }
	}
</style>
