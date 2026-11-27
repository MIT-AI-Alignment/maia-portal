<script lang="ts">
	import DateField from '$lib/portal/components/DateField.svelte';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { askQuestion, db, me, peopleById, placeForecast, removeQuestion, resolveQuestion } from '$lib/portal/store';
	import Select from '$lib/portal/components/Select.svelte';
	import { can, type Question } from '$lib/portal/model';
	import { MINIMUM_RESOLVED, brier, mean, median, scored, standings } from '$lib/portal/brier';
	import { percent, shortDay } from '$lib/portal/format';
	import BrierChart from '$lib/portal/components/BrierChart.svelte';

	const nowIso = new Date().toISOString();
	let tab: 'open' | 'resolved' = 'open';
	// Slider positions that have not been saved yet, by question id.
	let drafts: Record<string, number> = {};

	$: person = $me!;
	$: canResolve = can(person.role, 'resolve');
	$: mine = new Map($db.forecasts.filter(f => f.personId === person.id).map(f => [f.questionId, f.p]));
	$: open = $db.questions.filter(q => q.outcome === undefined).sort((a, b) => a.closes.localeCompare(b.closes));
	$: resolved = $db.questions.filter(q => q.outcome !== undefined).sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? ''));
	$: crowd = (question: Question) => {
		const values = $db.forecasts.filter(f => f.questionId === question.id).map(f => f.p);
		return { median: median(values), count: values.length };
	};

	$: record = scored(person.id, $db.questions, $db.forecasts);
	$: myScore = mean(record.map(item => item.score));
	$: board = standings($db.people.map(p => p.id), $db.questions, $db.forecasts, MINIMUM_RESOLVED);
	$: standing = board.find(row => row.personId === person.id);
	const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value).toFixed(3);

	// Members add questions of their own.
	$: canAsk = can(person.role, 'jobs');
	const blank = () => ({ title: '', detail: '', closes: '', topic: 'AI' as 'AI' | 'MAIA' });
	let asking = false;
	let question = blank();
	let problem = '';
	let explain = false;
	const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
	function ask() {
		problem = askQuestion(question) ?? '';
		if (problem) return;
		question = blank();
		asking = false;
	}
	const pickTopic = (value: unknown) => (question.topic = value as 'AI' | 'MAIA');
	$: rank = board.findIndex(row => row.personId === person.id) + 1;

	const value = (id: string, saved: Map<string, number>, pending: Record<string, number>) =>
		Math.round((pending[id] ?? saved.get(id) ?? 0.5) * 100);
	function save(id: string) {
		placeForecast(id, drafts[id] ?? mine.get(id) ?? 0.5);
		delete drafts[id];
		drafts = drafts;
	}
</script>

