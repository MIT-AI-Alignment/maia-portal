<script lang="ts">
	import Select from '$lib/portal/components/Select.svelte';
	import { db, peopleById } from '$lib/portal/store';
	import { currentWeek } from '$lib/portal/model';
	import { WEEKS, sessionOf, weekLabel } from '$lib/portal/aisf';
	import { shortDay } from '$lib/portal/format';
	import { answerHtml } from '$lib/portal/rich';

	// Averages are shown only from three responses up, so no rating can be traced to one fellow.
	const MINIMUM = 3;
	const QUESTIONS = [['readings', 'Content'], ['facilitation', 'Discussions'], ['session', 'Enjoyed overall']] as const;
	const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

	let week = currentWeek();
	$: cards = $db.cohorts
		.map(cohort => {
			const forms = $db.forms.filter(f => f.week === week && f.cohortId === cohort.id);
			return {
				cohort, count: forms.length, start: sessionOf($db, cohort.id, week).start,
				scores: forms.length >= MINIMUM ? QUESTIONS.map(([key, label]) => ({ label, value: average(forms.map(f => f[key])) })) : null,
				// What fellows wrote, longest first, without their names.
				updates: forms.map(f => f.takeaway.trim()).filter(Boolean).sort((a, b) => b.length - a.length),
				other: forms.map(f => f.improve.trim()).filter(Boolean).sort((a, b) => b.length - a.length),
				vibes: forms.map(f => f.vibes?.trim() ?? '').filter(Boolean).sort((a, b) => b.length - a.length)
			};
		})
		.sort((a, b) => a.start.localeCompare(b.start));
	$: all = $db.forms.filter(f => f.week === week);
</script>

<div class="p-stack">
	<div class="p-row">
		<Select bind:value={week} label="Week" options={WEEKS.map(n => ({ value: n, label: weekLabel(n) }))} />
		<span class="p-small p-muted">
			{all.length} responses{#if all.length >= MINIMUM}, session {average(all.map(f => f.session)).toFixed(1)} / 7{/if}
		</span>
	</div>

	<div class="cards">
		{#each cards as card (card.cohort.id)}
			<section class="p-card p-pad">
				<h3><a class="p-link" href="?view=cohorts&cohort={card.cohort.id}" title="Follow this cohort through the term">{card.cohort.id}</a> <span class="p-muted">{card.cohort.facilitatorIds.map(id => $peopleById.get(id)?.name.split(' ')[0]).join(', ')}</span></h3>
				<p class="p-small p-muted">{shortDay(card.start)}, {card.count} {card.count === 1 ? 'response' : 'responses'}</p>
				{#if card.scores}
					<dl>
						{#each card.scores as score}
							<dt>{score.label}</dt>
							<dd>
								<span class="meter" aria-hidden="true"><span style="width: {(score.value / 7) * 100}%"></span></span>
								<span class="p-num">{score.value.toFixed(1)} / 7</span>
							</dd>
						{/each}
					</dl>
				{:else}
					<p class="p-small p-muted wait">{card.count ? `Only ${card.count} so far.` : 'No responses yet.'} Averages appear once {MINIMUM} fellows have answered, so nobody’s rating can be singled out.</p>
				{/if}
				{#if card.updates.length}
					<h4>Takeaways <span class="p-muted">{card.updates.length}</span></h4>
					<ul class="said">{#each card.updates as text}<li class="p-answer">{@html answerHtml(text)}</li>{/each}</ul>
				{/if}
				{#if card.other.length}
					<h4>Curriculum and facilitator feedback <span class="p-muted">{card.other.length}</span></h4>
					<ul class="said">{#each card.other as text}<li class="p-answer">{@html answerHtml(text)}</li>{/each}</ul>
				{/if}
				{#if card.vibes.length}
					<h4>Vibes box <span class="p-muted">{card.vibes.length}</span></h4>
					<ul class="said">{#each card.vibes as text}<li class="p-answer">{@html answerHtml(text)}</li>{/each}</ul>
				{/if}
			</section>
		{/each}
	</div>
</div>

<style>
	.week { width: auto; }
	.cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
	h3 { font-size: 15px; }
	h3 span { font-weight: 400; margin-left: 4px; }
	p { margin: 2px 0 0; }
	dl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 16px; margin: 14px 0 0; font-size: 14px; }
	dd { margin: 0; display: flex; align-items: center; gap: 10px; }
	.meter { width: 96px; height: 4px; border-radius: 2px; background: var(--maia-border); overflow: hidden; }
	.meter span { display: block; height: 100%; background: var(--maia-accent); }
	.wait { margin-top: 14px; }
	h4 { font-size: 13px; font-weight: 600; margin: 18px 0 6px; }
	h4 span { font-weight: 400; margin-left: 4px; }
	/* Each comment is set off by a rule down its left, like a quotation. */
	.said { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; font-size: 14px; line-height: 1.5; }
	.said li { padding-left: 10px; border-left: 2px solid color-mix(in srgb, var(--maia-accent) 40%, transparent); overflow-wrap: anywhere; }
	@media (max-width: 700px) { .cards { grid-template-columns: 1fr; } }
</style>
