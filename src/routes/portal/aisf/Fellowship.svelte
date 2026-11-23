<script lang="ts">
	import { cohortSize, db, me, peopleById, requestSwitch, submitWeeklyForm } from '$lib/portal/store';
	import { TERM, currentWeek, weekRange } from '$lib/portal/model';
	import { WEEKDAYS, clock, shortDay } from '$lib/portal/format';

	const SCALE = [1, 2, 3, 4, 5, 6, 7];
	const QUESTIONS = [
		['session', 'How valuable was the session overall?'],
		['readings', 'How useful were the readings?'],
		['facilitation', 'How well was the discussion facilitated?']
	] as const;

	$: person = $me!;
	$: cohort = $db.cohorts.find(c => c.id === person.cohortId)!;
	$: mates = $db.people.filter(p => p.cohortId === cohort.id && p.id !== person.id);

	let week = currentWeek();
	$: existing = $db.forms.find(f => f.personId === person.id && f.week === week);
	let form = blank();
	let loadedFor = '';
	// Load the saved answers whenever the selected week changes.
	$: if (loadedFor !== `${person.id}:${week}`) {
		loadedFor = `${person.id}:${week}`;
		form = existing ? { ...existing } : blank();
		saved = false;
	}
	let saved = false;

	function blank() {
		return { cohortId: '', session: 0, readings: 0, facilitation: 0, takeaway: '', improve: '' };
	}
	$: complete = form.session && form.readings && form.facilitation && form.takeaway.trim();
	function submit() {
		submitWeeklyForm({ ...form, week, cohortId: form.cohortId || cohort.id });
		saved = true;
	}

	let kind: 'makeup' | 'permanent' = 'makeup';
	let to = '';
	let makeupWeek = currentWeek();
	let reason = '';
	$: others = $db.cohorts.filter(c => c.id !== cohort.id && c.track === cohort.track);
	$: requests = $db.switches.filter(s => s.personId === person.id);
	function send() {
		requestSwitch({ kind, to, reason: reason.trim(), week: kind === 'makeup' ? makeupWeek : undefined });
		reason = '';
		to = '';
	}
	const label = (id: string) => {
		const c = $db.cohorts.find(item => item.id === id);
		return c ? `${c.id} · ${WEEKDAYS[c.day]} ${clock(c.time)}` : id;
	};
</script>

