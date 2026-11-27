<script lang="ts">
	import SlackLink from '$lib/portal/components/SlackLink.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import Overview from './Overview.svelte';
	import { coverSession, db, me, peopleById, noteStandout, setAway, setRegister, toggleStandout } from '$lib/portal/store';
	import { type RegisterStatus } from '$lib/portal/model';
	import { WEEKS, movement, runsAisf, sessionOf, weekLabel } from '$lib/portal/aisf';
	import { WEEKDAYS, clock, longDay, time } from '$lib/portal/format';

	export let cohortId: string;
	export let week: number;

	// Someone is present, excused, or left unmarked: not coming without a word has no mark of its own.
	const LABELS: Record<RegisterStatus, string> = { present: 'Present', makeup: 'Make-up', absent: 'Absent', excused: 'Excused' };

	$: mine = $db.cohorts.filter(c => c.facilitatorIds.includes($me!.id));
	$: if (!$db.cohorts.some(c => c.id === cohortId)) cohortId = (mine[0] ?? $db.cohorts[0]).id;
	$: cohort = $db.cohorts.find(c => c.id === cohortId)!;
	$: session = sessionOf($db, cohortId, week);
	$: moves = movement($db, cohortId, week);
	// Who is running it: a facilitator can say they cannot make it, and another can take the session.
	$: away = (personId: string) => cohort.away?.find(item => item.week === week && item.personId === personId);
	$: canCover = runsAisf($db, $me!);
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	// The cohort's own fellows, then visitors making up a session here. Fellows who are
	// at another session this week stay on the list, greyed out.
	$: rows = [
		...$db.people.filter(p => p.cohortId === cohortId).map(p => ({ id: p.id, from: '', to: moves.elsewhere.find(s => s.personId === p.id)?.to ?? '' })),
		...moves.joining.map(s => ({ id: s.personId, from: s.from, to: '' }))
	].sort((a, b) => Number(!!a.to) - Number(!!b.to) || name(a.id).localeCompare(name(b.id)));
	$: expected = rows.filter(row => !row.to);
	$: status = (personId: string) => $db.register.find(r => r.personId === personId && r.week === week)?.status ?? '';
	$: marked = expected.filter(row => ['present', 'makeup', 'excused'].includes(status(row.id))).length;
	$: standout = (personId: string) => $db.standouts.find(s => s.personId === personId && s.week === week);
	$: stoodOut = (personId: string) => !!standout(personId);
	// A visitor who turns up is a make-up; everyone else is present.
	const choices = (row: { from: string }): RegisterStatus[] => [row.from ? 'makeup' : 'present', 'excused'];
	const mark = (personId: string, value: RegisterStatus) => setRegister(personId, week, status(personId) === value ? null : value);
	// The Slack channels of the cohort being looked at: its own, and its facilitators'.
	$: channels = $db.cohorts.find(c => c.id === cohortId)?.channels;
</script>

