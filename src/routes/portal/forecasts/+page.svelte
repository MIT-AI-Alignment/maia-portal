<script lang="ts">
	import { page } from '$app/stores';
	import DateField from '$lib/portal/components/DateField.svelte';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { askPoll, askQuestion, closePoll, db, me, placeForecast, removePoll, removeQuestion, resolveQuestion, votePoll } from '$lib/portal/store';
	import Select from '$lib/portal/components/Select.svelte';
	import { AUDIENCES, ROLES, can, mayAnswer, pollOpen, tally, type Poll, type Question, type Role } from '$lib/portal/model';
	import { MINIMUM_RESOLVED, brier, mean, median, scored, standings } from '$lib/portal/brier';
	import { percent, shortDay } from '$lib/portal/format';
	import BrierChart from '$lib/portal/components/BrierChart.svelte';

	const nowIso = new Date().toISOString();
	// Forecasting: yes-or-no questions scored when they resolve. Pulse: polls. Closed: both, once done.
	let tab: 'forecasting' | 'pulse' | 'closed' = $page.url.searchParams.get('tab') === 'pulse' ? 'pulse' : 'forecasting';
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
	$: openPolls = $db.polls.filter(p => pollOpen(p, nowIso));
	$: closedPolls = $db.polls.filter(p => !pollOpen(p, nowIso));

	$: record = scored(person.id, $db.questions, $db.forecasts);
	$: myScore = mean(record.map(item => item.score));
	$: board = standings($db.people.map(p => p.id), $db.questions, $db.forecasts, MINIMUM_RESOLVED);
	$: standing = board.find(row => row.personId === person.id);
	$: rank = board.findIndex(row => row.personId === person.id) + 1;
	const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value).toFixed(3);
	const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
	// The side lists scroll inside their card until someone asks for the whole list.
	let allRecord = false;
	let allBoard = false;
	let explain = false;

	// Members ask forecasting questions; anyone asks a poll, for their own role and up or a lower one.
	$: canForecastAsk = can(person.role, 'jobs');
	$: audiences = AUDIENCES.filter(a => ROLES[a.value].rank <= ROLES[person.role].rank);
	const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
	const blank = () => ({ title: '', detail: '', closes: '', topic: 'AI' as 'AI' | 'MAIA' });
	const blankPoll = () => ({ title: '', detail: '', options: ['', ''], audience: 'fellow' as Role, closes: '' });
	let asking: '' | 'forecast' | 'poll' = '';
	let question = blank();
	let poll = blankPoll();
	let problem = '';
	function start() {
		problem = '';
		asking = tab === 'pulse' || !canForecastAsk ? 'poll' : 'forecast';
	}
	function ask() {
		problem = (asking === 'poll' ? askPoll(poll) : askQuestion(question)) ?? '';
		if (problem) return;
		tab = asking === 'poll' ? 'pulse' : 'forecasting';
		question = blank();
		poll = blankPoll();
		asking = '';
	}
	const pickTopic = (value: unknown) => (question.topic = value as 'AI' | 'MAIA');
	const pickAudience = (value: unknown) => (poll.audience = value as Role);
	const audienceOf = (item: Poll) => AUDIENCES.find(a => a.value === item.audience)?.label ?? '';

	const value = (id: string, saved: Map<string, number>, pending: Record<string, number>) =>
		Math.round((pending[id] ?? saved.get(id) ?? 0.5) * 100);
	function save(id: string) {
		placeForecast(id, drafts[id] ?? mine.get(id) ?? 0.5);
		delete drafts[id];
		drafts = drafts;
	}
</script>

