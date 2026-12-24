<script lang="ts">
	import { keepDraft, keptDraft } from '$lib/portal/drafts';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Spark from '$lib/portal/components/Spark.svelte';
	import { ranIn, semesters } from '$lib/portal/history';
	import Faces from '$lib/portal/components/Faces.svelte';
	import { activity, hours as total, lastWeeks, weekly } from '$lib/portal/activity';
	// Every project you may see, as cards, for organizers and exec; Outside.svelte is the page for everyone else. An organizer can
	// propose a project; an exec approves it.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import Briefs from './Briefs.svelte';
	import Updates from './Updates.svelte';
	import Outside from './Outside.svelte';
	import { db, me, peopleById, proposeProject, reviewProject } from '$lib/portal/store';
	import { TERM, can, type Project } from '$lib/portal/model';
	import { automatic, canSeeProject, onProject } from '$lib/portal/projects';
	import { insider } from '$lib/portal/opening';
	import { ago, dayKey, shortDay } from '$lib/portal/format';
	import { hasPulse, pulseNow } from '$lib/portal/pulse';
	import { owedBy } from '$lib/portal/updatePost';
	import { pretend } from '$lib/portal/updateTrial';
	import UpdateReminder from '$lib/portal/components/UpdateReminder.svelte';

	$: person = $me!;
	// The projects themselves, the brief each owes twice a month, and what people post in between.
	const VIEWS = [{ id: '', label: 'Projects' }, { id: 'briefs', label: 'Briefs' }, { id: 'updates', label: 'Updates' }];
	// What these tabs were called before, in links already sent.
	const WAS: Record<string, string> = { activity: 'briefs', recent: 'updates' };
	$: asked = $page.url.searchParams.get('view') ?? '';
	$: view = VIEWS.find(item => item.id === (WAS[asked] ?? asked))?.id ?? '';
	const show = (id: string) => goto(id ? `?view=${id}` : '/portal/projects/', { noScroll: true, keepFocus: true });
	// Leads are asked here, and nowhere else on the portal, for a brief that is late or due within a week.
	$: owed = owedBy($db.projects, person, $pretend);
	$: exec = can(person.role, 'approvals');
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	// By first name, so a list reads the same every time.
	$: sorted = (ids: string[]) => [...ids].sort((a, b) => name(a).localeCompare(name(b)));
	// Alphabetical. Programs kept as
	// projects (tool 'activity') are on the Programs page instead.
	$: active = $db.projects.filter(p => p.status === 'active' && p.tool !== 'activity' && canSeeProject(p, person)).sort((a, b) => a.name.localeCompare(b.name));
	// Yours first, as larger cards with your own hours; then the rest, those with the most people first.
	$: yours = active.filter(p => onProject(p, person.id));
	const size = (project: Project) => project.leadIds.length + project.contributorIds.length;
	$: rest = active.filter(p => !onProject(p, person.id)).sort((a, b) => size(b) - size(a));
	$: myEntries = (project: Project) => activity($db, project).filter(entry => entry.authorId === person.id && !entry.status);
	// This term only, yours against everyone's, so the pair reads as a share.
	$: mine = (project: Project) => total(myEntries(project), TERM.start);
	$: termHours = (project: Project) => total(activity($db, project), TERM.start);
	$: myLast = (project: Project) => myEntries(project).map(entry => entry.date).sort().at(-1);
	$: proposed = $db.projects.filter(p => p.status === 'proposed' && canSeeProject(p, person));
	$: closed = $db.projects.filter(p => p.status === 'closed' && canSeeProject(p, person));
	// Logged hours plus the ones counted automatically (facilitated sessions).
	$: hours = (project: Project) => total(activity($db, project));
	const weeks = lastWeeks(8, dayKey(new Date()));
	$: bars = (project: Project) => weekly(activity($db, project), weeks);
	// Who is on a project, leads first, each group by name; as many faces as fit, then a count.
	const FACES = 8;
	$: crew = (project: Project) => [...sorted(project.leadIds), ...sorted(project.contributorIds)];
	// A live project's card has the faces of the people active on it now, then one number: how many others there are, inactive ones included,
	// or how many in all when every one of them has a face.
	$: on = (project: Project) => crew(project).filter(id => !project.inactiveIds.includes(id));
	$: count = (project: Project) => {
		const all = crew(project).length, more = all - Math.min(on(project).length, FACES);
		return !all ? 'Nobody yet' : more === all ? 'Nobody active' : more ? `+${more}` : all === 1 ? '1 person' : `${all} people`;
	};
	// A proposal not sent yet is there again, with the form open (drafts.ts).
	let draft = keptDraft('proposal', blank());
	let proposing = !!(draft.name || draft.summary);
	$: keepDraft('proposal', draft.name || draft.summary ? draft : null);
	function blank() {
		return { name: '', summary: '' };
	}
	function propose() {
		const id = proposeProject(draft);
		proposing = false;
		draft = blank();
		if (id && exec) goto(`/portal/projects/${id}/`);
	}
