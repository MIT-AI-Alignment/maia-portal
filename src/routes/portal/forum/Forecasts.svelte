<script lang="ts">
	import DateField from '$lib/portal/components/DateField.svelte';
	import { page } from '$app/stores';
	import Round from './Round.svelte';
	import { ROUNDS, inRound, loose, progress } from '$lib/portal/rounds';
	import ForecastControl from '$lib/portal/components/ForecastControl.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { askQuestion, db, me, removeQuestion, resolveQuestion } from '$lib/portal/store';
	import Select from '$lib/portal/components/Select.svelte';
	import { can, type Question } from '$lib/portal/model';
	import { MINIMUM_RESOLVED, brier, mean, median, scored, standings } from '$lib/portal/brier';
	import { percent, shortDay } from '$lib/portal/format';
	import BrierChart from '$lib/portal/components/BrierChart.svelte';

	/** Set by the forum page's Ask a question button; cleared here when the question is posted or cancelled. */
	export let asking = false;
	/** For people the rest of the forum isn't open to yet: the rounds, without the questions members ask. */
	export let roundsOnly = false;

	const nowIso = new Date().toISOString();

	$: person = $me!;
	$: canResolve = can(person.role, 'resolve');
	$: mine = new Map($db.forecasts.filter(f => f.personId === person.id).map(f => [f.questionId, f.p]));
	// The rounds everyone answers in full, newest first, then the questions members ask one at a time.
	$: rounds = ROUNDS.filter(round => inRound($db.questions, round.id).length);
	const linked = $page.url.hash.slice(1);
	let picked = $page.url.searchParams.get('set') ?? (linked && !$db.questions.find(q => q.id === linked)?.round ? 'open' : '');
	$: if (asking) picked = 'open';
	$: round = picked === 'open' && !roundsOnly ? undefined : rounds.find(one => one.id === picked) ?? rounds[0];
	function pick(set: string) {
		picked = set;
		if (set !== 'open') asking = false;
		const url = new URL($page.url);
		url.searchParams.set('set', set);
		url.hash = '';
		history.replaceState(history.state, '', url);
	}
	const left = (id: string, d: typeof $db) => {
		const far = progress(d, person, ROUNDS.find(one => one.id === id)!);
		return far && far.done < far.total ? ` (${far.done} of ${far.total})` : '';
	};

	$: questions = loose($db.questions);
	$: open = questions.filter(q => q.outcome === undefined).sort((a, b) => a.closes.localeCompare(b.closes));
	$: resolved = questions.filter(q => q.outcome !== undefined).sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? ''));
	$: crowd = (question: Question) => {
		const values = $db.forecasts.filter(f => f.questionId === question.id).map(f => f.p);
		return { median: median(values), count: values.length };
	};

	$: record = scored(person.id, questions, $db.forecasts);
	$: myScore = mean(record.map(item => item.score));
	$: board = standings($db.people.map(p => p.id), questions, $db.forecasts, MINIMUM_RESOLVED);
	$: standing = board.find(row => row.personId === person.id);
	$: rank = board.findIndex(row => row.personId === person.id) + 1;
	const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value).toFixed(3);
	const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
	// The side lists scroll inside their card until someone asks for the whole list.
	let allRecord = false;
	let allBoard = false;
	let explain = false;

	const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
	const blank = () => ({ title: '', detail: '', closes: '', topic: 'AI' as 'AI' | 'MAIA' });
	let question = blank();
	let problem = '';
	function ask() {
		problem = askQuestion(question) ?? '';
		if (problem) return;
		question = blank();
		asking = false;
	}
	function cancel() {
		problem = '';
		asking = false;
	}
	const pickTopic = (value: unknown) => (question.topic = value as 'AI' | 'MAIA');
