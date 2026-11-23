<script lang="ts">
	import { db, me, peopleById, placeForecast, resolveQuestion } from '$lib/portal/store';
	import { can, type Question } from '$lib/portal/model';
	import { brier, leaderboard, mean, median, scored } from '$lib/portal/brier';
	import { percent, shortDay } from '$lib/portal/format';
	import BrierChart from '$lib/portal/components/BrierChart.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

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
	$: board = leaderboard($db.people.map(p => p.id), $db.questions, $db.forecasts);
	$: rank = board.findIndex(row => row.personId === person.id) + 1;

	const value = (id: string, saved: Map<string, number>, pending: Record<string, number>) =>
		Math.round((pending[id] ?? saved.get(id) ?? 0.5) * 100);
	function save(id: string) {
		placeForecast(id, drafts[id] ?? mine.get(id) ?? 0.5);
		delete drafts[id];
		drafts = drafts;
	}
</script>

<svelte:head><title>Forecasts · MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Forecasts</h1>
			<p class="p-muted">Put a probability on what happens next month. Scored with the Brier rule: 0 is perfect, 0.25 is what always saying 50% earns.</p>
		</div>
	</div>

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
								<p class="p-small p-muted">{question.detail}</p>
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
										<button type="button" class="p-btn primary" disabled={drafts[question.id] === undefined && mine.has(question.id)} on:click={() => save(question.id)}>
											{mine.has(question.id) ? 'Update' : 'Forecast'}
										</button>
									{/if}
								</div>
							</div>
							<footer class="p-small p-muted">
								<span>
									{#if mine.has(question.id)}
										Community median <span class="p-num">{stats.median === undefined ? 'n/a' : percent(stats.median)}</span> across {stats.count} forecasts
										{#if drafts[question.id] !== undefined} · unsaved change{/if}
									{:else}
										{stats.count} forecasts so far. The median shows after you forecast.
									{/if}
								</span>
								<span class="foot-right">
									<span class="p-tag">{question.topic}</span>
									{#if canResolve}
										<details class="resolve">
											<summary>Resolve</summary>
											<button type="button" class="p-btn small" on:click={() => resolveQuestion(question.id, true)}>Yes</button>
											<button type="button" class="p-btn small" on:click={() => resolveQuestion(question.id, false)}>No</button>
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
							Mean Brier score across {record.length} resolved questions{#if rank}, rank {rank} of {board.length}{/if}.
						</p>
					{:else}
						<p class="p-muted">Your score appears once a question you forecast resolves.</p>
					{/if}
				</div>
			</section>

			<section class="p-card">
				<header><h2>Leaderboard</h2><span class="p-small p-muted">3+ resolved</span></header>
				<div class="p-table-wrap">
					<table class="p-table">
						<thead><tr><th>#</th><th>Forecaster</th><th>Brier</th><th>N</th></tr></thead>
						<tbody>
							{#each board.slice(0, 12) as row, index (row.personId)}
								{@const p = $peopleById.get(row.personId)}
								<tr class:me={row.personId === person.id}>
									<td class="p-num">{index + 1}</td>
									<td>{p?.name} {#if p}<RoleTag role={p.role} />{/if}</td>
									<td class="p-num">{row.score.toFixed(3)}</td>
									<td class="p-num p-muted">{row.count}</td>
								</tr>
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
		.control { grid-template-columns: 64px minmax(0, 1fr); }
		.control .p-btn { grid-column: 1 / -1; }
	}
</style>
