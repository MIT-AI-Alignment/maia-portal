<script lang="ts">
	// Every session in a week, one card each: who is facilitating, whether each has said they can
	// make it, and who is covering the session. Cover is for the whole session: whoever covers joins
	// it. Arranging cover happens on Slack; this board is where the answers are kept.
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { answerSession, coverSession, db, me, requestCover } from '$lib/portal/store';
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
			const facilitators = cohort.facilitatorIds.map(id => ({
				id,
				state: cohort.away?.some(item => item.week === week && item.personId === id) ? 'no'
					: cohort.confirmed?.some(item => item.week === week && item.personId === id) ? 'yes' : 'unknown'
			}));
			const covers = (cohort.covers ?? []).filter(item => item.week === week).map(item => item.personId);
			// Someone asked for cover: can't make it, and the session needs another facilitator.
			const short = !!cohort.away?.some(item => item.week === week && item.cover);
			const askedByMe = !!cohort.away?.some(item => item.week === week && item.cover && item.personId === person.id);
			return {
				cohort, session, facilitators, covers, short, askedByMe, needs: short && !covers.length, mine: cohort.facilitatorIds.includes(person.id),
				expected: $db.people.filter(p => p.cohortId === cohort.id).length + joining.length - elsewhere.length,
				came: attended($db, cohort.id, week).size
			};
		})
		.sort((a, b) => Number(b.mine) - Number(a.mine) || a.session.start.localeCompare(b.session.start));
	// The summary leaves out the example cohort.
	$: counted = cards;
	$: every = counted.flatMap(card => card.facilitators);
	$: count = (state: string) => every.filter(f => f.state === state).length;
	$: needing = counted.filter(card => card.needs).length;
	$: past = (start: string) => start < new Date().toISOString();
	$: offers = counted.filter(card => !card.short && card.covers.length).length;
	const answer = (cohortId: string, current: string, value: 'yes' | 'no') => answerSession(cohortId, week, current === value ? null : value);
</script>

