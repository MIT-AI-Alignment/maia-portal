<script lang="ts">
	import DateField from '$lib/portal/components/DateField.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { askPoll, closePoll, db, me, removePoll, votePoll } from '$lib/portal/store';
	import { AUDIENCES, audienceOf, can, inAudience, mayAnswer, pollOpen, tally, type PollAudience } from '$lib/portal/model';
	import { shortDay } from '$lib/portal/format';

	/** Set by the forum page's New poll button; cleared here when the poll is posted or cancelled. */
	export let asking = false;

	const nowIso = new Date().toISOString();
	$: person = $me!;
	$: canResolve = can(person.role, 'resolve');
	$: openPolls = $db.polls.filter(p => pollOpen(p, nowIso));
	$: closedPolls = $db.polls.filter(p => !pollOpen(p, nowIso));
	const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

	// Anyone asks a poll, to an audience they are in themselves.
	$: audiences = AUDIENCES.filter(a => inAudience(a.value, person));
	const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
	const blankPoll = () => ({ title: '', detail: '', options: ['', ''], audience: 'everyone' as PollAudience, closes: '' });
	let poll = blankPoll();
	let problem = '';
	function ask() {
		problem = askPoll(poll) ?? '';
		if (problem) return;
		poll = blankPoll();
		asking = false;
	}
	function cancel() {
		problem = '';
		asking = false;
	}
</script>

{#if asking}
	<form class="p-card ask" on:submit|preventDefault={ask}>
		<header><h2>New poll</h2></header>
		<div class="p-pad p-stack">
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
				<div class="p-field">
					<span id="who-responds">Who can respond</span>
					<div class="who" role="radiogroup" aria-labelledby="who-responds">
						{#each audiences as option (option.value)}
							<label class:on={poll.audience === option.value} title={option.note}><input type="radio" name="audience" value={option.value} bind:group={poll.audience} />{option.label}</label>
						{/each}
					</div>
				</div>
				<div class="p-field"><span>Closes (optional)</span><DateField min={tomorrow} bind:value={poll.closes} label="Closes" /></div>
			</div>
			{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
			<div class="askbuttons">
				<button title="Publish the poll to the people who can respond" type="submit" class="p-btn primary">Post poll</button>
				<button title="Close without posting" type="button" class="p-btn" on:click={cancel}>Cancel</button>
			</div>
		</div>
	</form>
{/if}

<div class="polls">
	{#each openPolls as item (item.id)}
		{@const counts = tally(item)}
		{@const total = counts.reduce((sum, n) => sum + n, 0)}
		{@const picked = item.votes[person.id]}
		{@const shown = picked !== undefined}
		{@const audience = audienceOf(item)}
		<article class="p-card" id={item.id}>
			<p class="audience" title={audience.note}>{audience.label}</p>
			<div class="p-pad">
				<h3 class="title">{item.title}</h3>
				<p class="p-small p-muted meta">{#if item.closes}Closes {shortDay(item.closes)}, asked by{:else}Asked by{/if} <Who id={item.authorId} fallback="a member" /></p>
				{#if item.detail}<p class="p-small p-muted detail">{item.detail}</p>{/if}
				<ul class="answers">
					{#each item.options as option, index}
						<li>
							<button type="button" class="answer" class:mine={picked === index} disabled={!mayAnswer(item, person)}
								title={picked === index ? 'Your answer' : shown ? 'Change your answer to this' : 'Answer with this'} aria-pressed={picked === index}
								on:click={() => votePoll(item.id, index)}>
								{#if shown}<span class="fill" style="width: {total ? (counts[index] / total) * 100 : 0}%"></span>{/if}
								<span class="label">{option}</span>
								{#if shown}<span class="p-num share">{total ? Math.round((counts[index] / total) * 100) : 0}% <span class="p-muted">({counts[index]})</span></span>{/if}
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

	{#if closedPolls.length}
		<h2 class="closed">Closed</h2>
		{#each closedPolls as item (item.id)}
			{@const counts = tally(item)}
			{@const total = counts.reduce((sum, n) => sum + n, 0)}
			{@const audience = audienceOf(item)}
			<article class="p-card" id={item.id}>
				<p class="audience past" title={audience.note}>{audience.label}</p>
				<div class="p-pad">
					<h3 class="title">{item.title}</h3>
					<p class="p-small p-muted meta">Closed {shortDay(item.closedAt ?? item.closes ?? '')}, asked by <Who id={item.authorId} fallback="a member" /></p>
					<ul class="answers">
						{#each item.options as option, index}
							<li class="answer still" class:mine={item.votes[person.id] === index} title={item.votes[person.id] === index ? 'Your answer' : undefined}>
								<span class="fill" style="width: {total ? (counts[index] / total) * 100 : 0}%"></span>
								<span class="label">{option}</span>
								<span class="p-num share">{total ? Math.round((counts[index] / total) * 100) : 0}% <span class="p-muted">({counts[index]})</span></span>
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

<style>
	.ask { max-width: 720px; margin-bottom: 20px; }
	.askrow { display: grid; grid-template-columns: minmax(0, 360px) 200px; gap: 16px; }
	/* The dark theme's purple is too light under white text, so the bars take a deeper one. */
	.who, .audience { --bar: var(--maia-accent); }
	:global(.dark) .who, :global(.dark) .audience { --bar: color-mix(in srgb, var(--maia-accent) 78%, #000); }
	/* One bar, split into the audiences; the chosen one is filled. */
	.who { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; background: var(--maia-canvas); }
	.who label { position: relative; display: flex; align-items: center; justify-content: center; min-height: 38px; padding: 6px 8px; font-size: 14px; font-weight: 600; color: var(--maia-muted); cursor: pointer; transition: background-color 140ms ease, color 140ms ease; }
	.who label + label { border-left: 1px solid var(--maia-border); }
	.who label:hover { color: var(--maia-ink); }
	.who label.on { background: var(--bar); color: #fff; }
	.who input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
	.who label:has(:focus-visible) { outline: 2px solid var(--maia-accent); outline-offset: -4px; }
	.askbuttons { display: flex; gap: 8px; }
	.options { display: flex; flex-direction: column; gap: 6px; }
	.option { display: flex; gap: 6px; align-items: center; }
	.option .p-input { flex: 1; min-width: 0; }
	.add { align-self: flex-start; margin-top: 6px; }

	/* Two polls a row on a wide screen; the Closed heading takes a row of its own. */
	.polls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 20px; align-items: start; }
	.polls article { scroll-margin-top: 72px; }
	.polls > .p-empty, .closed { grid-column: 1 / -1; }
	.closed { margin: 12px 0 0; }
	/* Who a poll is for: a bar across the top of its card, paler once the poll has closed. */
	.audience { margin: 0; padding: 5px 16px; border-radius: calc(var(--p-radius) - 1px) calc(var(--p-radius) - 1px) 0 0; background: var(--bar); color: #fff; font-size: 13px; font-weight: 600; }
	.audience.past { background: var(--p-mark); color: var(--maia-ink); }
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

	footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; min-height: 40px; padding: 6px 16px; }
	.foot-right { display: inline-flex; align-items: center; gap: 10px; }
	@media (max-width: 900px) { .polls { grid-template-columns: minmax(0, 1fr); } }
	@media (max-width: 520px) { .askrow { grid-template-columns: 1fr; } }
</style>
