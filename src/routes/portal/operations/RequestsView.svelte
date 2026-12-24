<script lang="ts">
	// Admin > Requests: reimbursements, conference travel, compute and Portal support, in lists by what is left to do.
	// A row opens in place to the whole request and the buttons that settle it (lib/portal/requests.ts).
	import { keepDraft, keptDraft } from '$lib/portal/drafts';
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, me } from '$lib/portal/store';
	import { datedDay, dayKey, shortDay } from '$lib/portal/format';
	import { isExample } from '$lib/portal/model';
	import { money } from '$lib/portal/portalForms';
	import { first, keep, latest, type Copy } from '$lib/portal/requestsCopy';
	import { EXAMPLES, KINDS, dated, dollars, fitsRow, inOrder, kindsFor, linesOf, movesFor, noteLine, readableNotes, stageOf, statusAfter, statusLabel, type Kind, type Move, type Request, type Stage } from '$lib/portal/requests';

	// With no server, or in an example account, the made-up requests stand in and changes stay in this tab.
	$: pretend = !$page.data.portal || isExample($me!.id);

	const theirs = kindsFor($me);
	// The kinds whose table has a place for exec's notes.
	const noted = ({ kind }: Request) => kind === 'reimbursement' || kind === 'travel';
	let requests: Request[] = [];
	let unread: Kind[] = [];
	let state: 'reading' | 'ready' | 'failed' = 'reading';
	/** Set when the copy on show could not be brought up to date. */
	let behind = false;
	const show = (copy: Copy) => {
		({ requests, unread } = copy);
		state = 'ready';
	};
	async function read() {
		behind = false;
		if (pretend) {
			requests = EXAMPLES.filter(one => theirs.includes(one.kind));
			state = 'ready';
			return;
		}
		if (state !== 'ready') {
			state = 'reading';
			// The last copy first, then whatever has changed since.
			const copy = await first($me!.id);
			if (!copy) return void (state = 'failed');
			show(copy);
			if (!copy.old) return;
		}
		const copy = await latest($me!.id);
		if (copy) show(copy);
		else behind = true;
	}
	onMount(() => {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(FOLDED) ?? 'null');
			if (Array.isArray(saved)) folded = saved;
		} catch { /* storage refused */ }
		read();
	});

	// Which lists are closed, remembered in this browser. Done starts closed.
	const FOLDED = 'maia-portal:requests-folded';
	let folded: Stage[] = ['done'];
	function fold(stage: Stage) {
		folded = folded.includes(stage) ? folded.filter(one => one !== stage) : [...folded, stage];
		try {
			localStorage.setItem(FOLDED, JSON.stringify(folded));
		} catch { /* storage refused */ }
	}

	const LISTS: { stage: Stage; title: string; none: string }[] = [
		{ stage: 'decide', title: 'To decide', none: 'Nothing to decide.' },
		{ stage: 'pay', title: 'To pay', none: 'Nothing to pay.' },
		...(theirs.includes('support') ? [{ stage: 'help' as const, title: 'Portal support', none: 'Nobody needs help.' }] : []),
		{ stage: 'done', title: 'Done', none: 'Nothing here yet.' }
	];
	const FILTER = [{ value: 'all', label: 'All requests' }, ...theirs.map(value => ({ value, label: KINDS[value] }))];
	let kind = 'all';
	$: wanted = requests.filter(request => kind === 'all' || request.kind === kind);
	// Done grows all year, so it starts with the latest.
	const FIRST = 15;
	let everything = false;

	$: byEmail = new Map($db.people.flatMap(p => [p.email, p.contactEmail].filter(Boolean).map(address => [address!.toLowerCase(), p.id] as const)));

	let open = '';
	let note = '';
	let approved = '';
	let busy = '';
	let problem = '';
	function toggle(request: Request) {
		open = open === request.id ? '' : request.id;
		problem = '';
		({ note, approved } = keptDraft(`request:${request.id}`, { note: '', approved: String(request.amount ?? '') }));
	}
	// A note not sent yet is kept in this tab (drafts.ts).
	$: opened = requests.find(request => request.id === open);
	$: if (opened) keepDraft(`request:${open}`, note.trim() || approved !== String(opened.amount ?? '') ? { note, approved } : null, { tab: true });
	async function press(request: Request, move: Move) {
		problem = '';
		const amount = request.kind === 'travel' && move.id === 'approve' ? money(approved) : null;
		if (request.kind === 'travel' && move.id === 'approve' && amount === null) return void (problem = 'Enter an amount, such as 420.');
		busy = move.id;
		let changed: Request | undefined;
		if (pretend) {
			const status = statusAfter(request, move, amount);
			changed = { ...request, status, approved: amount ?? undefined, notes: !noted(request) ? '' : [request.notes, noteLine(dayKey(new Date()), $me!.name, move.id === 'reopen' ? 'Reopened' : move.id === 'paid' ? 'Marked as paid' : statusLabel(status), note)].filter(Boolean).join('\n') };
		} else {
			const response = await fetch('/portal/api/requests/', {
				method: 'POST', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ kind: request.kind, id: request.id, move: move.id, seen: request.status, note, approved })
			}).catch(() => null);
			if (response?.ok) changed = ((await response.json()) as { request: Request }).request;
			else problem = `${((await response?.json().catch(() => null)) as { message?: string } | null)?.message ?? 'The portal could not be reached'}. Nothing was changed.`;
			// Someone else got there first: show what they did.
			if (response?.status === 409) {
				const said = problem;
				await read();
				problem = said;
			}
		}
		busy = '';
		if (!changed) return;
		requests = requests.map(one => (one.id === changed!.id ? changed! : one));
		if (!pretend) keep($me!.id, changed);
		note = '';
		keepDraft(`request:${changed.id}`, null);
		// It has moved to another list, so it closes. One still waiting on an answer stays open.
		if (stageOf(changed) !== stageOf(request)) open = '';
	}
	const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
	const tone = (request: Request) => (stageOf(request) !== 'done' ? '' : /declined|withdrawn/i.test(statusLabel(request.status)) ? 'p-bad' : 'p-ok');