<div class="p-stack">
	<div class="pick">
		<Select bind:value={cohortId} label="Cohort" options={$db.cohorts.map(c => ({ value: c.id, label: `${c.id}, ${WEEKDAYS[c.day]} ${clock(c.time)}${mine.includes(c) ? ', yours' : ''}` }))} />
		<Select bind:value={week} label="Week" options={WEEKS.map(n => ({ value: n, label: weekLabel(n) }))} />
		{#if channels?.cohort || channels?.facilitators}
			<span class="p-small slack">
				{#if channels.cohort}<span><span class="p-muted">Cohort</span> <SlackLink {...channels.cohort} /></span>{/if}
				{#if channels.facilitators}<span><span class="p-muted">Facilitators</span> <SlackLink {...channels.facilitators} /></span>{/if}
			</span>
		{/if}
	</div>

	<section class="p-card">
		<header><h2>Attendance</h2><span class="p-small p-muted">{marked} of {expected.length} marked</span></header>
		<ul class="people">
			{#each rows as row (row.id)}
				{@const value = status(row.id)}
				<li class:away={!!row.to}>
					<div class="who">
						<strong><Who id={row.id} /></strong>
						{#if row.to}<span class="p-small">At {row.to} this week{value === 'makeup' ? ', marked there as a make-up' : ''}</span>
						{:else if row.from}<span class="p-small p-muted">Visiting from {row.from}</span>{/if}
					</div>
					<!-- A fellow at another session this week is marked by that session's facilitators, not here. -->
					{#if !row.to}
						<div class="act">
							<div class="marks" role="group" aria-label="Attendance for {name(row.id)}">
								{#each choices(row) as choice}
									<button title="Mark attendance. Click the same one again to clear it." type="button" class="{choice}" class:on={value === choice} aria-pressed={value === choice} on:click={() => mark(row.id, choice)}>{LABELS[choice]}</button>
								{/each}
							</div>
							<button type="button" class="star" class:on={stoodOut(row.id)} aria-pressed={stoodOut(row.id)} title={stoodOut(row.id) ? 'Stood out this week. Click to undo.' : 'Mark as a standout this week'} on:click={() => toggleStandout(row.id, week)}>
								<i class="{stoodOut(row.id) ? 'fa-solid' : 'fa-regular'} fa-star" aria-hidden="true"></i><span class="sr">Standout</span>
							</button>
						</div>
						{#if stoodOut(row.id)}
							<label class="why"><span class="p-small p-muted">What stood out</span>
								<input class="p-input" value={standout(row.id)?.note ?? ''} maxlength="1000" title="Reviewers of their member application see this"
									on:change={event => noteStandout(row.id, week, event.currentTarget.value)} /></label>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	<section class="p-card">
		<header><h2>{cohort.facilitatorIds.length === 1 ? 'Facilitator' : 'Facilitators'}</h2></header>
		<ul class="p-list">
			{#each cohort.facilitatorIds as id (id)}
				{@const out = away(id)}
				<li class="fac">
					<span class="grow">
						<strong><Who {id} /></strong>
						{#if out?.coverId}<span class="p-small p-muted">Can’t make it. <Who id={out.coverId} /> is covering.</span>
						{:else if out}<span class="p-small p-warn">Can’t make it. Needs someone to cover.</span>{/if}
					</span>
					{#if id === $me?.id}
						<button title={out ? 'Run this session yourself after all' : 'Tell the other facilitators you are away so someone can cover'} type="button" class="p-btn small" on:click={() => setAway(cohortId, week, !out)}>{out ? 'Take session back' : 'Ask for cover'}</button>
					{:else if out && !out.coverId && canCover}
						<button title="You run this session in their place and get the 3 hours for it" type="button" class="p-btn small primary" on:click={() => coverSession(cohortId, week, id, true)}>Cover this session</button>
					{:else if out?.coverId === $me?.id}
						<button title="You will no longer cover this session. It goes back to needing someone." type="button" class="p-btn small" on:click={() => coverSession(cohortId, week, id, false)}>Stop covering</button>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	<dl class="facts">
		<div><dt>When</dt><dd>{longDay(session.start)}, {time(session.start)} – {time(session.end ?? session.start)}</dd></div>
		<div><dt>Room</dt><dd>{cohort.room}</dd></div>
		<div><dt>Materials</dt><dd><a class="p-link" href="/aisf/">Curriculum and facilitator guide</a></dd></div>
	</dl>

	<!-- Every cohort's session for a week; a row opens that session above. -->
	<section>
		<h2 class="all">All sessions</h2>
		<Overview open={(id, n) => { cohortId = id; week = n; scrollTo({ top: 0, behavior: 'smooth' }); }} />
	</section>
</div>

<style>
	.slack { display: inline-flex; flex-wrap: wrap; gap: 4px 16px; align-items: center; }
	.all { font-size: 15px; margin-bottom: 10px; }
	.pick { display: flex; flex-wrap: wrap; gap: 8px; }
	/* One card per fellow, three or four across. */
	.people { list-style: none; margin: 0; padding: 12px; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
	.people li { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--maia-border); border-radius: 8px; }
	.who { display: flex; flex-direction: column; min-width: 0; }
	.who strong { font-weight: 600; }
	.act { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; }
	.why { display: flex; flex-direction: column; gap: 2px; }
	.why input { height: 30px; }
	/* Away at another session: shown so nobody wonders where they are, with nothing to press. */
	.away { color: var(--maia-muted); opacity: 0.6; border-style: dashed; }
	.away .who strong { font-weight: 400; }
	.star { color: var(--maia-muted); font-size: 13px; padding: 4px; border-radius: 4px; transition: color 120ms ease; }
	.star:hover, .star.on { color: var(--p-warn); }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
	.marks { display: flex; }
	.marks button {
		height: 28px; padding: 0 10px; font-size: 13px; color: var(--maia-muted); border: 1px solid var(--maia-border); margin-left: -1px;
		transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
	}
	.marks button:first-child { border-radius: 6px 0 0 6px; margin-left: 0; }
	.marks button:last-child { border-radius: 0 6px 6px 0; }
	.marks button:hover { background: var(--p-hover); color: var(--maia-ink); }
	.marks button.on { position: relative; color: #fff; font-weight: 600; }
	.marks .present.on { background: var(--p-ok); border-color: var(--p-ok); }
	.marks .makeup.on { background: var(--maia-action); border-color: var(--maia-action); }
	.marks .excused.on { background: var(--p-warn); border-color: var(--p-warn); }
	:global(.dark) .marks button.on { color: #14121a; }
	.fac { display: flex; align-items: center; gap: 12px; }
	.fac .grow { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
	.fac strong { font-weight: 600; }
	.facts { display: flex; flex-wrap: wrap; gap: 10px 32px; margin: 0; font-size: 14px; }
	.facts dt { font-size: 13px; color: var(--maia-muted); }
	.facts dd { margin: 0; }
</style>