<div class="p-stack">
	<div class="bar">
		<Select bind:value={week} label="Week" options={WEEKS.map(n => ({ value: n, label: weekLabel(n) }))} />
		<span class="p-small p-muted">
			{count('yes')} can make it, {count('no')} can’t, {count('unknown')} not answered, <span class:p-bad={needing}>{needing} {needing === 1 ? 'session needs' : 'sessions need'} cover</span>{#if offers}, {offers} with cover offered{/if}
		</span>
	</div>

	<!-- Every card the same size: the session, its facilitators, then one line at the foot for the
	     numbers and the one thing to do. Cover is for the whole session; anyone can offer ahead of time,
	     and once a facilitator can't make it whoever offered is covering. -->
	<ul class="board">
		{#each cards as card (card.cohort.id)}
			<li class="p-card card" class:mine={card.mine}>
				<div class="top">
					<button type="button" class="name" title="Open this session’s attendance" on:click={() => open(card.cohort.id, week)}>{card.cohort.id}</button>
					<span class="p-small p-muted">{shortDay(card.session.start)}, {time(card.session.start)}</span>
				</div>
				<p class="p-small p-muted room">{card.cohort.room}{#if card.mine}, yours{/if}</p>

				<ul class="facs">
					{#each card.facilitators as fac (fac.id)}
						<li>
							<span class="who"><Who id={fac.id} /></span>
							<!-- On your own row: whether you can make it. Press again to clear. -->
							{#if fac.id === person.id}
								<span class="answer" role="group" aria-label="Can you make {card.cohort.id} this week?">
									<button type="button" class:on={fac.state === 'yes'} aria-pressed={fac.state === 'yes'} title="Say you can run this session. Click again to clear." on:click={() => answer(card.cohort.id, fac.state, 'yes')}>Can make it</button>
									<button type="button" class="no" class:on={fac.state === 'no'} aria-pressed={fac.state === 'no'} title="Say you can’t run this session. If it needs someone else, press Request cover. Click again to clear." on:click={() => answer(card.cohort.id, fac.state, 'no')}>Can’t</button>
								</span>
							{:else}
								<span class="p-small state {fac.state}">{fac.state === 'yes' ? 'Can make it' : fac.state === 'no' ? 'Can’t make it' : 'Not answered'}</span>
							{/if}
						</li>
					{/each}
					{#if card.covers.length || card.short}
						<li class="coverline">
							<span class="who p-small">{#if card.covers.length}{card.short ? 'Covering' : 'Offered'}: {#each card.covers as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}{:else}&nbsp;{/if}</span>
							{#if card.needs}<span class="p-small state no">Needs cover</span>{/if}
						</li>
					{/if}
				</ul>

				<div class="foot">
					<span class="p-small p-muted">{card.expected} expected{#if past(card.session.start)}, {card.came} came{/if}</span>
					{#if card.mine}
						<!-- Asking for cover also says you can't make it; press again to take the request back. -->
						<button type="button" class="request" class:on={card.askedByMe} aria-pressed={card.askedByMe}
							title={card.askedByMe ? 'You asked for cover. Click to take the request back.' : 'Ask for someone to cover this session. Arrange the details on Slack.'}
							on:click={() => requestCover(card.cohort.id, week, !card.askedByMe)}>Request cover</button>
					{:else if canCover}
						{@const offered = card.covers.includes(person.id)}
						<!-- One button that stays put: purple while you are offering, press again to take it back. -->
						<button type="button" class="offer" class:on={offered} class:urgent={card.needs} aria-pressed={offered}
							title={offered ? 'You offered to cover this session. Click to take it back.' : card.needs ? 'This session needs cover. Click to offer.' : 'Offer to cover this session if a facilitator can’t make it'}
							on:click={() => coverSession(card.cohort.id, week, !offered)}>Offer cover</button>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</div>

<style>
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
	/* Every row as tall as its tallest card, so the cards line up. */
	.board { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); grid-auto-rows: 1fr; gap: 12px; }
	.card { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px 0; min-width: 0; }
	.card.mine { border-color: var(--maia-accent); }
	.top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
	.name { font-weight: 650; font-size: 15px; color: var(--maia-ink); }
	.name:hover { color: var(--maia-accent); text-decoration: underline; }
	.room { margin: 0; }
	.facs { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
	.facs li { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 20px; }
	.who { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
	.coverline .who { font-size: 13px; color: var(--maia-muted); }
	.state { flex: none; color: var(--maia-muted); }
	.state.yes { color: var(--p-ok); }
	.state.no { color: var(--p-bad); }
	/* The foot sits at the bottom of every card: the numbers, and the one action. */
	.foot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 40px; }
	.offer {
		height: 24px; padding: 0 10px; font-size: 12px; border-radius: 5px; color: var(--maia-ink); border: 1px solid var(--maia-border);
		transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
	}
	.offer:hover { background: var(--p-hover); border-color: var(--maia-accent); }
	.offer.urgent { border-color: var(--p-bad); }
	.offer.on { background: var(--maia-accent); border-color: var(--maia-accent); color: #fff; font-weight: 600; }
	.offer.on:hover { filter: brightness(1.08); }
	:global(.dark) .offer.on { color: #14121a; }
	/* Your own row: Can make it or Can't make it beside your name. One press sets it, another clears it. */
	.answer { display: inline-flex; flex: none; }
	.answer button {
		height: 22px; padding: 0 7px; font-size: 11.5px; color: var(--maia-muted); border: 1px solid var(--maia-border); margin-left: -1px;
		transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
	}
	@media (max-width: 860px) { .answer button { height: 34px; padding: 0 10px; font-size: 12.5px; } }
	.answer button:first-child { border-radius: 5px 0 0 5px; margin-left: 0; }
	.answer button:last-child { border-radius: 0 5px 5px 0; }
	.answer button:hover { background: var(--p-hover); color: var(--maia-ink); }
	.answer button.on { position: relative; background: var(--p-ok); border-color: var(--p-ok); color: #fff; font-weight: 600; }
	.answer button.no.on { background: var(--p-bad); border-color: var(--p-bad); }
	/* Request cover sits at the foot, where others' cards have Offer cover. */
	.request {
		height: 24px; padding: 0 10px; font-size: 12px; border-radius: 5px; color: var(--maia-ink); border: 1px solid var(--maia-border);
		transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
	}
	.request:hover { background: var(--p-hover); border-color: var(--p-bad); }
	.request.on { background: var(--p-bad); border-color: var(--p-bad); color: #fff; font-weight: 600; }
	:global(.dark) :is(.request, .answer button).on { color: #14121a; }
</style>