<div class="p-grid two">
	<div class="p-stack">
		<section class="p-card">
			<header>
				<h2>Weekly attendance and feedback</h2>
				<select class="p-input week" bind:value={week} aria-label="Week">
					{#each Array.from({ length: TERM.weeks }, (_, i) => i + 1) as n}
						<option value={n}>Week {n} ({shortDay(weekRange(n).start)}–{shortDay(weekRange(n).end)})</option>
					{/each}
				</select>
			</header>
			<form class="p-pad p-stack" on:submit|preventDefault={submit}>
				<label class="p-field">
					<span>Which session did you attend?</span>
					<select class="p-input" bind:value={form.cohortId}>
						<option value="">My cohort ({label(cohort.id)})</option>
						{#each others as other}<option value={other.id}>Makeup with {label(other.id)}</option>{/each}
					</select>
				</label>
				{#each QUESTIONS as [key, question]}
					<fieldset class="p-field">
						<legend>{question}</legend>
						<div class="scale">
							<span class="p-small p-muted">Not at all</span>
							{#each SCALE as n}
								<label class:on={form[key] === n}>
									<input type="radio" name={key} value={n} bind:group={form[key]} />{n}
								</label>
							{/each}
							<span class="p-small p-muted">Extremely</span>
						</div>
					</fieldset>
				{/each}
				<label class="p-field">
					<span>What idea from this week will stay with you?</span>
					<textarea class="p-input" bind:value={form.takeaway}></textarea>
				</label>
				<label class="p-field">
					<span>What would have made the session better? (optional)</span>
					<textarea class="p-input" bind:value={form.improve}></textarea>
				</label>
				<div class="p-row">
					<span class="p-small p-muted">
						{#if saved}<span class="p-ok">Saved.</span>
						{:else if existing}Submitted {shortDay(existing.at)}. You can edit it.
						{:else}Facilitators see ratings only in aggregate, never your written answers by name.{/if}
					</span>
					<button class="p-btn primary" type="submit" disabled={!complete}>{existing ? 'Update' : 'Submit'}</button>
				</div>
			</form>
		</section>
	</div>

	<div class="p-stack">
		<section class="p-card">
			<header><h2>Cohort {cohort.id}</h2><span class="p-small p-muted">{cohort.track}</span></header>
			<ul class="p-list">
				<li class="p-row"><span class="p-muted">Meets</span><span>{WEEKDAYS[cohort.day]}s, {clock(cohort.time)}</span></li>
				<li class="p-row"><span class="p-muted">Room</span><span>{cohort.room}</span></li>
				<li class="p-row"><span class="p-muted">Facilitated by</span><span>{cohort.facilitatorIds.map(id => $peopleById.get(id)?.name).join(', ')}</span></li>
				<li><span class="p-muted">With</span> {mates.map(p => p.name).join(', ')}</li>
			</ul>
		</section>

		<section class="p-card">
			<header><h2>Makeup or switch</h2></header>
			<form class="p-pad p-stack" on:submit|preventDefault={send}>
				<div class="choice">
					<label><input type="radio" bind:group={kind} value="makeup" /> One-time makeup</label>
					<label><input type="radio" bind:group={kind} value="permanent" /> Switch cohorts</label>
				</div>
				{#if kind === 'makeup'}
					<label class="p-field">
						<span>Week</span>
						<select class="p-input" bind:value={makeupWeek}>
							{#each Array.from({ length: TERM.weeks - currentWeek() + 1 }, (_, i) => i + currentWeek()) as n}<option value={n}>Week {n}</option>{/each}
						</select>
					</label>
				{/if}
				<label class="p-field">
					<span>Session</span>
					<select class="p-input" bind:value={to} required>
						<option value="" disabled>Choose a session</option>
						{#each others as other}
							{@const seats = other.capacity - cohortSize($db, other.id)}
							<option value={other.id} disabled={kind === 'permanent' && seats <= 0}>{label(other.id)}{kind === 'permanent' ? ` (${Math.max(seats, 0)} open)` : ''}</option>
						{/each}
					</select>
				</label>
				<label class="p-field"><span>Reason</span><input class="p-input" bind:value={reason} required /></label>
				<div><button class="p-btn" type="submit" disabled={!to || !reason.trim()}>Send request</button></div>
			</form>
			{#if requests.length}
				<ul class="p-list requests">
					{#each requests as request (request.id)}
						<li class="p-row">
							<span class="p-small">{request.kind === 'makeup' ? `Week ${request.week} makeup` : 'Switch'} to {request.to}</span>
							<span class="p-small" class:p-ok={request.status === 'approved'} class:p-bad={request.status === 'declined'} class:p-muted={request.status === 'pending'}>
								{request.status === 'pending' ? 'Waiting for exec' : request.status === 'approved' ? 'Approved' : 'Declined'}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
</div>

<style>
	.week { width: auto; min-height: 30px; padding: 2px 8px; font-size: 13px; }
	fieldset { border: 0; padding: 0; margin: 0; }
	legend { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
	.scale { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
	.scale label {
		display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 32px; border: 1px solid var(--maia-border);
		border-radius: 6px; cursor: pointer; font-family: 'IBM Plex Mono', monospace; font-size: 13px;
	}
	.scale label:hover { background: var(--p-hover); }
	.scale label.on { background: var(--maia-action); border-color: var(--maia-action); color: #fff; }
	.scale input { position: absolute; opacity: 0; pointer-events: none; }
	.scale label:focus-within { outline: 2px solid var(--maia-accent); outline-offset: 2px; }
	.choice { display: flex; gap: 16px; flex-wrap: wrap; font-size: 14px; }
	.choice input { accent-color: var(--maia-accent); margin-right: 4px; }
	.requests { border-top: 1px solid var(--maia-border); }
</style>
