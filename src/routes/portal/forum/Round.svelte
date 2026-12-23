<script lang="ts">
	// One forecasting round. Until its first answer is known: every question to answer, how far you are and who the
	// forecasters are, never what they said. After that: the board, then each question.
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { tweened } from 'svelte/motion';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Faces from '$lib/portal/components/Faces.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import DateField from '$lib/portal/components/DateField.svelte';
	import RangeForecast from '$lib/portal/components/RangeForecast.svelte';
	import RoundAnswers from '$lib/portal/components/RoundAnswers.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { shortDay } from '$lib/portal/format';
	import Explainer from './Explainer.svelte';
	import RoundRules from './RoundRules.svelte';
	import { can, type Question } from '$lib/portal/model';
	import { answerOf, closing, dayKeyOf, dayNumberOf, entrants, forecasters, inRound, roundBoard, settled, type Round } from '$lib/portal/rounds';
	import { LEAST_CHANCE, MOST, signed } from '$lib/portal/scoring';
	import { SOURCES } from '$lib/portal/rounds/welcome-2027';
	import { db, me, peopleById, resolveQuestion } from '$lib/portal/store';

	export let round: Round;

	$: person = $me!;
	$: canSettle = can(person.role, 'resolve');
	$: asked = inRound($db.questions, round.id);
	$: closed = Date.parse(round.closes) < Date.now();
	$: done = new Set($db.forecasts.filter(f => f.personId === person.id).map(f => f.questionId));
	$: answered = asked.filter(q => done.has(q.id)).length;
	$: inAll = entrants(round.id, $db.questions, $db.forecasts);
	$: started = forecasters(round.id, $db.questions, $db.forecasts);
	$: known = asked.filter(settled);
	$: ranked = closed && known.length > 0;
	$: next = asked.filter(q => !settled(q) && q.settles).map(q => q.settles!).sort()[0];
	$: board = roundBoard(round.id, $db.questions, $db.forecasts);
	// Settled questions first, latest on top, then by the day each answer is due.
	$: listed = closed ? [...asked].sort((a, b) => Number(settled(b)) - Number(settled(a)) || (settled(a) ? (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? '') : (a.settles ?? '').localeCompare(b.settles ?? ''))) : asked;

	// The board opens as it stood before the latest answers, then the new points come in and people move to their new places.
	const fill = tweened(0, { duration: 1100, easing: cubicOut });
	let moved = false;
	let still = false;
	onMount(() => {
		how = !matchMedia('(max-width: 900px)').matches;
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (still) {
			void fill.set(1, { duration: 0 });
			moved = true;
			return;
		}
		const start = setTimeout(() => void fill.set(1), 500);
		const move = setTimeout(() => (moved = true), 1200);
		return () => [start, move].forEach(clearTimeout);
	});
	$: latest = known.map(q => q.resolvedAt ?? '').sort().at(-1);
	$: rows = moved ? board : [...board].sort((a, b) => a.before.rank - b.before.rank || b.before.points - a.before.points);
	const shown = (row: (typeof board)[number], f: number) => signed(row.before.points + (row.points - row.before.points) * f);
	// A question's bar grows up from the zero line for points earned and down for points lost, both on the one scale from -30 to 10.
	const part = (points: number) => (points / (MOST - LEAST_CHANCE)) * 100;
	const bar = (value: number) => (value >= 0 ? `bottom: ${100 - part(MOST)}%; height: ${Math.max(2, part(value))}%` : `top: ${part(MOST)}%; height: ${Math.max(2, part(-value))}%`);
	/** How many places someone moved with the latest answers. */
	const change = (row: (typeof board)[number]) => (known.length > 0 && known.some(q => q.resolvedAt !== latest) ? row.before.rank - row.rank : 0);
	const nameOf = (id: string) => $peopleById.get(id)?.name ?? 'Someone';

	let explain = false;
	/** The question the explainer is about: the first that asks for a number. */
	$: sample = asked.find(q => q.ask?.kind === 'number' && !settled(q)) ?? asked.find(q => q.ask?.kind === 'number');
	/** The explainer starts open beside the questions, and closed on a phone, where it would push them down. */
	let how = true;
	let results: Record<string, string> = {};
	function settle(q: Question) {
		const typed = results[q.id];
		const value = q.ask!.kind === 'date' ? dayNumberOf(typed) : Number(typed);
		if (typed && Number.isFinite(value)) resolveQuestion(q.id, value);
	}
	const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
</script>

