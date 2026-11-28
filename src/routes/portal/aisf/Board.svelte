<script lang="ts">
	// Every session in a week, one card each: who is facilitating, whether they have said they can
	// make it, and who is covering for anyone who cannot. Arranging cover happens on Slack; this
	// board is where the answers are kept.
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { answerSession, coverSession, db, me } from '$lib/portal/store';
	import { WEEKS, attended, movement, runsAisf, sessionOf, weekLabel } from '$lib/portal/aisf';
	import { shortDay, time } from '$lib/portal/format';

	export let week: number;
	/** Opens a session's attendance. */
	export let open: (cohortId: string, week: number) => void;

	$: person = $me!;
	$: canCover = runsAisf($db, person);
	$: cards = $db.cohorts
		.map(cohort => {
			const session = sessionOf($db, cohort.id, week);
			const { joining, elsewhere } = movement($db, cohort.id, week);
			const facilitators = cohort.facilitatorIds.map(id => {
				const out = cohort.away?.find(item => item.week === week && item.personId === id);
				const yes = cohort.confirmed?.some(item => item.week === week && item.personId === id);
				return { id, state: out ? (out.coverId ? 'covered' : 'uncovered') : yes ? 'yes' : 'unknown', coverId: out?.coverId };
			});
			return {
				cohort, session, facilitators, mine: cohort.facilitatorIds.includes(person.id),
				expected: $db.people.filter(p => p.cohortId === cohort.id).length + joining.length - elsewhere.length,
				came: attended($db, cohort.id, week).size
			};
		})
		.sort((a, b) => Number(b.mine) - Number(a.mine) || a.session.start.localeCompare(b.session.start));
	$: every = cards.flatMap(card => card.facilitators);
	$: count = (state: string) => every.filter(f => f.state === state).length;
	$: past = (start: string) => start < new Date().toISOString();
	const answer = (cohortId: string, current: string, value: 'yes' | 'no') =>
		answerSession(cohortId, week, (value === 'yes' ? current === 'yes' : current === 'covered' || current === 'uncovered') ? null : value);
</script>

<div class="p-stack">
	<div class="bar">
		<Select bind:value={week} label="Week" options={WEEKS.map(n => ({ value: n, label: weekLabel(n) }))} />
		<span class="p-small p-muted">
			{count('yes')} confirmed, {count('covered')} covered, <span class:p-warn={count('uncovered')}>{count('uncovered')} need cover</span>, {count('unknown')} not answered
		</span>
	</div>

	<ul class="board">
		{#each cards as card (card.cohort.id)}
			<li class="p-card" class:mine={card.mine}>
				<div class="top">
					<button type="button" class="name" title="Open this session’s attendance" on:click={() => open(card.cohort.id, week)}>{card.cohort.id}</button>
					<span class="p-small p-muted">{shortDay(card.session.start)}, {time(card.session.start)}</span>
				</div>
				<p class="p-small p-muted room">{card.cohort.room}{#if card.mine}, yours{/if}</p>

				<ul class="facs">
					{#each card.facilitators as fac (fac.id)}
						<li>
							<span class="state {fac.state}" title={fac.state === 'yes' ? 'Can make it' : fac.state === 'covered' ? 'Can’t make it, covered' : fac.state === 'uncovered' ? 'Can’t make it, needs cover' : 'Has not said yet'}>
								<i class="fa-solid {fac.state === 'yes' ? 'fa-check' : fac.state === 'covered' ? 'fa-right-left' : fac.state === 'uncovered' ? 'fa-xmark' : 'fa-minus'}" aria-hidden="true"></i>
							</span>
							<span class="who">
								<Who id={fac.id} />
								{#if fac.state === 'covered'}<span class="p-small p-muted">covered by <Who id={fac.coverId ?? ''} /></span>
								{:else if fac.state === 'uncovered'}<span class="p-small p-warn">can’t make it</span>
								{:else if fac.state === 'unknown'}<span class="p-small p-muted">not answered</span>{/if}
							</span>
							{#if fac.state === 'uncovered' && canCover && fac.id !== person.id && !past(card.session.start)}
								<button type="button" class="p-btn small" title="Record that you are running this session in their place" on:click={() => coverSession(card.cohort.id, week, fac.id, true)}>Cover</button>
							{:else if fac.state === 'covered' && fac.coverId === person.id}
								<button type="button" class="p-btn small quiet" title="You are no longer covering this session" on:click={() => coverSession(card.cohort.id, week, fac.id, false)}>Undo</button>
							{/if}
						</li>
					{/each}
				</ul>

				{#if card.mine}
					{@const self = card.facilitators.find(f => f.id === person.id)}
					<div class="answer" role="group" aria-label="Can you make {card.cohort.id} this week?">
						<button type="button" class:on={self?.state === 'yes'} aria-pressed={self?.state === 'yes'} title="Say you can run this session. Click again to clear." on:click={() => answer(card.cohort.id, self?.state ?? '', 'yes')}>Can make it</button>
						<button type="button" class="no" class:on={self?.state === 'covered' || self?.state === 'uncovered'} aria-pressed={self?.state === 'covered' || self?.state === 'uncovered'} title="Say you cannot run this session. Arrange cover on Slack. Click again to clear." on:click={() => answer(card.cohort.id, self?.state ?? '', 'no')}>Can’t make it</button>
					</div>
				{/if}

				<p class="p-small p-muted foot">{card.expected} expected{#if past(card.session.start)}, {card.came} came{/if}</p>
			</li>
		{/each}
	</ul>
</div>

<style>
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
	.board { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; align-items: start; }
	.board > li { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; }
	.board > li.mine { border-color: var(--maia-accent); }
	.top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
	.name { font-weight: 650; font-size: 15px; color: var(--maia-ink); }
	.name:hover { color: var(--maia-accent); text-decoration: underline; }
	.room { margin: -6px 0 0; }
	.facs { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.facs li { display: flex; align-items: center; gap: 8px; }
	.who { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 14px; }
	.state { flex: none; width: 20px; height: 20px; border-radius: 6px; display: grid; place-items: center; font-size: 10px; border: 1px solid var(--maia-border); color: var(--maia-muted); }
	.state.yes { background: var(--p-ok); border-color: var(--p-ok); color: #fff; }
	.state.covered { border-color: var(--p-ok); color: var(--p-ok); }
	.state.uncovered { background: var(--p-warn); border-color: var(--p-warn); color: #fff; }
	:global(.dark) .state:is(.yes, .uncovered) { color: #14121a; }
	.answer { display: flex; }
	.answer button {
		flex: 1; height: 28px; font-size: 13px; color: var(--maia-muted); border: 1px solid var(--maia-border); margin-left: -1px;
		transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
	}
	.answer button:first-child { border-radius: 6px 0 0 6px; margin-left: 0; }
	.answer button:last-child { border-radius: 0 6px 6px 0; }
	.answer button:hover { background: var(--p-hover); color: var(--maia-ink); }
	.answer button.on { position: relative; background: var(--p-ok); border-color: var(--p-ok); color: #fff; font-weight: 600; }
	.answer button.no.on { background: var(--p-warn); border-color: var(--p-warn); }
	:global(.dark) .answer button.on { color: #14121a; }
	.foot { margin: 0; padding-top: 8px; border-top: 1px solid var(--maia-border); }
</style>