<svelte:head><title>Forecasting | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Forecasting<PageHelp /></h1>
		</div>
		{#if canAsk && !asking}<button title="Write a yes-or-no question for everyone to forecast" type="button" class="p-btn primary" on:click={() => (asking = true)}>Ask a question</button>{/if}
	</div>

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
				<div class="askbuttons"><button title="Publish the question so members can forecast it" type="submit" class="p-btn primary">Post question</button><button title="Close without posting a question" type="button" class="p-btn" on:click={() => (asking = false)}>Cancel</button></div>
			</div>
		</form>
	{/if}

	<div class="p-grid two">
		<div>
			<div class="p-tabs" role="tablist">
				<button role="tab" aria-selected={tab === 'open'} on:click={() => (tab = 'open')}>Open ({open.length})</button>
				<button role="tab" aria-selected={tab === 'resolved'} on:click={() => (tab = 'resolved')}>Resolved ({resolved.length})</button>
			</div>

			{#if tab === 'open'}
				<div class="p-stack questions">
					{#each open as question (question.id)}
						{@const closed = question.closes < nowIso}
						{@const stats = crowd(question)}
						{@const current = value(question.id, mine, drafts)}
						<article class="p-card" id={question.id}>
							<div class="p-pad">
								<div class="p-row top">
									<h2>{question.title}</h2>
									<span class="p-small p-muted when">{closed ? 'Closed' : 'Closes'} {shortDay(question.closes)}</span>
								</div>
								<p class="p-small p-muted detail">{question.detail}</p>
								<div class="control" class:unset={!mine.has(question.id) && drafts[question.id] === undefined}>
									<output class="p-num" for="range-{question.id}">{current}<span>%</span></output>
									<div class="track">
										<input
											id="range-{question.id}" type="range" min="1" max="99" value={current} disabled={closed}
											style="--fill: {current}%" aria-label="Your probability for: {question.title}"
											on:input={event => (drafts = { ...drafts, [question.id]: Number(event.currentTarget.value) / 100 })}
										/>
										{#if mine.has(question.id) && stats.median !== undefined}
											<span class="median" style="left: {stats.median * 100}%" title="Community median {percent(stats.median)}"></span>
										{/if}
										<div class="ends p-small p-muted"><span>No</span><span>Yes</span></div>
									</div>
									{#if !closed}
										<button title="Save your probability for this question. You can change it until it closes." type="button" class="p-btn primary" disabled={drafts[question.id] === undefined && mine.has(question.id)} on:click={() => save(question.id)}>
											{mine.has(question.id) ? 'Update' : 'Forecast'}
										</button>
									{/if}
								</div>
							</div>
							<footer class="p-small p-muted">
								<span>
									{#if mine.has(question.id)}
										Community median <span class="p-num">{stats.median === undefined ? 'n/a' : percent(stats.median)}</span> across {stats.count} forecasts
										{#if drafts[question.id] !== undefined}, unsaved change{/if}
									{:else}
										{stats.count} forecasts so far. The median shows after you forecast.
									{/if}
								</span>
								<span class="foot-right">
									{#if question.authorId}<span>Asked by <Who id={question.authorId} fallback="a member" /></span>{/if}
									<span class="p-tag">{question.topic}</span>
									{#if question.authorId === person.id && stats.count === (mine.has(question.id) ? 1 : 0) && !canResolve}
										<button title="Take your question back. Only possible before others forecast it." type="button" class="p-link" on:click={() => removeQuestion(question.id)}>Withdraw</button>
									{/if}
									{#if canResolve}
										<details class="resolve">
											<summary>Resolve</summary>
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
				</div>
			{:else}
				<div class="p-card p-table-wrap">
					<table class="p-table">
						<thead><tr><th>Question</th><th>Outcome</th><th>You</th><th>Median</th><th>Your Brier</th></tr></thead>
						<tbody>
							{#each resolved as question (question.id)}
								{@const p = mine.get(question.id)}
								{@const stats = crowd(question)}
								<tr>
									<td>{question.title}<div class="p-small p-muted">Resolved {shortDay(question.resolvedAt ?? '')}</div></td>
									<td class:p-ok={question.outcome} class:p-bad={!question.outcome}>{question.outcome ? 'Yes' : 'No'}</td>
									<td class="p-num">{p === undefined ? '–' : percent(p)}</td>
									<td class="p-num">{stats.median === undefined ? '–' : percent(stats.median)}</td>
									<td class="p-num">{p === undefined ? '–' : brier(p, !!question.outcome).toFixed(3)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</div>

		<div class="p-stack">
			<section class="p-card">
				<header>
					<h2>Your record</h2>
					<span class="p-num">{myScore === undefined ? '' : myScore.toFixed(3)}</span>
				</header>
				<div class="p-pad">
					{#if record.length}
						<BrierChart items={record} />
						<p class="p-small p-muted">
							Mean Brier score across {record.length} resolved {record.length === 1 ? 'question' : 'questions'}.
							{#if standing}Against the room: <span class="p-num">{signed(standing.skill)}</span>, rank {rank} of {board.length}.
							{:else}You join the leaderboard at {MINIMUM_RESOLVED} resolved questions that others also forecast.{/if}
						</p>
					{:else}
						<p class="p-muted">Your score appears once a question you forecast resolves.</p>
					{/if}
				</div>
			</section>

			<section class="p-card">
				<header><h2>Leaderboard</h2><button title="Show or hide how the leaderboard is worked out" type="button" class="p-link p-small" aria-expanded={explain} on:click={() => (explain = !explain)}>{explain ? 'Hide' : 'How it is scored'}</button></header>
				{#if explain}
					<ul class="p-pad how p-small">
						<li>Each forecast is compared with the others on the same question: their average Brier score minus yours. Easy questions earn nothing, because everyone gets them right.</li>
						<li>Your average of that is “against the room”. Above zero beats the room.</li>
						<li>The range is where your true level probably lies (90%). It narrows as you forecast more.</li>
						<li>The board is ordered by the low end of the range, so a short lucky run does not top it.</li>
						<li>You appear after {MINIMUM_RESOLVED} resolved questions. Forecasts lock when a question closes, and only your last one counts.</li>
					</ul>
				{/if}
				<div class="p-table-wrap">
					<table class="p-table">
						<thead><tr><th>#</th><th class="l">Forecaster</th><th title="Others’ average Brier minus yours, on the same questions">Against the room</th><th>Brier</th><th>N</th></tr></thead>
						<tbody>
							{#each board.slice(0, 15) as row, index (row.personId)}
								<tr class:me={row.personId === person.id}>
									<td class="p-num">{index + 1}</td>
									<td class="l"><Who id={row.personId} /></td>
									<td class="p-num">{signed(row.skill)}<div class="p-small p-muted">{signed(row.low)} to {signed(row.high)}</div></td>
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
</div>

<style>
	.questions article { scroll-margin-top: 72px; }
	.ask { max-width: 720px; margin-bottom: 20px; }
	.askrow { display: grid; grid-template-columns: 200px 160px; gap: 16px; }
	.askbuttons { display: flex; gap: 8px; }
	.detail { white-space: pre-wrap; }
	.how { list-style: disc; margin: 0; padding-left: 34px; display: flex; flex-direction: column; gap: 6px; border-bottom: 1px solid var(--maia-border); }
	.top { align-items: flex-start; }
	.top h2 { font-size: 16px; line-height: 1.35; }
	.when { white-space: nowrap; padding-top: 2px; }
	.control { display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; gap: 16px; align-items: center; margin-top: 14px; }
	output { font-size: 28px; font-weight: 500; letter-spacing: -0.03em; line-height: 1; }
	output span { font-size: 15px; color: var(--maia-muted); margin-left: 1px; }
	.unset output { color: var(--maia-muted); }
	.track { position: relative; padding-top: 6px; }
	input[type='range'] {
		appearance: none; -webkit-appearance: none; display: block; width: 100%; height: 6px; border-radius: 3px; cursor: pointer;
		background: linear-gradient(to right, var(--maia-accent) var(--fill), var(--maia-border) var(--fill));
	}
	.unset input[type='range'] { background: var(--maia-border); }
	input[type='range']::-webkit-slider-thumb {
		-webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: var(--maia-card); border: 2px solid var(--maia-accent);
	}
	input[type='range']::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; background: var(--maia-card); border: 2px solid var(--maia-accent); }
	input[type='range']:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 4px; }
	input[type='range']:disabled { cursor: default; opacity: 0.6; }
	.median { position: absolute; top: 1px; width: 2px; height: 16px; margin-left: -1px; background: var(--maia-ink); pointer-events: none; }
	.ends { display: flex; justify-content: space-between; margin-top: 6px; }
	footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 8px 16px; border-top: 1px solid var(--maia-border); }
	.foot-right { display: inline-flex; align-items: center; gap: 10px; }
	.resolve { display: inline-flex; align-items: center; gap: 6px; }
	.resolve summary { cursor: pointer; font-weight: 600; list-style: none; }
	.resolve summary::-webkit-details-marker { display: none; }
	.resolve summary:hover { color: var(--maia-ink); }
	.resolve[open] { display: inline-flex; }
	.resolve[open] summary { margin-right: 2px; }
	tr.me td { background: var(--p-mark); }
	@media (max-width: 520px) {
		.askrow { grid-template-columns: 1fr; }
		.control { grid-template-columns: 64px minmax(0, 1fr); }
		.control .p-btn { grid-column: 1 / -1; }
	}
</style>