<div class="named"><div class="top"><h2 class="name-of">{round.name}</h2><Heart on="round:{round.id}" />{#if round.by}<span class="p-small p-muted">Curated by <Who id={round.by.id} fallback={round.by.name} /></span>{/if}</div><a class="p-link p-small" href="/portal/forum/?tab=forecasts" title="Every set of forecasts">All forecasts</a></div>
{#if ranked}
	<section class="p-card board">
		<header>
			<h2>Leaderboard</h2>
			<button title="Show or hide how points are worked out" type="button" class="p-link p-small" aria-expanded={explain} on:click={() => (explain = !explain)}>{explain ? 'Hide scoring details' : 'Scoring details'}</button>
		</header>
		{#if explain}<div class="p-pad told">{#if sample}<Explainer question={sample} />{/if}<RoundRules /></div>{/if}
		<p class="p-small p-muted so">{known.length} of {asked.length} answers are in{#if next}, and the next is due by {shortDay(next)}{/if}.</p>
		<ol>
			{#each rows as row (row.personId)}
				{@const place = moved ? row.rank : row.before.rank}
				<li class:me={row.personId === person.id} class="rank-{known.length ? place : 0}" animate:flip={{ duration: still ? 0 : 700, easing: cubicOut }}>
					<span class="place p-num">{known.length ? place : ''}</span>
					<Avatar id={row.personId} name={nameOf(row.personId)} />
					<span class="name"><Who id={row.personId} />{#if moved && change(row)}<span class="p-small {change(row) > 0 ? 'p-ok' : 'p-muted'}">{change(row) > 0 ? 'up' : 'down'} {Math.abs(change(row))}</span>{/if}</span>
					<span class="cells">
						{#each row.each as value, index}
							{@const fresh = asked[index].resolvedAt === latest}
							<button type="button" class:open={value === undefined} title="{asked[index].title} {value === undefined ? 'No answer yet' : `${answerOf(asked[index])}, ${signed(value)} points`}" aria-label="{asked[index].title} {value === undefined ? 'No answer yet' : `${signed(value)} points`}" on:click={() => go(asked[index].id)}>
								{#if value !== undefined}<i class:lost={value < 0} style={bar(value * (fresh ? $fill : 1))}></i>{/if}
							</button>
						{/each}
					</span>
					<strong class="p-num points">{known.length ? shown(row, $fill) : ''}</strong>
				</li>
			{:else}
				<li class="none p-muted">Nobody answered every question in time.</li>
			{/each}
		</ol>
	</section>
{/if}

<div class={ranked ? 'after' : 'p-grid two'}>
	<div class="p-stack questions">
		{#each listed as question (question.id)}
			<article class="p-card" id={question.id}>
				<div class="p-pad">
					<div class="asks"><h3>{question.title}</h3><Heart on="question:{question.id}" /></div>
					<p class="p-small detail">{question.detail}</p>
					{#if question.today && !closed}<p class="p-small p-muted detail">{question.today}</p>{/if}
					{#if SOURCES[question.id] && !closed}<p class="p-small sources">{#each SOURCES[question.id] as [name, url] (url)}<a class="p-link" href={url} target="_blank" rel="noopener">{name}</a>{/each}</p>{/if}
					{#if closed || settled(question)}<RoundAnswers {question} people={inAll} />{:else}<RangeForecast {question} />{/if}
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
	</div>

	{#if !ranked}
		<div class="p-stack side">
			<section class="p-card">
				<div class="p-pad">
					<p class="tally"><strong class="p-num">{answered}</strong> of {asked.length} answered</p>
					<div class="steps">
						{#each asked as question}<button type="button" class:on={done.has(question.id)} title={question.title} aria-label="{question.title} {done.has(question.id) ? 'Answered' : 'Not answered'}" on:click={() => go(question.id)}></button>{/each}
					</div>
					<p class="p-small p-muted">{closed ? `Answers closed ${shortDay(round.closes)}. ${next ? `Scores come in on ${shortDay(next)}.` : ''}` : `${answered === asked.length ? '' : `Answer all ${asked.length} to be ranked. `}You can change your answers until this closes ${closing(round)}. Answers are scored on ${next ? shortDay(next) : 'the day they settle'}.`}</p>
				</div>
			</section>
			<section class="p-card">
				<header><h2>Forecasters</h2><span class="p-num p-muted">{started.length}</span></header>
				<div class="p-pad who">
					<Faces peek ids={started} />
					{#if !started.length}<span class="p-muted">Nobody has started yet.</span>{/if}
				</div>
			</section>
			<section class="p-card">
				<header><h2>How scoring works</h2><button title="Show or hide how scoring works" type="button" class="p-link p-small" aria-expanded={how} on:click={() => (how = !how)}>{how ? 'Hide' : 'Show'}</button></header>
				{#if how}
					<div class="p-pad">
						{#if sample}<Explainer question={sample} />{/if}
						<button title="Show or hide the formulas" type="button" class="p-link p-small rules" aria-expanded={explain} on:click={() => (explain = !explain)}>{explain ? 'Hide scoring details' : 'Scoring details'}</button>
						{#if explain}<RoundRules />{/if}
					</div>
				{/if}
			</section>
		</div>
	{/if}
</div>

<style>
	.named { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 16px; margin: 4px 0 16px; }
	.name-of { margin: 0; font-size: 24px; font-weight: 600; text-transform: none; letter-spacing: -0.01em; }
	.top { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; }
	.asks { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
	h3 { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.35; text-transform: none; letter-spacing: 0; }
	article { scroll-margin-top: 72px; }
	.detail { margin: 6px 0 0; max-width: 70ch; }
	.sources { display: flex; flex-wrap: wrap; gap: 2px 16px; margin: 6px 0 0; }
	footer { display: flex; justify-content: flex-end; padding: 0 16px 10px; color: var(--maia-muted); }
	details[open] { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	summary { cursor: pointer; font-weight: 600; list-style: none; }
	summary::-webkit-details-marker { display: none; }
	summary:hover { color: var(--maia-ink); }
	.typed { display: inline-flex; align-items: center; gap: 4px; }
	.typed .p-input { width: 90px; min-height: 0; height: 26px; }

	.side { position: sticky; top: 24px; max-height: calc(100vh - 48px); overflow-y: auto; }
	.told { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 16px 40px; }
	.tally { margin: 0; }
	.tally strong { font-size: 28px; font-weight: 600; letter-spacing: -0.03em; margin-right: 4px; }
	.steps { display: flex; gap: 4px; margin: 10px 0; }
	.steps button { flex: 1; height: 20px; padding: 0; border: 0; background: linear-gradient(var(--maia-border), var(--maia-border)) center / 100% 8px no-repeat; cursor: pointer; }
	.steps button.on { background-image: linear-gradient(var(--maia-accent), var(--maia-accent)); }
	.steps button:hover { background-size: 100% 14px; }
	.steps + p { margin: 0; }
	.rules { margin: 14px 0 8px; }
	.who { display: flex; flex-wrap: wrap; gap: 6px; }

	.board { margin-bottom: 20px; }
	.so { margin: 0; padding: 12px 16px 4px; }
	ol { list-style: none; margin: 0; padding: 0 0 8px; }
	li { display: grid; grid-template-columns: 26px auto minmax(110px, 1fr) minmax(0, 420px) 76px; align-items: center; gap: 12px; padding: 7px 16px; }
	li.none { display: block; }
	li.me { background: var(--p-mark); }
	.place { text-align: right; color: var(--maia-muted); }
	.name { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
	.name :global(.p-who) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.name .p-small { flex: none; }
	.points { text-align: right; font-size: 17px; font-weight: 600; }
	.rank-1 .points { font-size: 26px; letter-spacing: -0.02em; }
	.rank-1 .place, .rank-2 .place, .rank-3 .place { color: var(--maia-ink); font-weight: 600; }
	.rank-2 .points, .rank-3 .points { font-size: 21px; }
	/* One column per question, filled to the points it earned. */
	.cells { display: flex; gap: 3px; height: 40px; }
	.cells button { position: relative; flex: 1; min-width: 0; padding: 0; border: 0; border-radius: 3px; overflow: hidden; cursor: pointer; background: color-mix(in srgb, var(--maia-accent) 16%, var(--maia-card)); }
	.cells button.open { background: color-mix(in srgb, var(--maia-border) 60%, transparent); }
	.cells button:hover { outline: 1px solid var(--maia-ink); }
	.cells button:not(.open)::after { content: ''; position: absolute; left: 0; right: 0; top: 25%; height: 1px; background: color-mix(in srgb, var(--maia-ink) 35%, transparent); }
	.cells i { position: absolute; left: 0; right: 0; background: var(--maia-accent); }
	.cells i.lost { background: var(--p-bad); }
	@media (min-width: 1100px) { .after .questions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; } }
	@media (max-width: 900px) { .side { position: static; grid-row: 1; max-height: none; } }
	@media (max-width: 640px) {
		li { grid-template-columns: 20px auto minmax(0, 1fr) auto; gap: 6px 10px; padding: 9px 12px; }
		.cells { grid-column: 1 / -1; grid-row: 2; }
	}
</style>
