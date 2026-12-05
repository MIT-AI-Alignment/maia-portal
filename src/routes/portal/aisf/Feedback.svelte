<script lang="ts">
	// Feedback by session: one card for each session held, newest first, closed until opened.
	// Facilitators see their own cohorts' sessions; AISF directors and exec see every cohort's.
	// Filters for week and cohort are there for anyone who wants them, and start unset.
	import Select from '$lib/portal/components/Select.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, me } from '$lib/portal/store';
	import { can, currentWeek, directsAisf } from '$lib/portal/model';
	import { WEEKS, sessionOf, weekLabel } from '$lib/portal/aisf';
	import { shortDay } from '$lib/portal/format';
	import { answerHtml } from '$lib/portal/rich';
	import { slide } from 'svelte/transition';

	// Averages are shown only from three responses up, so no rating can be traced to one fellow.
	const MINIMUM = 3;
	const QUESTIONS = [['readings', 'Content'], ['facilitation', 'Discussions'], ['session', 'Enjoyed']] as const;
	const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

	$: everyone = directsAisf($db, $me ?? undefined) || can($me!.role, 'approvals');
	$: shown = everyone ? $db.cohorts : $db.cohorts.filter(c => c.facilitatorIds.includes($me!.id));
	let week = 0;
	let cohortId = '';
	let open = new Set<string>();
	const toggle = (key: string) => { open.has(key) ? open.delete(key) : open.add(key); open = open; };

	$: now = new Date().toISOString();
	$: sessions = shown
		.filter(cohort => !cohortId || cohort.id === cohortId)
		.flatMap(cohort => WEEKS.filter(n => (!week || n === week) && n <= currentWeek()).map(n => {
			const session = sessionOf($db, cohort.id, n);
			const forms = $db.forms.filter(f => f.week === n && f.cohortId === cohort.id);
			const said = (pick: (f: (typeof forms)[number]) => string | undefined) => forms.map(f => pick(f)?.trim() ?? '').filter(Boolean);
			return {
				key: `${cohort.id}:${n}`, cohort, week: n, start: session.start, count: forms.length,
				scores: forms.length >= MINIMUM ? QUESTIONS.map(([key, label]) => ({ label, value: average(forms.map(f => f[key])) })) : null,
				takeaways: said(f => f.takeaway), feedback: said(f => f.improve), vibes: said(f => f.vibes),
				// What the facilitators wrote about the session, from their reflection form.
				reflections: $db.reflections.filter(r => r.cohortId === cohort.id && r.week === n)
			};
		}))
		.filter(row => row.start <= now)
		.sort((a, b) => b.start.localeCompare(a.start) || a.cohort.id.localeCompare(b.cohort.id));
	// The count leaves out the example cohort, unless it is all there is (the example facilitator's own view).
	$: counted = sessions;
	$: responses = counted.reduce((sum, row) => sum + row.count, 0);
</script>