<svelte:head><title>Questions | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div><h1>Questions<PageHelp /></h1></div>
	</div>

	<div class="bar">
		<div class="p-tabs" role="tablist">
			<button role="tab" title="Yes-or-no questions you give a probability for" aria-selected={tab === 'forecasting'} on:click={() => (tab = 'forecasting')}>Forecasting ({open.length})</button>
			<button role="tab" title="Polls: pick one answer" aria-selected={tab === 'pulse'} on:click={() => (tab = 'pulse')}>Pulse ({openPolls.length})</button>
			<button role="tab" title="Resolved questions and closed polls" aria-selected={tab === 'closed'} on:click={() => (tab = 'closed')}>Closed ({resolved.length + closedPolls.length})</button>
		</div>
		{#if !asking}<button title="Ask a forecasting question or a poll" type="button" class="p-btn primary small" on:click={start}>Ask a question</button>{/if}
	</div>

	{#if asking}
		<form class="p-card ask" on:submit|preventDefault={ask}>
			<header>
				<h2>Ask a question</h2>
				{#if canForecastAsk}
					<div class="kinds" role="tablist" aria-label="Kind of question">
						<button type="button" role="tab" title="A yes-or-no question people give a probability for, scored when it resolves" aria-selected={asking === 'forecast'} on:click={() => ((asking = 'forecast'), (problem = ''))}>Forecast</button>
						<button type="button" role="tab" title="A question with a few answers to pick from" aria-selected={asking === 'poll'} on:click={() => ((asking = 'poll'), (problem = ''))}>Poll</button>
					</div>
				{/if}
			</header>
			<div class="p-pad p-stack">
				{#if asking === 'forecast'}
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
				{:else}
					<label class="p-field"><span>Question</span>
						<input class="p-input" bind:value={poll.title} required maxlength="200" />
					</label>
					<div class="p-field">
						<span>Answers</span>
						<div class="options">
							{#each poll.options as _, index}
								<div class="option">
									<input class="p-input" bind:value={poll.options[index]} maxlength="80" aria-label="Answer {index + 1}" required={index < 2} />
									{#if poll.options.length > 2}<button title="Remove this answer" type="button" class="p-btn small quiet" on:click={() => (poll.options = poll.options.filter((_, at) => at !== index))}>Remove</button>{/if}
								</div>
							{/each}
						</div>
						{#if poll.options.length < 6}<button title="Add another answer to pick from" type="button" class="p-btn small add" on:click={() => (poll.options = [...poll.options, ''])}>Add an answer</button>{/if}
					</div>
					<label class="p-field"><span>More detail (optional)</span>
						<textarea class="p-input" rows="2" bind:value={poll.detail} maxlength="1000"></textarea>
					</label>
					<div class="askrow">
						<div class="p-field"><span>Who can respond</span><Select value={poll.audience} label="Who can respond" options={audiences} on:change={event => pickAudience(event.detail)} /></div>
						<div class="p-field"><span>Closes (optional)</span><DateField min={tomorrow} bind:value={poll.closes} label="Closes" /></div>
					</div>
				{/if}
				{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
				<div class="askbuttons">
					<button title={asking === 'poll' ? 'Publish the poll to the people who can respond' : 'Publish the question so people can forecast it'} type="submit" class="p-btn primary">{asking === 'poll' ? 'Post poll' : 'Post question'}</button>
					<button title="Close without posting" type="button" class="p-btn" on:click={() => (asking = '')}>Cancel</button>
				</div>
			</div>
		</form>
	{/if}

	{#if tab === 'pulse'}
		<div class="polls">
			{#each openPolls as item (item.id)}
				{@const counts = tally(item)}
				{@const total = counts.reduce((sum, n) => sum + n, 0)}
				{@const picked = item.votes[person.id]}
				{@const shown = picked !== undefined}
				<article class="p-card" id={item.id}>
					<div class="p-pad">
						<h3 class="title">{item.title}</h3>
						<p class="p-small p-muted meta">{audienceOf(item)}{#if item.closes}, closes {shortDay(item.closes)}{/if}, asked by <Who id={item.authorId} fallback="a member" /></p>
						{#if item.detail}<p class="p-small p-muted detail">{item.detail}</p>{/if}
						<ul class="answers">
							{#each item.options as option, index}
								<li>
									<button type="button" class="answer" class:mine={picked === index} disabled={!mayAnswer(item, person.role)}
										title={picked === index ? 'Your answer' : shown ? 'Change your answer to this' : 'Answer with this'} aria-pressed={picked === index}
										on:click={() => votePoll(item.id, index)}>
										{#if shown}<span class="fill" style="width: {total ? (counts[index] / total) * 100 : 0}%"></span>{/if}
										<span class="label">{option}</span>
										{#if shown}<span class="p-num share">{total ? Math.round((counts[index] / total) * 100) : 0}%<span class="p-muted"> ({counts[index]})</span></span>{/if}
									</button>
								</li>
							{/each}
						</ul>
					</div>
					<footer class="p-small p-muted">
						<span>{count(total, 'answer')}{shown ? '. You can change yours until it closes.' : '. Results show after you answer.'}</span>
						<span class="foot-right">
							{#if item.authorId === person.id || canResolve}
								<button title="Stop taking answers and move this poll to Closed" type="button" class="p-btn small" on:click={() => closePoll(item.id)}>Close poll</button>
							{/if}
							{#if canResolve || (item.authorId === person.id && total === (shown ? 1 : 0))}
								<button title="Delete this poll and its answers" type="button" class="p-btn small quiet" on:click={() => removePoll(item.id)}>Delete</button>
							{/if}
						</span>
					</footer>
				</article>
			{:else}
				<p class="p-card p-empty">No open polls.</p>
			{/each}
		</div>
	{:else}
		<div class="p-grid two">
			<div class="p-stack questions">
				{#if tab === 'forecasting'}
					{#each open as question (question.id)}
						{@const closed = question.closes < nowIso}
						{@const stats = crowd(question)}
						{@const current = value(question.id, mine, drafts)}
						{@const forecast = mine.has(question.id)}
						<article class="p-card" id={question.id}>
							<div class="p-pad">
								<h3 class="title">{question.title}</h3>
								<p class="p-small p-muted meta">{question.topic}, {closed ? 'closed' : 'closes'} {shortDay(question.closes)}{#if question.authorId}, asked by <Who id={question.authorId} fallback="a member" />{/if}</p>
								<p class="p-small p-muted detail">{question.detail}</p>
								<div class="control" class:unset={!forecast && drafts[question.id] === undefined}>
									<output class="p-num" for="range-{question.id}">{current}<span>%</span></output>
									<div class="track">
										<input
											id="range-{question.id}" type="range" min="1" max="99" value={current} disabled={closed}
											style="--fill: {current}%" aria-label="Your probability for: {question.title}"
											on:input={event => (drafts = { ...drafts, [question.id]: Number(event.currentTarget.value) / 100 })}
										/>
										{#if forecast && stats.median !== undefined}
											<span class="median" style="left: {stats.median * 100}%" title="Community median {percent(stats.median)}"></span>
										{/if}
										<div class="ends p-small p-muted"><span>No</span><span>Yes</span></div>
									</div>
									{#if !closed}
										<button title="Save your probability for this question. You can change it until it closes." type="button" class="p-btn primary" disabled={drafts[question.id] === undefined && forecast} on:click={() => save(question.id)}>
											{forecast ? 'Update' : 'Forecast'}
										</button>
									{/if}
								</div>
							</div>
							<footer class="p-small p-muted">
								<span>
									{#if forecast}
										Community median <span class="p-num">{stats.median === undefined ? 'n/a' : percent(stats.median)}</span> across {count(stats.count, 'forecast')}{#if drafts[question.id] !== undefined}, unsaved change{/if}
									{:else}
										{count(stats.count, 'forecast')} so far. The median shows after you forecast.
									{/if}
								</span>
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
				{:else}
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
											<td>{question.title}<div class="p-small p-muted">Resolved {shortDay(question.resolvedAt ?? '')}</div></td>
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
					{#each closedPolls as item (item.id)}
						{@const counts = tally(item)}
						{@const total = counts.reduce((sum, n) => sum + n, 0)}
						<article class="p-card">
							<div class="p-pad">
								<h3 class="title">{item.title}</h3>
								<p class="p-small p-muted meta">Poll, {audienceOf(item)}, closed {shortDay(item.closedAt ?? item.closes ?? '')}, asked by <Who id={item.authorId} fallback="a member" /></p>
								<ul class="answers">
									{#each item.options as option, index}
										<li class="answer still" class:mine={item.votes[person.id] === index} title={item.votes[person.id] === index ? 'Your answer' : undefined}>
											<span class="fill" style="width: {total ? (counts[index] / total) * 100 : 0}%"></span>
											<span class="label">{option}</span>
											<span class="p-num share">{total ? Math.round((counts[index] / total) * 100) : 0}%<span class="p-muted"> ({counts[index]})</span></span>
										</li>
									{/each}
								</ul>
							</div>
							<footer class="p-small p-muted">
								<span>{count(total, 'answer')}</span>
								{#if canResolve || (item.authorId === person.id && total === (item.votes[person.id] === undefined ? 0 : 1))}<button title="Delete this poll and its answers" type="button" class="p-btn small quiet" on:click={() => removePoll(item.id)}>Delete</button>{/if}
							</footer>
						</article>
					{/each}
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
</div>

<style>
	/* Tabs and the page's one action share a line, so both columns below start level. */
	.bar { display: flex; align-items: center; gap: 16px; border-bottom: 1px solid var(--maia-border); margin-bottom: 20px; }
	.bar .p-tabs { flex: 1; min-width: 0; border-bottom: 0; margin-bottom: 0; }
	.bar > .p-btn { flex: none; }

	.ask { max-width: 720px; margin-bottom: 20px; }
	.kinds { display: inline-flex; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; }
	.kinds button { padding: 4px 12px; font-size: 13px; font-weight: 600; color: var(--maia-muted); background: none; border: 0; cursor: pointer; }
	.kinds button + button { border-left: 1px solid var(--maia-border); }
	.kinds button[aria-selected='true'] { color: var(--maia-ink); background: var(--p-mark); }
	.askrow { display: grid; grid-template-columns: 220px 200px; gap: 16px; }
	.askbuttons { display: flex; gap: 8px; }
	.options { display: flex; flex-direction: column; gap: 6px; }
	.option { display: flex; gap: 6px; align-items: center; }
	.option .p-input { flex: 1; min-width: 0; }
	.add { align-self: flex-start; margin-top: 6px; }

	.questions article, .polls article { scroll-margin-top: 72px; }
	.polls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; align-items: start; }
	.title { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.35; text-transform: none; letter-spacing: 0; }
	.meta { margin: 4px 0 0; }
	.detail { margin: 8px 0 0; white-space: pre-wrap; }

	.answers { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.answer {
		position: relative; display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 40px; padding: 8px 12px;
		border: 1px solid var(--maia-border); border-radius: 6px; background: none; color: var(--maia-ink); font: inherit; font-size: 14.5px; text-align: left; overflow: hidden;
	}
	button.answer { cursor: pointer; transition: border-color 120ms ease; }
	button.answer:hover:not(:disabled) { border-color: var(--maia-accent); }
	button.answer:disabled { cursor: default; }
	.answer.mine { border-color: var(--maia-accent); font-weight: 600; }
	.fill { position: absolute; inset: 0 auto 0 0; background: var(--p-mark); pointer-events: none; }
	.label, .share { position: relative; }
	.share { flex: none; font-size: 13.5px; font-weight: 500; }
	.share .p-muted { margin-left: 4px; }

	.how { list-style: disc; margin: 0; padding-left: 34px; display: flex; flex-direction: column; gap: 6px; border-bottom: 1px solid var(--maia-border); }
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
	footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; min-height: 40px; padding: 6px 16px; border-top: 1px solid var(--maia-border); }
	.foot-right, .more { display: inline-flex; align-items: center; gap: 10px; }
	.resolve { display: inline-flex; align-items: center; gap: 6px; }
	.resolve summary { cursor: pointer; font-weight: 600; list-style: none; }
	.resolve summary::-webkit-details-marker { display: none; }
	.resolve summary:hover { color: var(--maia-ink); }
	.resolve[open] summary { margin-right: 2px; }

	.total { display: flex; align-items: baseline; gap: 10px; margin: 0; padding: 12px 16px 0; }
	.total strong { font-size: 24px; font-weight: 600; }
	.chart { padding-bottom: 0; }
	.against { margin: 0; padding: 8px 16px 12px; border-bottom: 1px solid var(--maia-border); }
	.scroll { max-height: 340px; overflow-y: auto; }
	.scroll.short { max-height: 200px; }
	.scroll.all { max-height: none; }
	.mine-row { display: flex; flex-direction: column; gap: 2px; }
	.q { font-size: 14px; }
	.board thead th { position: sticky; top: 0; background: var(--maia-card); z-index: 1; }
	.board td, .board th { padding-top: 7px; padding-bottom: 7px; }
	tr.me td { background: var(--p-mark); }
	@media (max-width: 900px) { .polls { grid-template-columns: minmax(0, 1fr); } }
	@media (max-width: 520px) {
		.askrow { grid-template-columns: 1fr; }
		.control { grid-template-columns: 64px minmax(0, 1fr); }
		.control .p-btn { grid-column: 1 / -1; }
	}
</style>
