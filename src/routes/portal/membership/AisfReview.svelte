<script lang="ts">
	import { inViewer, splitScreen } from '$lib/portal/split';
	// Reviewing AISF applications, for whoever directs AISF: the AISF tab of Applications. Each application opens to everything the form and its reviewers recorded:
	// the answers, each director's stance, the AI reviews and scores, whether they applied
	// before, and the résumé. A director gives their own stance and sets the final decision.
	import { onMount } from 'svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, filling, me, peopleById, rateApplication, setDecision } from '$lib/portal/store';
	import { DECISIONS, can, directsAisf, type Application, type Decision } from '$lib/portal/model';
	import { profile } from '$lib/portal/profile';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import { shortDay } from '$lib/portal/format';
	import { answerHtml } from '$lib/portal/rich';

	const STANCES = ['Strong accept', 'Accept', 'Weak accept', 'Advanced', 'Spring accept', 'Distance', 'Reapply', 'Reject'];
	// The same pill colours as the membership review, so a stance reads the same in both.
	const COLOR: Record<string, string> = {
		'strong accept': '#93e088', accept: '#d1f7c4', 'weak accept': '#c2f5e9', advanced: '#cfdfff', 'spring accept': '#ede2fe',
		distance: '#ffeab6', reapply: '#ffdce5', reject: '#ff9eb7'
	};
	const color = (option = '') => COLOR[option.toLowerCase()] ?? '#eeeeee';
	const CHOICES = [{ value: '', label: 'Awaiting decision' }, ...DECISIONS.map(d => ({ value: d as string, label: d as string }))];

	$: person = $me!;
	$: allowed = directsAisf($db, person);
	// What an applicant with no account did before holds membership decisions too, so only exec are given it.
	$: exec = can(person.role, 'approvals');
	let query = '';
	let filter = 'all';
	let before = 'any';
	let open = '';
	const toggle = (a: Application) => { open = open === a.id ? '' : a.id; sheet = 0; };
	$: accounts = new Map($db.people.filter(p => p.email).map(p => [p.email.toLowerCase(), p.id]));
	$: accountOf = (a: Application) => accounts.get(a.email.toLowerCase());
	function showProfile(a: Application) {
		const personId = accountOf(a);
		if (personId) profile.set({ id: personId, x: 0, y: 0 });
		else profile.set({ id: '', x: 0, y: 0, applicant: { application: a.id, name: a.name, email: a.email, about: [a.year, a.course, a.detail?.university !== 'MIT' ? a.detail?.university : ''].filter(Boolean).join(', '), past: [] } });
	}
	$: applied = (a: Application) => /^y/i.test(a.detail?.previous ?? '');
	$: rows = $db.applications
		.filter(a => filter === 'all' || (filter === 'undecided' ? !a.decision : filter === 'mine' ? !stance(a) : a.decision === filter))
		.filter(a => before === 'any' || applied(a) === (before === 'yes'))
		.filter(a => !query.trim() || `${a.name} ${a.course} ${a.year} ${a.detail?.university ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
		.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
	$: counts = [...DECISIONS.map(d => [d, $db.applications.filter(a => a.decision === d).length] as const), ['Awaiting decision', $db.applications.filter(a => !a.decision).length] as const];
	$: stance = (a: Application) => a.detail?.reviews?.find(review => review.by === person.id)?.stance ?? '';
	const decide = (id: string, value: unknown) => setDecision(id, (value || undefined) as Decision | undefined);
	const fileUrl = (a: Application, name: string) => `/portal/api/file/${a.id}/${encodeURIComponent(name)}`;
	const href = (url: string) => (/^https?:/.test(url) ? url : `https://${url}`);
	// The résumé (and any other file a browser can show) beside the answers, held in view while they scroll,
	// as on the membership review. Off until turned on; the same preference of this browser serves both pages.
	const SHOWN = /\.(pdf|png|jpe?g|txt)$/i;
	const SIDE_KEY = 'maia-portal:resume-beside-on';
	let beside = false;
	let sheet = 0;
	onMount(() => {
		try { beside = localStorage.getItem(SIDE_KEY) === '1'; } catch { /* storage refused */ }
	});
	function setBeside(on: boolean) {
		beside = on;
		try { on ? localStorage.setItem(SIDE_KEY, '1') : localStorage.removeItem(SIDE_KEY); } catch { /* storage refused */ }
	}
	const sheets = (a: Application) => (a.detail?.files ?? []).map(file => ({ name: file.name, src: file.url ?? fileUrl(a, file.name), shows: SHOWN.test(file.name) }));
	// Résumés first, so the one opened is the résumé when there is one.
	const ordered = (a: Application) => { const all = sheets(a); return [...all.filter(f => /r[eé]sum[eé]|cv\b/i.test(f.name)), ...all.filter(f => !/r[eé]sum[eé]|cv\b/i.test(f.name))]; };
</script>

<div class="p-stack">
	<p class="p-muted">{counts.map(([label, n]) => `${n} ${label.toLowerCase()}`).join(', ')}</p>

	{#if !allowed}
		<p class="p-card p-empty">Only the directors of AISF review its applications.</p>
	{:else}
		<section class="p-card">
			<header>
				<div class="filters">
					<input class="p-input" type="search" bind:value={query} placeholder="Search name, course, year, university" aria-label="Search applications" />
					<Select bind:value={filter} label="Filter by decision" options={[{ value: 'all', label: 'All decisions' }, { value: 'undecided', label: 'Awaiting decision' }, { value: 'mine', label: 'Without your stance' }, ...CHOICES.slice(1)]} />
					<Select bind:value={before} label="Filter by whether they applied before" options={[{ value: 'any', label: 'New and returning' }, { value: 'yes', label: 'Applied before' }, { value: 'no', label: 'First application' }]} />
				</div>
				<span class="p-small p-muted">{rows.length} shown</span>
			</header>
			<ul class="p-list">
				{#each rows as a (a.id)}
					{@const expanded = open === a.id}
					{@const d = a.detail}
					<li>
						<!-- The whole row opens the application for a pointer; the chevron does for a keyboard. -->
						<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
						<div class="row" on:click={() => toggle(a)}>
							<span class="who">
								<Avatar id={accountOf(a) ?? a.id} name={a.name} />
								{#if exec || accountOf(a)}<button type="button" class="p-who name" aria-haspopup="dialog" title="Profile" on:click|stopPropagation={() => showProfile(a)}>{a.name}</button>{:else}<strong>{a.name}</strong>{/if}
								<span class="p-small p-muted">{[a.year, a.course, d?.university !== 'MIT' ? d?.university : '', applied(a) ? 'applied before' : ''].filter(Boolean).join(', ')}</span>
							</span>
							<span class="chips side">
								{#each d?.reviews ?? [] as review}<span class="chip dot" style:--tone={color(review.stance)} title="{$peopleById.get(review.by)?.name ?? review.by}: {review.stance}"></span>{/each}
								{#each d?.scores ?? [] as score}<span class="p-small p-muted" title={score.label}>{score.label.split(' ')[0]} <span class="p-num">{score.value}</span></span>{/each}
							</span>
							<span class="chip final" style:--tone={color(a.decision)}>{a.decision ?? 'Awaiting decision'}</span>
							<button type="button" class="expand" title="{expanded ? 'Hide' : 'Show'} this application" aria-label="{expanded ? 'Hide' : 'Show'} {a.name}’s application" aria-expanded={expanded} on:click|stopPropagation={() => toggle(a)}><i class="fa-solid fa-chevron-{expanded ? 'up' : 'down'}" aria-hidden="true"></i></button>
						</div>

						{#if expanded}
							{@const files = ordered(a)}
							{@const viewing = beside && files.some(file => file.shows) ? files[sheet] ?? files[0] : null}
							<div class="detail" class:split={!!viewing}>
								{#if viewing}
									<div class="viewer" use:splitScreen>
										<div class="viewer-bar">
											<span class="sheets">
												{#each files as file, index}<button type="button" class="sheet p-small" class:on={file === viewing} title={file.name} on:click={() => (sheet = index)}>{file.name}</button>{/each}
											</span>
											<a class="p-link p-small" href={viewing.src} target="_blank" rel="noreferrer" title="Open in a new tab">Open</a>
											<button type="button" class="p-link p-small" title="Stop showing résumés beside the answers" on:click={() => setBeside(false)}>Hide</button>
										</div>
										{#if viewing.shows}
											<iframe src={inViewer(viewing.src, viewing.name)} title="{viewing.name}, from {a.name}"></iframe>
										{:else}
											<p class="p-small p-muted unshown">This file cannot be shown here. <a class="p-link" href={viewing.src} target="_blank" rel="noreferrer">Download {viewing.name}</a></p>
										{/if}
									</div>
								{/if}
								<dl>
									{#each d?.answers ?? [] as answer}
										<dt>{answer.label}</dt>
										<dd><div class="answer p-answer">{@html answerHtml(answer.text)}</div></dd>
									{:else}
										<dd class="p-muted">{$filling ? 'Loading answers' : 'Answers not imported.'}</dd>
									{/each}
								</dl>

								<div class="aside">
									<div class="box">
										<h3>Decision</h3>
										<div class="line"><span class="p-small p-muted">Final</span><Select small value={a.decision ?? ''} options={CHOICES} label="Final decision for {a.name}" on:change={event => decide(a.id, event.detail)} /></div>
										<p class="p-small p-muted yours">Your stance</p>
										<div class="options" role="radiogroup" aria-label="Your stance on {a.name}">
											{#each STANCES as option}
												<button type="button" role="radio" class="chip" class:on={stance(a) === option} aria-checked={stance(a) === option} style:--tone={color(option)} title={stance(a) === option ? 'Take your stance back' : `Set your stance to ${option}`} on:click={() => rateApplication(a.id, stance(a) === option ? '' : option)}>{option}</button>
											{/each}
										</div>
										{#each (d?.reviews ?? []).filter(review => review.by !== person.id) as review}
											<p class="p-small said"><Who id={review.by} fallback={review.by} /><span class="chip" style:--tone={color(review.stance)}>{review.stance}</span></p>
										{/each}
									</div>

									<div class="box">
										<h3>Applicant</h3>
										<p class="p-small">{[a.year, a.course, d?.university].filter(Boolean).join(', ')}</p>
										<p class="p-small">{a.track} track, applied {shortDay(a.submittedAt)}{a.cohortId ? `, cohort ${a.cohortId}` : ''}</p>
										{#if d?.previous}<p class="p-small"><span class="p-muted">Applied before</span> {d.previous}</p>{/if}
										{#each d?.files ?? [] as file}<p class="p-small"><a class="p-link" href={file.url ?? fileUrl(a, file.name)} target="_blank" rel="noreferrer" title="Open this file">{file.name}</a></p>{/each}
										{#if !beside && files.some(file => file.shows)}<p class="p-small"><button type="button" class="p-link" on:click={() => setBeside(true)}><i class="fa-solid fa-table-columns" aria-hidden="true"></i> Show the résumé side by side</button></p>{/if}
										{#each d?.links ?? [] as link}<p class="p-small"><a class="p-link" href={href(link.url)} target="_blank" rel="noreferrer">{link.label}</a></p>{/each}
										{#if d?.notes}<p class="p-small notes">{d.notes}</p>{/if}
									</div>

									{#if d?.scores?.length}
										<div class="box">
											<h3>Scores</h3>
											{#each d.scores as score}
												<p class="p-small"><strong>{score.label} <span class="p-num">{score.value}/5</span></strong>{#if score.note}<span class="p-muted">: {score.note}</span>{/if}</p>
											{/each}
										</div>
									{/if}

									{#if d?.ai?.length}
										<div class="box">
											<h3>AI reviews</h3>
											{#each d.ai as item}
												<div class="ai">
													<p class="p-small"><strong>{item.by}</strong>{#if item.verdict}<span class="chip" style:--tone={color(item.verdict)}>{item.verdict}</span>{/if}</p>
													{#if item.note}<div class="p-small p-answer">{@html answerHtml(item.note)}</div>{/if}
												</div>
											{/each}
										</div>
									{/if}
								</div>
							</div>
						{/if}
					</li>
				{:else}
					<li class="p-muted none">No applications match.</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

<style>
	.filters { display: flex; flex-wrap: wrap; gap: 8px; }
	.filters input { width: 280px; }
	header { flex-wrap: wrap; }
	li { padding: 0 !important; }
	.none { padding: 14px 16px !important; }
	.row { display: grid; grid-template-columns: minmax(0, 1fr) auto 120px 16px; align-items: center; gap: 16px; width: 100%; padding: 11px 16px; text-align: left; }
	.row:hover { background: var(--p-hover); }
	.row { cursor: pointer; }
	.expand { display: grid; place-items: center; width: 28px; height: 28px; margin: 0 -6px; border-radius: var(--p-radius); font-size: 11px; color: var(--maia-muted); }
	/* Only as wide as the name, so the rest of the row still opens the application. */
	.name { justify-self: start; max-width: 100%; font-weight: 600; }
	.who { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 10px; align-items: center; min-width: 0; }
	.who > :global(.p-avatar) { grid-row: span 2; width: 30px; height: 30px; font-size: 11.5px; }
	.who .p-small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	strong { font-weight: 600; }
	.chips { display: flex; align-items: center; gap: 4px; }
	.chips .p-small { margin-left: 8px; }
	/* Airtable-style option pills: a light fill with dark text, the same in both themes. */
	/* The rating's own colour, mixed with the page so it reads in both themes. */
	.chip { display: inline-block; padding: 1px 8px; border-radius: var(--p-radius); font-size: 13px; line-height: 20px; white-space: nowrap; color: var(--maia-ink); background: color-mix(in srgb, var(--tone) 60%, transparent); }
	:global(.dark) .chip { color: color-mix(in srgb, var(--tone) 80%, var(--maia-ink)); background: color-mix(in srgb, var(--tone) 24%, transparent); }
	.chip.dot { width: 10px; height: 10px; padding: 0; border-radius: 50%; background: color-mix(in srgb, var(--tone) 82%, var(--maia-ink)); }
	:global(.dark) .chip.dot { background: var(--tone); }
	.final { justify-self: end; }
	.detail { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(320px, 1fr); gap: 28px; padding: 6px 16px 20px; align-items: start; }
	dl { margin: 0; }
	dt { font-size: 13px; font-weight: 600; color: var(--maia-muted); margin-top: 12px; }
	dd { margin: 2px 0 0; overflow-wrap: anywhere; }
	.answer :global(p) { margin: 0 0 10px; }
	.answer :global(p:last-child) { margin-bottom: 0; }
	.aside { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
	.box { border: 1px solid var(--maia-border); border-radius: var(--p-radius); padding: 12px 14px; }
	h3 { margin: 0 0 10px; font-size: 14px; }
	.box p { margin: 0 0 6px; overflow-wrap: anywhere; }
	.box p:last-child { margin-bottom: 0; }
	.line { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	.yours { margin-top: 12px !important; }
	.options { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
	.options .chip { opacity: 0.55; border: 2px solid transparent; line-height: 22px; transition: opacity 120ms ease, border-color 120ms ease; }
	.options .chip:hover { opacity: 0.85; }
	.options .chip.on { opacity: 1; border-color: var(--maia-ink); font-weight: 600; }
	.said { display: flex; align-items: center; gap: 8px; }
	.notes { white-space: pre-wrap; color: var(--maia-muted); }
	.ai { padding: 8px 0; }
	.ai:first-of-type { border-top: 0; padding-top: 0; }
	.ai p { display: flex; align-items: center; gap: 8px; }
	/* With the résumé beside them, the answers and the boxes share the left column and the résumé keeps to
	   the right, held in view while the left side scrolls. */
	.detail.split { grid-template-columns: minmax(0, 1fr); }
	.viewer { display: flex; flex-direction: column; height: 75vh; margin-top: 12px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); overflow: hidden; }
	/* Moved by splitScreen to the right half of the window, full height. */
	.viewer:global(.split-screen) { position: fixed; top: 0; right: 0; bottom: 0; width: 50vw; height: auto; margin: 0; z-index: 1000; border: 0; border-left: 1px solid var(--maia-border); border-radius: 0; background: var(--maia-canvas); }
	/* Open and Hide at the left of its bar there, clear of anything floating at the window's top right. */
	:global(.split-screen) .viewer-bar > :is(a, button) { order: -1; }
	.viewer-bar { display: flex; align-items: center; gap: 12px; padding: 6px 10px; border-bottom: 1px solid var(--maia-border); }
	.sheets { flex: 1; display: flex; gap: 4px; min-width: 0; overflow-x: auto; }
	.sheet { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 2px 8px; border: 1px solid transparent; border-radius: var(--p-radius); background: none; color: var(--maia-muted); cursor: pointer; }
	.sheet.on { border-color: var(--maia-border); color: var(--maia-ink); font-weight: 600; }
	.viewer-bar a { white-space: nowrap; }
	.viewer iframe { flex: 1; width: 100%; border: 0; background: #fff; }
	.unshown { padding: 16px; }
	@media (max-width: 900px) {
		.row { grid-template-columns: minmax(0, 1fr) auto 16px; }
		.side { display: none; }
		.detail, .detail.split { grid-template-columns: 1fr; gap: 8px; }
	}
</style>
