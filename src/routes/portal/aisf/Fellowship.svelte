<script lang="ts">
	import SlackLink from '$lib/portal/components/SlackLink.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { cancelMakeup, db, me, peopleById, requestMakeup, submitWeeklyForm } from '$lib/portal/store';
	import { TERM, currentWeek, weekRange } from '$lib/portal/model';
	import { WEEKDAYS, clock, shortDay } from '$lib/portal/format';

	const SCALE = [1, 2, 3, 4, 5, 6, 7];
	// The same questions, in the same order, as the Airtable form "AISF weekly attendance & feedback".
	const QUESTIONS = [
		['readings', 'How informative/helpful was this week’s content?'],
		['facilitation', 'How engaging/interesting were the discussions?'],
		['session', 'How much did you enjoy the session overall?']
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
		form = existing ? { ...blank(), ...existing, vibes: existing.vibes ?? '' } : blank();
		saved = false;
	}
	let saved = false;

	function blank() {
		return { cohortId: '', session: 0, readings: 0, facilitation: 0, takeaway: '', improve: '', vibes: '' };
	}
	$: complete = form.session && form.readings && form.facilitation && form.takeaway.trim();
	function submit() {
		submitWeeklyForm({ ...form, week, cohortId: form.cohortId || cohort.id });
		saved = true;
	}

	$: others = $db.cohorts.filter(c => c.id !== cohort.id && c.track === cohort.track);
	// Make-ups: joining another cohort's session for one week. Recorded straight away.
	let to = '';
	let makeupWeek = currentWeek();
	$: makeups = $db.switches.filter(s => s.personId === person.id && s.kind === 'makeup').sort((a, b) => (a.week ?? 0) - (b.week ?? 0));
	function sendMakeup() {
		requestMakeup({ week: makeupWeek, to });
		to = '';
	}
	const label = (id: string) => {
		const c = $db.cohorts.find(item => item.id === id);
		return c ? `${c.id}, ${WEEKDAYS[c.day]} ${clock(c.time)}` : id;
	};
</script>

<div class="p-grid two">
	<div class="p-stack">
		<section class="p-card">
			<header>
				<h2>Weekly attendance and feedback</h2>
				<Select bind:value={week} label="Week" options={Array.from({ length: TERM.weeks }, (_, i) => ({ value: i + 1, label: `Week ${i + 1} (${shortDay(weekRange(i + 1).start)}–${shortDay(weekRange(i + 1).end)})` }))} />
			</header>
			<form class="p-pad p-stack" on:submit|preventDefault={submit}>
				<label class="p-field">
					<span>Session</span>
					<Select bind:value={form.cohortId} label="Session attended" options={[{ value: '', label: `My cohort (${label(cohort.id)})` }, ...others.map(other => ({ value: other.id, label: `Make-up with ${label(other.id)}` }))]} />
					<span class="p-small p-muted">If this is a make-up session, choose the session you attended, not your regular one.</span>
				</label>
				<p class="p-small p-muted">For ratings, 1 is the lowest, 4 average and 7 the best.</p>
				{#each QUESTIONS as [key, question]}
					<fieldset class="p-field">
						<legend>{question}</legend>
						<div class="scale">
							<span class="p-small p-muted">Lowest</span>
							{#each SCALE as n}
								<label class:on={form[key] === n}>
									<input type="radio" name={key} value={n} bind:group={form[key]} />{n}
								</label>
							{/each}
							<span class="p-small p-muted">Best</span>
						</div>
					</fieldset>
				{/each}
				<label class="p-field">
					<span>What was your biggest update today (what did you learn or now see in a different way)?</span>
					<textarea class="p-input" bind:value={form.takeaway}></textarea>
				</label>
				<label class="p-field">
					<span>Any feedback on the curriculum or for your facilitators? (optional)</span>
					<textarea class="p-input" bind:value={form.improve}></textarea>
				</label>
				<label class="p-field">
					<span>Vibes box (optional)</span>
					<textarea class="p-input" bind:value={form.vibes}></textarea>
				</label>
				<div class="p-row">
					<span class="p-small p-muted">
						{#if saved}<span class="p-ok">Saved.</span>
						{:else if existing}Submitted {shortDay(existing.at)}. You can edit it.
						{:else}Facilitators see ratings only in aggregate, never your written answers by name.{/if}
					</span>
					<button title="Send your attendance and feedback for the week. You can edit it afterwards." class="p-btn primary" type="submit" disabled={!complete}>{existing ? 'Update' : 'Submit'}</button>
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
				{#if cohort.channels?.cohort}<li class="p-row"><span class="p-muted">Slack</span><span><SlackLink {...cohort.channels.cohort} /></span></li>{/if}
				<li class="p-row"><span class="p-muted">Facilitated by</span><span>{#each cohort.facilitatorIds as id, i}{i ? ', ' : ''}<Who {id} />{/each}</span></li>
				<li><span class="p-muted">With</span> {mates.map(p => p.name).join(', ')}</li>
			</ul>
		</section>

		<section class="p-card">
			<header><h2>Going to another session?</h2></header>
			<form class="p-pad p-stack" on:submit|preventDefault={sendMakeup}>
				<div class="makeup">
					<div class="p-field"><span>Week</span>
						<Select bind:value={makeupWeek} label="Week" options={Array.from({ length: TERM.weeks }, (_, i) => ({ value: i + 1, label: `Week ${i + 1}` }))} />
					</div>
					<div class="p-field"><span>Session</span>
						<Select bind:value={to} label="Session" placeholder="Choose a session" options={others.map(other => ({ value: other.id, label: label(other.id) }))} />
					</div>
				</div>
				<div><button title="Record that you will join this session for the week, so both facilitators know" class="p-btn primary" type="submit" disabled={!to}>Tell the facilitators</button></div>
			</form>
			{#if makeups.length}
				<ul class="p-list requests">
					{#each makeups as makeup (makeup.id)}
						<li class="p-row">
							<span>Week {makeup.week}: joining {label(makeup.to)}</span>
							<button title="Cancel this make-up. You are expected at your own cohort again." type="button" class="p-link" on:click={() => cancelMakeup(makeup.week ?? 0)}>Cancel</button>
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
	.makeup { display: grid; grid-template-columns: 0.7fr 1.3fr; gap: 12px; }
	.makeup > * { min-width: 0; }
	.requests { border-top: 1px solid var(--maia-border); }
</style>