</script>

	{#if roundsOnly ? rounds.length > 1 : rounds.length}
		<div class="sets" role="tablist">
			{#each rounds as one (one.id)}<button role="tab" type="button" title="The set everyone answers in full" aria-selected={round?.id === one.id} on:click={() => pick(one.id)}>{one.name}{left(one.id, $db)}</button>{/each}
			{#if !roundsOnly}<button role="tab" type="button" title="Yes-or-no questions members ask" aria-selected={!round} on:click={() => pick('open')}>Members’ questions ({open.length})</button>{/if}
		</div>
	{/if}
	{#if round}
		{#key round.id}<Round {round} />{/key}
	{:else if roundsOnly}
		<p class="p-card p-empty">No questions yet.</p>
	{:else}
	{#if asking}
		<form class="p-card ask" on:submit|preventDefault={ask}>
			<header><h2>Ask a question</h2></header>
			<div class="p-pad p-stack">
				<label class="p-field"><span>Question, answerable yes or no</span>
					<input class="p-input" bind:value={question.title} required maxlength="200" />
				</label>
				<label class="p-field"><span>How it resolves</span>
					<textarea class="p-input" rows="3" bind:value={question.detail} required maxlength="1000"></textarea>
				</label>
				<div class="askrow">
					<div class="p-field"><span>Forecasting closes</span><DateField min={tomorrow} bind:value={question.closes} label="Forecasting closes" /></div>
					<div class="p-field"><span>About</span><Select value={question.topic} label="About" options={[{ value: 'AI', label: 'AI' }, { value: 'MAIA', label: 'MAIA' }]} on:change={event => pickTopic(event.detail)} /></div>
				</div>
				{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
				<div class="askbuttons">
					<button title="Publish the question so people can forecast it" type="submit" class="p-btn primary">Post question</button>
					<button title="Close without posting" type="button" class="p-btn" on:click={cancel}>Cancel</button>
				</div>
			</div>
		</form>
	{/if}

		<div class="p-grid two">
			<div class="p-stack questions">
					{#each open as question (question.id)}
						{@const closed = question.closes < nowIso}
						{@const stats = crowd(question)}
						{@const forecast = mine.has(question.id)}
						<article class="p-card" id={question.id}>
							<div class="p-pad">
								<h3 class="title">{question.title}</h3>
								<p class="p-small p-muted meta">{question.topic}, {closed ? 'closed' : 'closes'} {shortDay(question.closes)}{#if question.authorId}, asked by <Who id={question.authorId} fallback="a member" />{/if}</p>
								<p class="p-small p-muted detail">{question.detail}</p>
								<ForecastControl {question} />
							</div>
							<footer class="p-small p-muted">
								<span class="foot-right">
									{#if question.authorId === person.id && stats.count === (forecast ? 1 : 0) && !canResolve}
										<button title="Take your question back. Only possible before others forecast it." type="button" class="p-btn small quiet" on:click={() => removeQuestion(question.id)}>Withdraw</button>
									{/if}
									{#if canResolve}
										<details class="resolve">
											<summary title="Settle this question as yes or no">Resolve</summary>
											<button title="Close the question as Yes and score everyone’s forecasts" type="button" class="p-btn small" on:click={() => resolveQuestion(question.id, true)}>Yes</button>
											<button title="Close the question as No and score everyone’s forecasts" type="button" class="p-btn small" on:click={() => resolveQuestion(question.id, false)}>No</button>
											<button title="Delete this question and its forecasts" type="button" class="p-btn small quiet" on:click={() => removeQuestion(question.id)}>Delete</button>
										</details>
									{/if}
								</span>
							</footer>
						</article>
					{:else}
						<p class="p-card p-empty">No open questions.</p>
					{/each}
					{#if resolved.length}
					<section class="p-card">
						<header><h2>Resolved questions</h2></header>
						<div class="p-table-wrap">
							<table class="p-table">
								<thead><tr><th>Question</th><th>Outcome</th><th>You</th><th>Median</th><th>Your Brier</th></tr></thead>
								<tbody>
									{#each resolved as question (question.id)}
										{@const p = mine.get(question.id)}
										{@const stats = crowd(question)}
										<tr>
											<td class="fill"><span class="p-clamp">{question.title}</span><span class="p-cut p-small p-muted">Resolved {shortDay(question.resolvedAt ?? '')}</span></td>
											<td class:p-ok={question.outcome} class:p-bad={!question.outcome}>{question.outcome ? 'Yes' : 'No'}</td>
											<td class="p-num">{p === undefined ? '–' : percent(p)}</td>
											<td class="p-num">{stats.median === undefined ? '–' : percent(stats.median)}</td>
											<td class="p-num">{p === undefined ? '–' : brier(p, !!question.outcome).toFixed(3)}</td>
										</tr>
									{:else}
										<tr><td colspan="5" class="p-muted">No question has resolved yet.</td></tr>
									{/each}
								</tbody>
							</table>
						</div>
					</section>
					{/if}
			</div>

			<div class="p-stack">
				<section class="p-card">
					<header>
						<h2>Your record</h2>
						{#if record.length > 3}<button title={allRecord ? 'Go back to a short list that scrolls' : 'Show the whole list on the page'} type="button" class="p-btn small quiet" on:click={() => (allRecord = !allRecord)}>{allRecord ? 'Show less' : 'Show all'}</button>{/if}
					</header>
					{#if record.length}
						<p class="total">
							<strong class="p-num">{myScore?.toFixed(3)}</strong>
							<span class="p-small p-muted">mean Brier score across {count(record.length, 'resolved question')}</span>
						</p>
						<div class="p-pad chart"><BrierChart items={record} /></div>
						<p class="p-small p-muted against">
							{#if standing}Against the room <span class="p-num">{signed(standing.skill)}</span>, rank {rank} of {board.length}.
							{:else}You join the leaderboard at {MINIMUM_RESOLVED} resolved questions that others also forecast.{/if}
						</p>
						<div class="scroll short" class:all={allRecord}>
							<ul class="p-list">
								{#each [...record].reverse() as item (item.question.id)}
									<li class="mine-row">
										<span class="q">{item.question.title}</span>
										<span class="p-small p-muted">You said <span class="p-num">{percent(item.p)}</span>, it resolved <span class:p-ok={item.question.outcome} class:p-bad={!item.question.outcome}>{item.question.outcome ? 'Yes' : 'No'}</span>, Brier <span class="p-num">{item.score.toFixed(3)}</span></span>
									</li>
								{/each}
							</ul>
						</div>
					{:else}
						<p class="p-pad p-muted">Your score appears once a question you forecast resolves.</p>
					{/if}
				</section>

				<section class="p-card">
					<header>
						<h2>Leaderboard</h2>
						<span class="more">
							{#if board.length > 6}<button title={allBoard ? 'Go back to a short list that scrolls' : 'Show the whole board on the page'} type="button" class="p-btn small quiet" on:click={() => (allBoard = !allBoard)}>{allBoard ? 'Show less' : 'Show all'}</button>{/if}
							<button title="Show or hide how the leaderboard is worked out" type="button" class="p-link p-small" aria-expanded={explain} on:click={() => (explain = !explain)}>{explain ? 'Hide scoring' : 'How it is scored'}</button>
						</span>
					</header>
					{#if explain}
						<ul class="p-pad how p-small">
							<li>Each forecast is compared with the others on the same question: their average Brier score minus yours. Easy questions earn nothing, because everyone gets them right.</li>
							<li>Your average of that is “against the room”. Above zero beats the room.</li>
							<li>The range is where your true level probably lies (90%). It narrows as you forecast more.</li>
							<li>The board is ordered by the low end of the range, so a short lucky run does not top it.</li>
							<li>You appear after {MINIMUM_RESOLVED} resolved questions. Forecasts lock when a question closes, and only your last one counts.</li>
						</ul>
					{/if}
					<div class="scroll p-table-wrap" class:all={allBoard}>
						<table class="p-table board">
							<thead><tr><th>#</th><th class="l">Forecaster</th><th title="Others’ average Brier minus yours, on the same questions">Against the room</th><th>Brier</th><th title="Resolved questions forecast">N</th></tr></thead>
							<tbody>
								{#each board as row, index (row.personId)}
									<tr class:me={row.personId === person.id}>
										<td class="p-num">{index + 1}</td>
										<td class="l"><Who id={row.personId} /></td>
										<td class="p-num" title="Probably between {signed(row.low)} and {signed(row.high)}">{signed(row.skill)}</td>
										<td class="p-num">{row.brier.toFixed(3)}</td>
										<td class="p-num p-muted">{row.count}</td>
									</tr>
								{:else}
									<tr><td colspan="5" class="p-muted l">Nobody has {MINIMUM_RESOLVED} resolved questions yet.</td></tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			</div>
		</div>

	{/if}

<style>
	.sets { display: flex; gap: 4px; margin: -4px 0 16px; }
	.sets button { height: 30px; padding: 0 12px; border: 0; border-radius: 6px; background: none; color: var(--maia-muted); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
	.sets button:hover { color: var(--maia-ink); }
	.sets button[aria-selected='true'] { background: var(--p-hover); color: var(--maia-ink); }
	.ask { max-width: 720px; margin-bottom: 20px; }
	.askrow { display: grid; grid-template-columns: 220px 200px; gap: 16px; }
	.askbuttons { display: flex; gap: 8px; }

	.questions article { scroll-margin-top: 72px; }
	.title { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.35; text-transform: none; letter-spacing: 0; }
	.meta { margin: 4px 0 0; }
	.detail { margin: 8px 0 0; white-space: pre-wrap; }


	.how { list-style: disc; margin: 0; padding-left: 34px; display: flex; flex-direction: column; gap: 6px; }
	footer { display: flex; justify-content: flex-end; padding: 0 16px 10px; }
	footer:not(:has(button, summary)) { display: none; }
	.foot-right, .more { display: inline-flex; align-items: center; gap: 10px; }
	.resolve { display: inline-flex; align-items: center; gap: 6px; }
	.resolve summary { cursor: pointer; font-weight: 600; list-style: none; }
	.resolve summary::-webkit-details-marker { display: none; }
	.resolve summary:hover { color: var(--maia-ink); }
	.resolve[open] summary { margin-right: 2px; }

	.total { display: flex; align-items: baseline; gap: 10px; margin: 0; padding: 12px 16px 0; }
	.total strong { font-size: 24px; font-weight: 600; }
	.chart { padding-bottom: 0; }
	.against { margin: 0; padding: 8px 16px 12px; }
	.scroll { max-height: 340px; overflow-y: auto; }
	.scroll.short { max-height: 200px; }
	.scroll.all { max-height: none; }
	.mine-row { display: flex; flex-direction: column; gap: 2px; }
	.q { font-size: 14px; }
	.board thead th { position: sticky; top: 0; background: var(--maia-card); z-index: 1; }
	.board td, .board th { padding-top: 7px; padding-bottom: 7px; }
	tr.me td { background: var(--p-mark); }
	@media (max-width: 520px) {
		.askrow { grid-template-columns: 1fr; }
	}
</style>