</script>

<svelte:head><title>Projects | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Projects<PageHelp /></h1>
		</div>
		{#if insider(person) && !proposing && !view}<button title="Suggest a new project. An exec approves it before it goes live." type="button" class="p-btn primary" on:click={() => (proposing = true)}>Propose a project</button>{/if}
	</div>

	{#if !insider(person)}
		<Outside />
	{:else}
	<div class="p-tabs" role="tablist">
		{#each VIEWS as item}<button role="tab" aria-selected={view === item.id} on:click={() => show(item.id)}>{item.label}</button>{/each}
	</div>

	{#if view === 'briefs'}
		<Briefs />
	{:else if view === 'updates'}
		<Updates />
	{:else}
		{#if proposing}
			<form class="p-card new" on:submit|preventDefault={propose}>
				<header><h2>Propose a project</h2><span class="p-small p-muted">{exec ? 'Starts straight away' : 'An exec approves it before it goes live'}</span></header>
				<div class="p-pad p-stack">
					<label class="p-field"><span>Name</span><input class="p-input" bind:value={draft.name} required maxlength="80" /></label>
					<label class="p-field"><span>What is it, and why now?</span><textarea class="p-input" bind:value={draft.summary} required></textarea></label>
					<div class="actions">
						<button title="Close and delete what you wrote" type="button" class="p-btn" on:click={() => { draft = blank(); proposing = false; }}>Cancel</button>
						<button title={exec ? 'Create the project and make it live' : 'Send the proposal to exec to approve'} type="submit" class="p-btn primary">{exec ? 'Create project' : 'Send proposal'}</button>
					</div>
				</div>
			</form>
		{/if}

		<UpdateReminder {owed} />

		{#if yours.length}
			<h2 class="section">Your projects</h2>
			<ul class="cards">
				{#each yours as project (project.id)}
					<li class="p-card card">
						<div class="top">
							<i class={project.icon} aria-hidden="true"></i>
							<a class="title" href="/portal/projects/{project.id}/">{project.name}</a>
							{#if semesters(project)}<span class="p-small p-muted terms">{semesters(project)}</span>{/if}
							{#if project.leadIds.includes(person.id)}<span class="p-tag organizer">Lead</span>{/if}
						</div>
						{#if project.summary}<p class="about p-clamp">{project.summary}</p>{/if}
						<div class="people">
							<Faces ids={on(project).slice(0, FACES)} />
							<span class="p-small p-muted" title="{crew(project).length} on the project, inactive people included">{count(project)}</span>
							{#if hasPulse(project) && pulseNow(project).open && !project.leadIds.includes(person.id)}<a class="beat p-small" class:p-warn={pulseNow(project).late} href="/portal/projects/{project.id}/#status" title="Write the brief">{pulseNow(project).late ? 'Brief late' : `Brief due ${shortDay(pulseNow(project).due)}`}</a>{/if}
						</div>
						<div class="foot">
							<span class="figure" title="You logged {mine(project)} h of the {termHours(project)} h logged on {project.name} this term"><strong class="p-num">{mine(project)} h</strong> <span class="p-num p-muted">of {termHours(project)}</span></span>
							<span class="when p-small p-muted">{myLast(project) ? `Last logged ${ago(myLast(project) + 'T12:00:00')}` : 'Nothing logged yet'}</span>
							{#if !automatic(project) && !project.inactiveIds.includes(person.id)}<a class="p-btn small primary act" href="/portal/projects/{project.id}/#log" title="Open the project and log what you did">Log hours</a>{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}

		{#if proposed.length}
			<h2 class="section">Waiting for approval</h2>
			<ul class="p-card p-list rows">
				{#each proposed as project (project.id)}
					<li class="proposal">
						<div class="words">
							<strong>{project.name}</strong>
							<p class="p-clamp">{project.summary}</p>
							<p class="p-small p-muted">Proposed by <Who id={project.proposedBy} />, {ago(project.createdAt)}.</p>
						</div>
						{#if exec}
							<div class="actions">
								<button title="Turn this proposal down" type="button" class="p-btn small" on:click={() => reviewProject(project.id, false)}>Decline</button>
								<button title="Make this project live, with the proposer as its lead" type="button" class="p-btn small primary" on:click={() => reviewProject(project.id, true)}>Approve</button>
							</div>
						{:else}
							<span class="p-small p-warn">Waiting for an exec</span>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		<h2 class="section">{yours.length ? 'Other projects' : 'Active projects'}</h2>
		<ul class="cards">
			{#each rest as project (project.id)}
				<li class="p-card card">
					<div class="top">
						<i class={project.icon} aria-hidden="true"></i>
						<a class="title" href="/portal/projects/{project.id}/">{project.name}</a>
						{#if semesters(project)}<span class="p-small p-muted terms">{semesters(project)}</span>{/if}
					</div>
					{#if project.summary}<p class="about p-clamp">{project.summary}</p>{/if}
					<div class="people">
						<Faces ids={on(project).slice(0, FACES)} />
						<span class="p-small p-muted" title="{crew(project).length} on the project, inactive people included">{count(project)}</span>
					</div>
					<div class="foot">
						<span class="tally"><Spark values={bars(project)} label="Hours on {project.name}" /><span class="p-num" title="Hours logged on this project">{hours(project)} h</span></span>
					</div>
				</li>
			{:else}
				<li class="p-card p-empty">{yours.length ? 'No other projects.' : 'No projects yet. Propose the first one.'}</li>
			{/each}
		</ul>

		{#if closed.length}
			<h2 class="section">Archived</h2>
			<ul class="p-card p-list">
				{#each closed as project (project.id)}
					<li class="p-row old">
						<span><a class="p-link" href="/portal/projects/{project.id}/">{project.name}</a>{#if onProject(project, person.id)}<span class="p-tag organizer">You were on it</span>{/if}</span>
						<span class="ran">
							<Faces ids={crew(project).slice(0, FACES)} label={(id, name) => `${name}${project.leadIds.includes(id) ? ', lead' : ''}`} />
							{#if crew(project).length > FACES}<span class="p-small p-muted">+{crew(project).length - FACES}</span>{/if}
							<span class="p-small p-muted">{[ranIn(project, activity($db, project)) || (exec ? 'Semester not set' : ''), `${hours(project)} h logged`].filter(Boolean).join(', ')}</span>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
	{/if}
</div>

<style>
	.new { margin-bottom: 28px; max-width: 820px; }
	.actions { display: flex; justify-content: flex-end; gap: 8px; }
	.section { font-size: 15px; margin: 28px 0 10px; }
	.section:first-of-type { margin-top: 0; }
	.rows > li + li { border-top: 1px solid var(--maia-border); }
	/* Projects as cards: name, what it is, who is on it, and hours. The name opens the project; the whole card is the target. */
	.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 12px; }
	.card { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 16px; min-width: 0; }
	.card:hover { background: var(--p-hover); }
	.top { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.top i { color: var(--maia-muted); font-size: 14px; width: 16px; text-align: center; flex: none; }
	.title { color: inherit; text-decoration: none; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.title::before { content: ''; position: absolute; inset: 0; }
	.card:hover .title { color: var(--maia-accent); }
	.top .p-tag, .terms { flex: none; }
	.about { margin: 0; font-size: 14px; color: var(--maia-muted); }
	.people { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.foot { margin-top: auto; display: flex; align-items: center; gap: 12px; min-width: 0; }
	.figure { white-space: nowrap; }
	.figure strong { font-size: 16px; font-weight: 600; }
	.when { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.beat { position: relative; z-index: 1; margin-left: auto; white-space: nowrap; font-weight: 600; }
	.beat:hover { text-decoration: underline; text-underline-offset: 3px; }
	/* Sits above the card's link. */
	.act { position: relative; z-index: 1; margin-left: auto; }
	.proposal { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 12px 16px; }
	.proposal .words { min-width: 0; }
	.proposal p { margin: 2px 0 0; }
	.proposal strong { font-weight: 600; }
	@media (max-width: 700px) { .proposal { flex-direction: column; align-items: stretch; } }
	.tally { display: inline-flex; align-items: flex-end; gap: 10px; white-space: nowrap; }
	.ran { display: inline-flex; align-items: center; gap: 10px; }
	@media (max-width: 560px) { .old { flex-wrap: wrap; row-gap: 8px; } }
	.old > span:first-child { display: inline-flex; align-items: center; gap: 10px; }
</style>
