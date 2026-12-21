<script lang="ts">
	import SlackLink from '$lib/portal/components/SlackLink.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import Scanner from '$lib/portal/components/Scanner.svelte';
	import TakeAttendance from '$lib/portal/components/TakeAttendance.svelte';
	import { page } from '$app/stores';
	import { db, me, peopleById, noteStandout, setRegister, toggleStandout } from '$lib/portal/store';
	import { type RegisterStatus } from '$lib/portal/model';
	import { WEEKS, movement, sessionOf, weekLabel } from '$lib/portal/aisf';
	import { WEEKDAYS, clock, longDay, time } from '$lib/portal/format';
	import { checkIns, lateLabel } from '$lib/portal/timeliness';

	export let cohortId: string;
	export let week: number;

	// Someone is present or absent; clicking the same mark again clears it.
	const LABELS: Record<RegisterStatus, string> = { present: 'Present', makeup: 'Make-up', absent: 'Absent', excused: 'Excused' };

	$: mine = $db.cohorts.filter(c => c.facilitatorIds.includes($me!.id));
	$: if (!$db.cohorts.some(c => c.id === cohortId)) cohortId = (mine[0] ?? $db.cohorts[0]).id;
	$: cohort = $db.cohorts.find(c => c.id === cohortId)!;
	$: session = sessionOf($db, cohortId, week);
	$: moves = movement($db, cohortId, week);
	// Who is running it, as the facilitators answered on the board.
	$: away = (personId: string) => cohort.away?.find(item => item.week === week && item.personId === personId);
	$: confirmed = (personId: string) => !!cohort.confirmed?.some(item => item.week === week && item.personId === personId);
	$: covers = (cohort.covers ?? []).filter(item => item.week === week).map(item => item.personId);
	/** Opens the board of every session for the week, where availability and cover are kept. */
	export let board: () => void;
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	// The cohort's own fellows, then visitors making up a session here. Fellows who are
	// at another session this week stay on the list, greyed out.
	$: rows = [
		...$db.people.filter(p => p.cohortId === cohortId).map(p => ({ id: p.id, from: '', to: moves.elsewhere.find(s => s.personId === p.id)?.to ?? '' })),
		...moves.joining.map(s => ({ id: s.personId, from: s.from, to: '' }))
	].sort((a, b) => Number(!!a.to) - Number(!!b.to) || name(a.id).localeCompare(name(b.id), undefined, { numeric: true }));
	$: expected = rows.filter(row => !row.to);
	$: status = (personId: string) => $db.register.find(r => r.personId === personId && r.week === week)?.status ?? '';
	$: marked = expected.filter(row => ['present', 'makeup', 'absent', 'excused'].includes(status(row.id))).length;
	$: standout = (personId: string) => $db.standouts.find(s => s.personId === personId && s.week === week);
	$: stoodOut = (personId: string) => !!standout(personId);
	$: starred = rows.filter(row => !row.to && stoodOut(row.id));
	// A visitor who turns up is a make-up; everyone else is present. Excused from before shows as absent.
	const choices = (row: { from: string }): RegisterStatus[] => [row.from ? 'makeup' : 'present', 'absent'];
	const shown = (value: string) => (value === 'excused' ? 'absent' : value);
	const mark = (personId: string, value: RegisterStatus) => setRegister(personId, week, shown(status(personId)) === value ? null : value);
	// Checking in with the camera or by name: present for the cohort's own fellows and expected visitors,
	// a make-up for anyone else let in.
	// ?scan=1 (from the dashboard's Take attendance) opens the camera straight away.
	let scanning = $page.url.searchParams.get('scan') === '1';
	// Register marks say who and which week, not where, so people let in from outside the list are remembered here.
	let joined: string[] = [];
	$: present = new Set([...rows.map(row => row.id), ...joined].filter(id => ['present', 'makeup'].includes(status(id))));
	function scanIn(personId: string, belongs: boolean) {
		const row = rows.find(item => item.id === personId);
		if (!row) joined = [...joined, personId];
		setRegister(personId, week, belongs && row && !row.from ? 'present' : 'makeup', true);
	}
	// The Slack channels of the cohort being looked at: its own, and its facilitators'.
	$: channels = $db.cohorts.find(c => c.id === cohortId)?.channels;
	// When each fellow was checked in this week, and how late that was (timeliness.ts).
	$: timed = new Map(checkIns($db).filter(item => item.week === week).map(item => [item.personId, item]));
	$: checkedAt = (personId: string) => $db.register.find(r => r.personId === personId && r.week === week)?.at;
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
		<header>
			<h2>Attendance</h2>
		</header>
		<TakeAttendance here={expected.filter(row => present.has(row.id)).length} of={expected.length} on:scan={() => (scanning = true)} />
		<ul class="people">
			{#each rows as row (row.id)}
				{@const value = status(row.id)}
				<li class:away={!!row.to} class:starred={!row.to && stoodOut(row.id)}>
					<div class="top">
					<span class="face" class:in={present.has(row.id)}><Avatar id={row.id} name={name(row.id)} /></span>
					<div class="who">
						<strong><Who id={row.id} /></strong>
						{#if row.to}<span class="p-small">At {row.to} this week{value === 'makeup' ? ', marked there as a make-up' : ''}</span>
						{:else if row.from}<span class="p-small p-muted">Visiting from {row.from}</span>{/if}
						{#if !row.to && checkedAt(row.id)}
							{@const late = lateLabel(timed.get(row.id)?.late ?? 0)}
							<span class="p-small" class:p-muted={!late} class:p-bad={!!late} title="When they were checked in">Checked in {time(checkedAt(row.id) ?? "")}{late ? `, ${late}` : ''}</span>
						{/if}
					</div>
					</div>
					<!-- A fellow at another session this week is marked by that session's facilitators, not here. -->
					{#if !row.to}
						<button type="button" class="star" class:on={stoodOut(row.id)} aria-pressed={stoodOut(row.id)} title={stoodOut(row.id) ? 'Stood out this week. Click to undo.' : 'Mark as a standout this week'} on:click={() => toggleStandout(row.id, week)}>
							<i class="{stoodOut(row.id) ? 'fa-solid' : 'fa-regular'} fa-star" aria-hidden="true"></i><span class="sr">Standout</span>
						</button>
						<div class="marks" role="group" aria-label="Attendance for {name(row.id)}">
							{#each choices(row) as choice}
								<button title="Mark attendance. Click the same one again to clear it." type="button" class="{choice}" class:on={shown(value) === choice} aria-pressed={shown(value) === choice} on:click={() => mark(row.id, choice)}>{LABELS[choice]}</button>
							{/each}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		<!-- What stood out about each starred fellow, one line each below the cards, so a note never covers the cards. -->
		{#if starred.length}
			<div class="notes">
				<h3>What stood out</h3>
				<ul>
					{#each starred as row (row.id)}
						<li>
							<label for="why-{row.id}"><Who id={row.id} /></label>
							<textarea id="why-{row.id}" class="p-input" rows="1" value={standout(row.id)?.note ?? ''} maxlength="1000" title="Reviewers of their member application see this"
								on:change={event => noteStandout(row.id, week, event.currentTarget.value)}></textarea>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</section>

	<section class="p-card">
		<header><h2>{cohort.facilitatorIds.length === 1 ? 'Facilitator' : 'Facilitators'}</h2><button type="button" class="p-btn small" title="Every session this week: who can make it and who is covering" on:click={board}>Availability and cover</button></header>
		<ul class="p-list">
			{#each cohort.facilitatorIds as id (id)}
				{@const out = away(id)}
				<li class="fac">
					<span class="grow">
						<strong><Who {id} /></strong>
						{#if out}<span class="p-small p-bad">Can’t make it{out.cover ? ', asked for cover' : ''}</span>
						{:else if confirmed(id)}<span class="p-small p-ok">Can make it</span>
						{:else}<span class="p-small p-muted">Not answered</span>{/if}
					</span>
				</li>
			{/each}
			{#each covers as id (id)}
				<li class="fac"><span class="grow"><strong><Who {id} /></strong><span class="p-small p-muted">Covering this session</span></span></li>
			{/each}
		</ul>
	</section>

	<dl class="facts">
		<div><dt>When</dt><dd>{longDay(session.start)}, {time(session.start)} – {time(session.end ?? session.start)}</dd></div>
		<div><dt>Room</dt><dd>{cohort.room}</dd></div>
		<div><dt>Materials</dt><dd><a class="p-link" href="/aisf/">Curriculum</a></dd></div>
	</dl>
{#if scanning}
	<Scanner
		title="{cohortId}, {weekLabel(week)}"
		expected={expected.map(row => ({ id: row.id, name: name(row.id) }))}
		everyone={$db.people.filter(p => p.cohortId).map(p => ({ id: p.id, name: p.name }))}
		{present}
		checkIn={scanIn}
		on:close={() => ((scanning = false), (joined = []))}
	/>
{/if}
</div>

<style>
	.count { margin-left: auto; }
	.slack { display: inline-flex; flex-wrap: wrap; gap: 4px 16px; align-items: center; }
	.pick { display: flex; flex-wrap: wrap; gap: 8px; }
	/* One small card per fellow, as many across as fit. */
	.people { list-style: none; margin: 0; padding: 12px; display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); gap: 10px; }
	.people li { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 10px 12px; border: 1px solid var(--maia-border); border-radius: 8px; background: var(--maia-canvas); }
	.who { display: flex; flex-direction: column; min-width: 0; padding-right: 20px; }
	/* A round photo (initials until it loads) with a green tick once they are here. */
	.top { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.face { position: relative; flex: none; }
	.face :global(.p-avatar) { width: 40px; height: 40px; border-radius: 50%; font-size: 13px; }
	.face::after {
		content: '\f00c'; font: 900 9px/1 'Font Awesome 6 Free'; position: absolute; right: -2px; bottom: -2px; display: grid; place-items: center;
		width: 16px; height: 16px; border-radius: 50%; background: var(--p-ok); color: #fff; border: 2px solid var(--maia-canvas);
		transform: scale(0); transition: transform 180ms cubic-bezier(0.2, 0.9, 0.3, 1.3);
	}
	.face.in::after { transform: scale(1); }
	@media (prefers-reduced-motion: reduce) { .face::after { transition: none; } }

	.who strong { font-weight: 600; }
	.notes { padding: 4px 12px 14px; }
	.notes h3 { font-size: 14px; margin: 0 0 8px; }
	.notes ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.notes li { display: grid; grid-template-columns: 180px minmax(0, 1fr); align-items: start; gap: 12px; }
	.notes label { padding-top: 6px; font-size: 14px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.notes textarea { font-size: 13px; padding: 5px 8px; min-height: 32px; resize: vertical; field-sizing: content; }
	@media (max-width: 640px) { .notes li { grid-template-columns: 1fr; gap: 2px; } .notes label { padding-top: 0; } }
	/* Away at another session: shown so nobody wonders where they are, with nothing to press. */
	.away { color: var(--maia-muted); opacity: 0.6; border-style: dashed; }
	.away .who strong { font-weight: 400; }
	.star { position: absolute; top: 4px; right: 4px; color: var(--maia-muted); font-size: 13px; padding: 4px; border-radius: 4px; transition: color 120ms ease; }
	.star:hover, .star.on { color: var(--p-warn); }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
	.marks { display: flex; margin-top: auto; }
	.marks button { flex: 1; }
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
	.marks .absent.on { background: var(--p-bad); border-color: var(--p-bad); }
	:global(.dark) .marks button.on { color: #14121a; }
	.fac { display: flex; align-items: center; gap: 12px; }
	.fac .grow { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
	.fac strong { font-weight: 600; }
	.facts { display: flex; flex-wrap: wrap; gap: 10px 32px; margin: 0; font-size: 14px; }
	.facts dt { font-size: 13px; color: var(--maia-muted); }
	.facts dd { margin: 0; }
</style>
