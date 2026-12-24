<script lang="ts">
	// One forecasting round. Until it closes: every question to answer, how far you are and who the forecasters are.
	// After that each question with your own answer and, once they all have theirs, the leaderboard. Never what others said.
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { tweened } from 'svelte/motion';
	import Beside from '$lib/portal/components/Beside.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Faces from '$lib/portal/components/Faces.svelte';
	import FeedbackBox from '$lib/portal/components/FeedbackBox.svelte';
	import { feedbackCount } from '$lib/portal/feedback';
	import Heart from '$lib/portal/components/Heart.svelte';
	import DateField from '$lib/portal/components/DateField.svelte';
	import RangeForecast from '$lib/portal/components/RangeForecast.svelte';
	import RoundAnswers from '$lib/portal/components/RoundAnswers.svelte';
	import RoundQuestion from '$lib/portal/components/RoundQuestion.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { shortDay } from '$lib/portal/format';
	import Scoring from './Scoring.svelte';
	import { can, type Question } from '$lib/portal/model';
	import { closing, dayKeyOf, dayNumberOf, forecasters, inRound, roundBoard, settled, type Round } from '$lib/portal/rounds';
	import { signed } from '$lib/portal/scoring';
	import { db, me, peopleById, resolveQuestion } from '$lib/portal/store';

	export let round: Round;

	$: person = $me!;
	$: said = feedbackCount($db, person, { setId: round.id });
	$: canSettle = can(person.role, 'resolve');
	$: asked = inRound($db.questions, round.id);
	$: closed = Date.parse(round.closes) < Date.now();
	$: done = new Set($db.forecasts.filter(f => f.personId === person.id).map(f => f.questionId));
	$: answered = asked.filter(q => done.has(q.id)).length;
	$: started = forecasters(round.id, $db.questions, $db.forecasts);
	$: known = asked.filter(settled);
	$: ranked = closed && known.length > 0;
	$: all = known.length === asked.length;
	$: next = asked.filter(q => !settled(q) && q.settles).map(q => q.settles!).sort()[0];
	$: board = roundBoard(round.id, $db.questions, $db.forecasts);
	// Settled questions first, latest on top, then by the day each answer is due.
	$: listed = closed ? [...asked].sort((a, b) => Number(settled(b)) - Number(settled(a)) || (settled(a) ? (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? '') : (a.settles ?? '').localeCompare(b.settles ?? ''))) : asked;

	// The points count up from 0 when the board opens.
	const fill = tweened(0, { duration: 1100, easing: cubicOut });
	let still = false;
	onMount(() => {
		explain = !ranked && !matchMedia('(max-width: 900px)').matches;
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (still) {
			void fill.set(1, { duration: 0 });
			return;
		}
		const start = setTimeout(() => void fill.set(1), 300);
		return () => clearTimeout(start);
	});
	// Totals are drawn on one scale, from the lowest or 0 to the highest or 0.
	$: least = Math.min(0, ...board.map(row => row.points));
	$: span = Math.max(1, Math.max(0, ...board.map(row => row.points)) - least);
	const bar = (points: number, least: number, span: number) => `left: ${((Math.min(0, points) - least) / span) * 100}%; width: ${(Math.abs(points) / span) * 100}%`;
	const nameOf = (id: string) => $peopleById.get(id)?.name ?? 'Someone';

	/** The scoring rules start open beside the questions, and closed on a phone, where they would push the questions down, and on the leaderboard. */
	let explain = false;
	let results: Record<string, string> = {};
	function settle(q: Question) {
		const typed = results[q.id];
		const value = q.ask!.kind === 'date' ? dayNumberOf(typed) : Number(typed);
		if (typed && Number.isFinite(value)) resolveQuestion(q.id, value);
	}
	const go = (id: string, block: ScrollLogicalPosition = 'center') => document.getElementById(id)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block });
</script>