</script>

{#if state === 'failed'}
	<section class="p-card p-pad">
		<p class="p-error" role="alert">Requests could not be read just now.</p>
		<button type="button" class="p-btn" title="Read the requests from Airtable again" on:click={read}>Try again</button>
	</section>
{:else}
	<div class="tools">
		<Select small bind:value={kind} options={FILTER} label="Show" />
		{#if unread.length}<p class="p-error" role="alert">{unread.map(one => KINDS[one]).join(' and ')} requests could not be read from Airtable.{#if unread.includes('compute')}{' '}<a class="p-link" href="https://airtable.com/appTt9u5DVOpinDbq/tblz2B5yJQDwlYcQh" target="_blank" rel="noreferrer">Open the compute table</a>{/if}</p>{/if}
		{#if behind}<p class="p-error" role="alert">The latest requests could not be read, so these may be out of date.</p><button type="button" class="p-btn small" title="Read the requests again" on:click={read}>Try again</button>{/if}
	</div>
	{#each LISTS as list (list.stage)}
		{@const all = inOrder(wanted, list.stage)}
		{@const shown = list.stage === 'done' && !everything ? all.slice(0, FIRST) : all}
		{@const closed = folded.includes(list.stage)}
		<section class="p-card" class:closed aria-busy={state === 'reading'}>
			<header>
				<h2>
					<button type="button" class="fold" aria-expanded={!closed} title={closed ? 'Show these requests' : 'Hide these requests'} on:click={() => fold(list.stage)}>
						{list.title}{#if state === 'ready'}{' '}<span class="count p-muted">{all.length}</span>{/if}
						<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
					</button>
				</h2>
			</header>
			{#if !closed}
				<ul class="p-list">
					{#each shown as request (request.id)}
						{@const sender = byEmail.get(request.email.toLowerCase())}
						<li class:open={open === request.id}>
							<button type="button" class="row" aria-expanded={open === request.id} title={open === request.id ? 'Close this request' : 'Open this request'} on:click={() => toggle(request)}>
								<span class="what"><strong class="p-cut" class:whole={open === request.id && fitsRow(request)}>{request.what || KINDS[request.kind]}</strong><span class="p-cut p-small p-muted">{request.name}</span></span>
								<span class="kind p-muted p-cut">{list.stage === 'help' ? '' : KINDS[request.kind]}</span>
								<span class="date p-muted" title="{request.spent ? 'Spent' : 'Sent'} {datedDay(dated(request))}">{shortDay(dated(request))}</span>
								<span class="status p-cut {tone(request)}">{#if list.stage === 'decide' && request.by}Needed by {shortDay(request.by)}{:else if request.status && request.status !== 'New'}{statusLabel(request.status)}{:else if list.stage !== 'help'}<span class="narrow p-muted">{KINDS[request.kind]}</span>{/if}</span>
								<span class="amount p-num">{(request.approved ?? request.amount) === null ? '' : dollars(request.approved ?? request.amount ?? 0)}</span>
								<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
							</button>
							{#if open === request.id}
								<div class="detail">
									<dl>
										<div><dt>From</dt><dd><Who id={sender} fallback={request.name} />{#if request.email}, <a class="p-link" href="mailto:{request.email}">{request.email}</a>{/if}</dd></div>
										{#if list.stage === 'decide' && request.by && request.status && request.status !== 'New'}<div><dt>Status</dt><dd>{statusLabel(request.status)}</dd></div>{/if}
										{#if request.amount !== null && request.approved !== undefined && request.approved !== request.amount}<div><dt>Asked for</dt><dd>{dollars(request.amount)}</dd></div>{/if}
										{#each linesOf(request) as line}
											<div><dt>{line.label}</dt><dd>{#if /^https?:\/\/\S+$/.test(line.value)}<a class="p-link" href={line.value} target="_blank" rel="noreferrer">{line.value}</a>{:else}{isDay(line.value) ? datedDay(line.value) : line.value.replace(/^(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})$/, (_, from, to) => `${datedDay(from)} to ${datedDay(to)}`)}{/if}</dd></div>
										{/each}
										{#if request.files.length}<div><dt>{request.kind === 'support' ? 'Screenshot' : 'Receipt'}{request.files.length === 1 ? '' : 's'}</dt><dd class="files">{#each request.files as file}<a class="p-link" href={file.url} target="_blank" rel="noreferrer">{file.name}</a>{/each}</dd></div>{/if}
										{#if !request.spent}<div class="sent"><dt>Sent</dt><dd>{datedDay(request.sent)}</dd></div>{/if}
										{#if readableNotes(request.notes)}<div><dt>Exec notes</dt><dd>{readableNotes(request.notes).replace(/^\d{4}-\d{2}-\d{2}(?=, )/gm, date => shortDay(date))}</dd></div>{/if}
									</dl>
									<div class="settle">
										{#if request.kind === 'travel' && list.stage === 'decide'}
											<label class="p-field money"><span>Amount to approve (USD)</span><input class="p-input" inputmode="decimal" bind:value={approved} /></label>
										{/if}
										{#if noted(request)}
											<label class="p-field note"><span>Note for exec</span><input class="p-input" bind:value={note} maxlength="2000" /></label>
										{/if}
										<div class="moves">
											{#each movesFor(request) as move (move.id)}
												<button type="button" class="p-btn" class:primary={move.look === 'primary'} class:danger={move.look === 'danger'} title={move.title} disabled={!!busy} on:click={() => press(request, move)}>{busy === move.id ? 'Saving…' : move.label}</button>
											{/each}
										</div>
										{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
									</div>
								</div>
							{/if}
						</li>
					{:else}
						<li class="p-muted">{state === 'reading' ? 'Loading…' : list.none}</li>
					{/each}
				</ul>
				{#if shown.length < all.length}<div class="p-pad"><button type="button" class="p-btn small" title="Show every finished request" on:click={() => (everything = true)}>Show all {all.length}</button></div>{/if}
			{/if}
		</section>
	{/each}
{/if}

<style>
	.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 12px; }
	.tools p, .settle p { margin: 0; }
	section + section { margin-top: 20px; }
	section > header { padding: 0; }
	section.closed > header { border-bottom: 0; }
	h2 { flex: 1; margin: 0; }
	.fold { display: flex; align-items: center; gap: 8px; width: 100%; padding: 12px 16px; font: inherit; color: inherit; letter-spacing: inherit; text-transform: inherit; text-align: left; }
	.fold:hover { background: var(--p-hover); }
	.fold:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: -2px; }
	.count { font-weight: 400; }
	.fold i { margin-left: auto; font-size: 10px; color: var(--maia-muted); transition: transform 180ms ease; }
	.fold[aria-expanded='true'] i { transform: rotate(180deg); }
	.p-list > li:has(> .row) { padding: 0; }
	.row {
		display: grid; grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 0.7fr) minmax(0, 1.3fr) minmax(0, 0.8fr) 12px; align-items: center; gap: 14px;
		width: 100%; padding: 10px 16px; font-size: 14px; text-align: left;
	}
	.row:hover { background: var(--p-hover); }
	.row:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: -2px; }
	.what { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
	.narrow { display: none; }
	.amount { text-align: right; font-weight: 600; }
	.row i { font-size: 10px; color: var(--maia-muted); transition: transform 180ms ease; }
	.open .row i { transform: rotate(180deg); }
	.whole { white-space: normal; }
	.detail { padding: 6px 16px 16px; }
	.sent { display: none; }
	dl { margin: 0; display: grid; gap: 8px; align-content: start; font-size: 14px; }
	dl div { display: grid; grid-template-columns: 132px minmax(0, 1fr); gap: 14px; }
	dt { color: var(--maia-muted); font-size: 13px; line-height: 21px; }
	dd { margin: 0; max-width: 76ch; line-height: 21px; white-space: pre-line; overflow-wrap: anywhere; }
	.files { display: grid; gap: 2px; justify-items: start; }
	/* One line under the request: what to fill in on the left, what to press at the row's right edge. */
	.settle { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--maia-border); }
	.money { width: 170px; }
	.note { flex: 1 1 220px; }
	.settle .p-error { flex-basis: 100%; }
	.moves { display: flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
	@media (max-width: 760px) {
		.row { grid-template-columns: minmax(0, 1fr) auto 12px; gap: 2px 12px; }
		.what { grid-row: 1 / 3; }
		.kind, .date { display: none; }
		.narrow { display: inline; }
		.amount { grid-column: 2; grid-row: 1; }
		.status { grid-column: 2; grid-row: 2; text-align: right; font-size: 12px; }
		.row i { grid-column: 3; grid-row: 1 / 3; }
		dl div.sent { display: grid; }
		.money, .note { width: 100%; flex: 1 1 100%; }
		.moves { margin-left: 0; }
		dl div { grid-template-columns: 104px minmax(0, 1fr); }
	}
	@media (prefers-reduced-motion: reduce) { .row i, .fold i { transition: none; } }
</style>