<div class="p-stack">
	<div class="bar">
		<Select bind:value={week} label="Week" options={[{ value: 0, label: 'All weeks' }, ...WEEKS.map(n => ({ value: n, label: weekLabel(n) }))]} />
		{#if shown.length > 1}
			<Select bind:value={cohortId} label="Cohort" options={[{ value: '', label: 'All cohorts' }, ...shown.map(c => ({ value: c.id, label: c.id }))]} />
		{/if}
		<span class="p-small p-muted">{counted.length} {counted.length === 1 ? 'session' : 'sessions'}, {responses} {responses === 1 ? 'response' : 'responses'}</span>
	</div>

	<!-- A card per session, closed until clicked; an open card grows in place. -->
	<ul class="cards">
		{#each sessions as row (row.key)}
			{@const isOpen = open.has(row.key)}
			<li class="p-card card" class:open={isOpen}>
				<button type="button" class="head" aria-expanded={isOpen} title={isOpen ? 'Hide what fellows wrote' : 'Show what fellows wrote'} on:click={() => toggle(row.key)}>
					<span class="top">
						<strong>{row.cohort.id}</strong>
						<span class="p-small p-muted">Week {row.week}, {shortDay(row.start)}</span>
						<i class="fa-solid fa-chevron-down twist" class:on={isOpen} aria-hidden="true"></i>
					</span>
					<span class="p-small p-muted">{row.count ? `${row.count} ${row.count === 1 ? 'response' : 'responses'}` : 'No responses'}{#if row.reflections.length}, facilitator reflection{/if}</span>
					<span class="scores">
						{#if row.scores}
							{#each row.scores as score}<span title="{score.label}, average out of 7"><span class="p-muted">{score.label}</span> <span class="p-num">{score.value.toFixed(1)}</span></span>{/each}
						{:else if row.count}<span class="p-muted" title="Averages appear once {MINIMUM} fellows have answered, so nobody’s rating can be singled out">Too few to average</span>{/if}
					</span>
				</button>
				{#if isOpen}
					<div class="body" transition:slide={{ duration: 160 }}>
						<p class="p-small p-muted">Facilitated by {#each row.cohort.facilitatorIds as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}</p>
						{#if !row.takeaways.length && !row.feedback.length && !row.vibes.length}<p class="p-small p-muted">No fellow wrote anything.</p>{/if}
						{#each [['Biggest update', row.takeaways], ['Feedback on the curriculum or facilitators', row.feedback], ['Vibes box', row.vibes]] as [title, list]}
							{#if list.length}
								<h4>{title} <span class="p-muted">{list.length}</span></h4>
								<ul class="said">{#each list as text}<li class="p-answer">{@html answerHtml(String(text))}</li>{/each}</ul>
							{/if}
						{/each}
						{#each row.reflections as reflection (reflection.id)}
							<div class="reflection">
								<h4>Facilitator reflection <span class="p-muted">by <Who id={reflection.by} fallback="a facilitator" /></span></h4>
								<p class="rated">
									{#each [['Discussion', reflection.discussion], ['Pacing', reflection.pacing], ['Engagement', reflection.engagement]] as [label, value]}<span title="{label}, out of 7"><span class="p-muted">{label}</span> <span class="p-num">{value}</span></span>{/each}
								</p>
								{#each [['Notes', reflection.notes], ['Curriculum', reflection.curriculum], ['Logistics', reflection.logistics], ['Vibes box', reflection.vibes]] as [label, text]}
									{#if text}<p class="said-by"><span class="p-small p-muted">{label}</span><span class="p-answer">{@html answerHtml(String(text))}</span></p>{/if}
								{/each}
							</div>
						{/each}
					</div>
				{/if}
			</li>
		{:else}
			<li class="p-empty">No sessions yet.</li>
		{/each}
	</ul>
</div>

<style>
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
	.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start; }
	@media (max-width: 700px) { .cards { grid-template-columns: 1fr; } }
	.card { min-width: 0; }
	.card.open { border-color: color-mix(in srgb, var(--maia-accent) 50%, var(--maia-border)); }
	.head { width: 100%; display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; text-align: left; color: var(--maia-ink); border-radius: inherit; }
	.head:hover { background: var(--p-hover); }
	.top { display: flex; align-items: baseline; gap: 8px; }
	.top strong { font-weight: 650; font-size: 15px; }
	.twist { margin-left: auto; font-size: 10px; color: var(--maia-muted); transition: transform 160ms ease; }
	.twist.on { transform: rotate(180deg); }
	.scores { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 13px; min-height: 19px; }
	.body { padding: 0 14px 14px; border-top: 1px solid var(--maia-border); }
	.body p { margin: 10px 0 0; }
	h4 { font-size: 13px; font-weight: 600; margin: 12px 0 6px; }
	h4 span { font-weight: 400; margin-left: 4px; }
	/* The facilitators' own view of the session, under what fellows wrote. */
	.reflection { margin-top: 14px; padding-top: 2px; border-top: 1px solid var(--maia-border); }
	.rated { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 13px; margin: 0 0 6px !important; }
	.said-by { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 10px; margin: 6px 0 0 !important; font-size: 14px; line-height: 1.5; }
	.said-by .p-small { padding-top: 2px; }
	/* Each comment is set off by a rule down its left, like a quotation. */
	.said { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; font-size: 14px; line-height: 1.5; }
	.said li { padding-left: 10px; border-left: 2px solid color-mix(in srgb, var(--maia-accent) 40%, transparent); overflow-wrap: anywhere; }
</style>
