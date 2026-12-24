<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { db, me, canSee } from '$lib/portal/store';
	import { TERM, currentWeek, termOver, weekRange } from '$lib/portal/model';
	import { shortDay, when } from '$lib/portal/format';

	const nowIso = new Date().toISOString();
	const STATUS = { present: 'Present', makeup: 'Make-up', excused: 'Absent', absent: 'Absent' } as const;

	$: person = $me!;
	$: pastEvents = $db.events
		.filter(event => canSee(event.audience, person.role) && (event.end ?? event.start) < nowIso)
		.sort((a, b) => b.start.localeCompare(a.start));
	$: attended = pastEvents.filter(event => ($db.checkins[event.id] ?? []).includes(person.id));

	$: week = currentWeek();
	$: weeks = Array.from({ length: TERM.weeks }, (_, index) => {
		const number = index + 1;
		return {
			number,
			range: weekRange(number),
			entry: $db.register.find(r => r.personId === person.id && r.week === number),
			form: $db.forms.find(f => f.personId === person.id && f.week === number)
		};
	});
	$: sessionsHeld = weeks.filter(w => w.entry).length;
	$: sessionsAttended = weeks.filter(w => w.entry?.status === 'present' || w.entry?.status === 'makeup').length;
</script>

<svelte:head><title>Attendance | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Your attendance<PageHelp /></h1>
			<p class="p-muted">
				{attended.length} of {pastEvents.length} events{#if person.cohortId}, {sessionsAttended} of {sessionsHeld} AISF sessions{/if}.
				Organizers record check-ins. Ask one if something is missing.
			</p>
		</div>
	</div>

	<div class="p-stack">
		{#if person.cohortId}
			<section class="p-card">
				<header><h2>AISF {TERM.label}, Cohort {person.cohortId}</h2>{#if !termOver()}<a class="p-link p-small" href="/portal/aisf/">Weekly form</a>{/if}</header>
				<div class="p-table-wrap">
					<table class="p-table">
						<thead><tr><th>Week</th><th>Dates</th><th>Session</th><th>Weekly form</th></tr></thead>
						<tbody>
							{#each weeks as w}
								<tr>
									<td class="p-num">{w.number}</td>
									<td class="p-muted">{shortDay(w.range.start)}–{shortDay(w.range.end)}</td>
									<td>
										{#if w.entry}
											<span class:p-ok={w.entry.status === 'present' || w.entry.status === 'makeup'} class:p-bad={w.entry.status === 'absent' || w.entry.status === 'excused'}>{STATUS[w.entry.status]}</span>
										{:else}<span class="p-muted">{w.number >= week && !termOver() ? 'Upcoming' : 'Not marked'}</span>{/if}
									</td>
									<td>
										{#if w.form}<span class="p-ok">Submitted {shortDay(w.form.at)}</span>
										{:else if w.number === week && !termOver()}<a class="p-link" href="/portal/aisf/">Due this week</a>
										{:else if w.number < week || termOver()}<span class="p-muted">Missing</span>{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/if}

		<section class="p-card">
			<header><h2>Events</h2></header>
			<ul class="p-list">
				{#each pastEvents as event (event.id)}
					{@const went = ($db.checkins[event.id] ?? []).includes(person.id)}
					<li class="p-row">
						<div>
							<div class="title">{event.title}</div>
							<div class="p-small p-muted">{when(event.start, event.end)}</div>
						</div>
						<span class="p-small" class:p-ok={went} class:p-muted={!went}>{went ? 'Attended' : 'Not checked in'}</span>
					</li>
				{:else}
					<li class="p-muted">No past events yet.</li>
				{/each}
			</ul>
		</section>
	</div>
</div>

<style>
	.title { font-weight: 600; }
</style>