<div class="named"><div class="top"><h2 class="name-of">{round.name}</h2><Heart on="round:{round.id}" />{#if round.by}<span class="p-small p-muted">Curated by <Who id={round.by.id} fallback={round.by.name} /></span>{/if}</div><div class="top p-small"><a class="p-link" href="#feedback" title="Say what you think of this forecast set" on:click|preventDefault={() => go('feedback', 'start')}>Give feedback</a><a class="p-link" href="/portal/forum/?tab=forecasts" title="Every forecast set">All forecasts</a></div></div>
{#if ranked}
	<section class="p-card board">
		<header>
			<h2>Leaderboard</h2>
			<button title="Show or hide how points are worked out" type="button" class="p-link p-small" aria-expanded={explain} on:click={() => (explain = !explain)}>{explain ? 'Hide scoring details' : 'Scoring details'}</button>
		</header>
		{#if explain}<div class="p-pad"><Scoring /></div>{/if}
		{#if !all}<p class="p-small p-muted so">{known.length} of {asked.length} answers are in{#if next}, and the next is due by {shortDay(next)}{/if}. The leaderboard opens when all of them are.</p>
		{:else}
		<ol>
			{#each board as row (row.personId)}
				<li class:me={row.personId === person.id} class="rank-{row.rank}">
					<span class="place p-num">{row.rank}</span>
					<Avatar peek id={row.personId} name={nameOf(row.personId)} />
					<span class="name"><Who id={row.personId} /></span>
					<span class="total" aria-hidden="true"><i class:lost={row.points < 0} style={bar(row.points * $fill, least, span)}></i></span>
					<strong class="p-num points">{signed(row.points * $fill)}</strong>
				</li>
			{:else}
				<li class="none p-muted">Nobody answered every question in time.</li>
			{/each}
		</ol>
		{/if}
	</section>
{/if}

<div class={ranked ? 'after' : 'p-grid two'}>
	<div class="p-stack questions">
		{#each listed as question (question.id)}
			<article class="p-card" id={question.id}>
				<div class="p-pad">
					<RoundQuestion {question} {closed} />
					{#if closed || settled(question)}<RoundAnswers {question} />{:else}<RangeForecast {question} />{/if}
				</div>
				{#if canSettle && closed}
					<footer class="p-small">
						<details>
							<summary title={settled(question) ? 'Take the answer back' : 'Enter the answer and give out its points'}>{settled(question) ? 'Change' : 'Settle'}</summary>
							{#if settled(question)}
								<button type="button" class="p-btn small" title="Take the answer and its points back" on:click={() => resolveQuestion(question.id, null)}>Take answer back</button>
							{:else if !question.ask}
								<button type="button" class="p-btn small" title="The answer is yes" on:click={() => resolveQuestion(question.id, true)}>Yes</button>
								<button type="button" class="p-btn small" title="The answer is no" on:click={() => resolveQuestion(question.id, false)}>No</button>
							{:else}
								{#if question.ask.kind === 'date'}
									<DateField min={dayKeyOf(question.ask.min)} max={dayKeyOf(question.ask.max)} bind:value={results[question.id]} label="Answer" />
									{#if question.ask.over}<button type="button" class="p-btn small" title="It did not happen in time" on:click={() => resolveQuestion(question.id, question.ask?.max ?? null)}>{question.ask.over}</button>{/if}
								{:else}
									<span class="typed p-num">{question.ask.before ?? ''}<input class="p-input" inputmode="decimal" aria-label="Answer" bind:value={results[question.id]} />{question.ask.after ?? ''}</span>
								{/if}
								<button type="button" class="p-btn small" title="Save the answer and give out its points" disabled={!results[question.id]} on:click={() => settle(question)}>Settle</button>
							{/if}
						</details>
					</footer>
				{/if}
			</article>
		{/each}
		<section class="p-card talk" id="feedback">
			<header><h2>Feedback and suggestions</h2>{#if said}<span class="p-muted">{said}</span>{/if}</header>
			<div class="p-pad"><FeedbackBox about={{ setId: round.id }} {person} /></div>
		</section>
	</div>

	{#if !ranked}
		<Beside>
			<section class="p-card">
				<div class="p-pad">
					<p class="tally"><strong class="p-num">{answered}</strong><span>of {asked.length} answered</span></p>
					<div class="steps">
						{#each asked as question}<button type="button" class:on={done.has(question.id)} title={question.title} aria-label="{question.title} {done.has(question.id) ? 'Answered' : 'Not answered'}" on:click={() => go(question.id)}></button>{/each}
					</div>
					<p class="p-small p-muted">{closed ? `Answers closed ${shortDay(round.closes)}. ${next ? `Scores come in on ${shortDay(next)}.` : ''}` : `${answered === asked.length ? '' : `Answer all ${asked.length} to be ranked. `}You can change your answers until this forecast set closes ${closing(round)}. Answers are scored on ${next ? shortDay(next) : 'the day they settle'}.`}</p>
				</div>
			</section>
			<section class="p-card">
				<header><h2>Forecasters</h2><span class="p-num p-muted">{started.length}</span></header>
				<div class="p-pad who">
					<Faces apart ids={started} />
					{#if !started.length}<span class="p-muted">Nobody has started yet.</span>{/if}
				</div>
			</section>
			<section class="p-card">
				<header><h2>Scoring details</h2><button title="Show or hide the scoring rules" type="button" class="p-link p-small" aria-expanded={explain} on:click={() => (explain = !explain)}>{explain ? 'Hide' : 'Show'}</button></header>
				{#if explain}<div class="p-pad"><Scoring /></div>{/if}
			</section>
		</Beside>
	{/if}
</div>

<style>
	.named { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 16px; margin: 4px 0 16px; }
	.name-of { margin: 0; font-size: 24px; font-weight: 600; text-transform: none; letter-spacing: -0.01em; }
	.top { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
	article, .talk { scroll-margin-top: 72px; }
	footer { display: flex; justify-content: flex-end; padding: 0 16px 10px; color: var(--maia-muted); }
	details[open] { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	summary { cursor: pointer; font-weight: 600; list-style: none; }
	summary::-webkit-details-marker { display: none; }
	summary:hover { color: var(--maia-ink); }
	.typed { display: inline-flex; align-items: center; gap: 4px; }
	.typed .p-input { width: 90px; min-height: 0; height: 26px; }

	.tally { display: flex; align-items: center; gap: 4px; margin: 0; }
	.tally strong { font-size: 28px; font-weight: 600; line-height: 30px; letter-spacing: -0.03em; margin-right: 4px; }
	.steps { display: flex; gap: 4px; margin: 10px 0; }
	.steps button { flex: 1; height: 20px; padding: 0; border: 0; background: linear-gradient(var(--maia-border), var(--maia-border)) center / 100% 8px no-repeat; cursor: pointer; }
	.steps button.on { background-image: linear-gradient(var(--maia-accent), var(--maia-accent)); }
	.steps button:hover { background-size: 100% 14px; }
	.steps + p { margin: 0; }
	.who { display: flex; flex-wrap: wrap; gap: 6px; }

	.board { margin-bottom: 20px; }
	.so { margin: 0; padding: 12px 16px; }
	ol { list-style: none; margin: 0; padding: 0 0 8px; }
	li { display: grid; grid-template-columns: 26px auto minmax(110px, 1fr) minmax(0, 420px) 76px; align-items: center; gap: 12px; padding: 7px 16px; }
	li.none { display: block; }
	li.me { background: var(--p-mark); }
	.place { text-align: right; color: var(--maia-muted); }
	.name { display: flex; align-items: center; gap: 8px; min-width: 0; }
	.name :global(.p-who) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.points { text-align: right; font-size: 17px; font-weight: 600; }
	.rank-1 .points { font-size: 26px; letter-spacing: -0.02em; }
	.rank-1 .place, .rank-2 .place, .rank-3 .place { color: var(--maia-ink); font-weight: 600; }
	.rank-2 .points, .rank-3 .points { font-size: 21px; }
	.total { position: relative; height: 8px; }
	.total i { position: absolute; top: 0; height: 100%; min-width: 2px; border-radius: 2px; background: var(--maia-accent); }
	.total i.lost { background: var(--p-bad); }
	@media (min-width: 1100px) { .after .questions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; } .after .talk { grid-column: 1 / -1; } }
	@media (max-width: 640px) {
		li { grid-template-columns: 20px auto minmax(0, 1fr) auto; gap: 6px 10px; padding: 9px 12px; }
		.total { grid-column: 1 / -1; grid-row: 2; }
	}
</style>
