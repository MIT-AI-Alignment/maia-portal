<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Spark from '$lib/portal/components/Spark.svelte';
	import { activity, hours as total, lastWeeks, weekly } from '$lib/portal/activity';
	// Every project you may see, as cards. Anyone here can propose one; an exec approves it.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import Everyone from '../activity/Everyone.svelte';
	import Recent from './Recent.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, me, peopleById, proposeProject, reviewProject } from '$lib/portal/store';
	import { TERM, VISIBILITY, can, type Project, type Visibility } from '$lib/portal/model';
	import { audience, automatic, onProject } from '$lib/portal/projects';
	import { ago, dayKey } from '$lib/portal/format';

	$: person = $me!;
	// Two views of the same work: the projects themselves and what is being logged on them.
	const VIEWS = [{ id: '', label: 'Projects' }, { id: 'activity', label: 'Summary' }, { id: 'recent', label: 'Recent' }];
	$: view = VIEWS.find(item => item.id === $page.url.searchParams.get('view'))?.id ?? '';
	const show = (id: string) => goto(id ? `?view=${id}` : '/portal/projects/', { noScroll: true, keepFocus: true });
	$: allowed = can(person.role, 'jobs');
	$: exec = can(person.role, 'approvals');
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	// By first name, so a list reads the same every time.
	$: sorted = (ids: string[]) => [...ids].sort((a, b) => name(a).localeCompare(name(b)));
	// Alphabetical, whether or not you are on them; the Joined mark shows which are yours. Programs kept as
	// projects (tool 'activity') are on the Programs page instead.
	$: active = $db.projects.filter(p => p.status === 'active' && p.tool !== 'activity').sort((a, b) => a.name.localeCompare(b.name));
	// Yours first, as larger cards with your own hours; then the rest.
	$: yours = active.filter(p => onProject(p, person.id));
	$: rest = active.filter(p => !onProject(p, person.id));
	$: myEntries = (project: Project) => activity($db, project).filter(entry => entry.authorId === person.id && !entry.status);
	// This term only, yours against everyone's, so the pair reads as a share.
	$: mine = (project: Project) => total(myEntries(project), TERM.start);
	$: termHours = (project: Project) => total(activity($db, project), TERM.start);
	$: myLast = (project: Project) => myEntries(project).map(entry => entry.date).sort().at(-1);
	$: proposed = $db.projects.filter(p => p.status === 'proposed');
	$: closed = $db.projects.filter(p => p.status === 'closed');
	// Logged hours plus the ones counted automatically (facilitated sessions).
	$: hours = (project: Project) => total(activity($db, project));
	const weeks = lastWeeks(8, dayKey(new Date()));
	$: bars = (project: Project) => weekly(activity($db, project), weeks);
	let proposing = false;
	let draft = blank();
	function blank() {
		return { name: '', summary: '', visibility: 'organizers' as Visibility, anyoneJoins: false };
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
		{#if allowed && !proposing && !view}<button title="Suggest a new project. An exec approves it before it goes live." type="button" class="p-btn primary" on:click={() => (proposing = true)}>Propose a project</button>{/if}
	</div>

	{#if allowed}
		<div class="p-tabs" role="tablist">
			{#each VIEWS as item}<button role="tab" aria-selected={view === item.id} on:click={() => show(item.id)}>{item.label}</button>{/each}
		</div>
	{/if}

	{#if !allowed}
		<p class="p-card p-empty">Only members and organizers can see this page.</p>
	{:else if view === 'activity'}
		<Everyone />
	{:else if view === 'recent'}
		<Recent />
	{:else}
		{#if proposing}
			<form class="p-card new" on:submit|preventDefault={propose}>
				<header><h2>Propose a project</h2><span class="p-small p-muted">{exec ? 'Starts straight away' : 'An exec approves it before it goes live'}</span></header>
				<div class="p-pad p-stack">
					<label class="p-field"><span>Name</span><input class="p-input" bind:value={draft.name} required maxlength="80" /></label>
					<label class="p-field"><span>What is it, and why now?</span><textarea class="p-input" bind:value={draft.summary} required></textarea></label>
					<div class="cols">
						<div class="p-field"><span>Visibility</span>
							<Select bind:value={draft.visibility} label="Visibility" options={Object.entries(VISIBILITY).map(([value, label]) => ({ value, label }))} />
						</div>
						<div class="p-field"><span>Joining</span>
							<Select value={draft.anyoneJoins ? 'join' : 'ask'} label="Joining" options={[{ value: 'ask', label: 'Anyone who can see it can ask to join' }, { value: 'join', label: 'Anyone who can see it can join' }]} on:change={event => (draft.anyoneJoins = event.detail === 'join')} />
						</div>
					</div>
					<div class="actions">
						<button title="Close without proposing a project" type="button" class="p-btn" on:click={() => (proposing = false)}>Cancel</button>
						<button title={exec ? 'Create the project and make it live' : 'Send the proposal to exec to approve'} type="submit" class="p-btn primary">{exec ? 'Create project' : 'Send proposal'}</button>
					</div>
				</div>
			</form>
		{/if}

		{#if yours.length}
			<h2 class="section">Your projects</h2>
			<ul class="p-card p-list rows">
				{#each yours as project (project.id)}
					<li class="line mine">
						<span class="name">
							<i class={project.icon} aria-hidden="true"></i>
							<a class="title" href="/portal/projects/{project.id}/">{project.name}</a>
							{#if project.leadIds.includes(person.id)}<span class="p-tag organizer">Lead</span>{/if}
						</span>
						<span class="figure" title="You logged {mine(project)} h of the {termHours(project)} h logged on {project.name} this term"><strong class="p-num">{mine(project)} h</strong> <span class="p-num p-muted">of {termHours(project)}</span></span>
						<span class="when p-small p-muted">{myLast(project) ? `Last logged ${ago(myLast(project) + 'T12:00:00')}` : 'Nothing logged yet'}</span>
						<span class="act">{#if !automatic(project) && !project.inactiveIds.includes(person.id)}<a class="p-btn small primary" href="/portal/projects/{project.id}/#log" title="Open the project and log what you did">Log hours</a>{/if}</span>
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
							<p class="p-small p-muted">Proposed by <Who id={project.proposedBy} />, {ago(project.createdAt)}. {VISIBILITY[project.visibility]}.</p>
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
		<ul class="p-card p-list rows">
			{#each rest as project (project.id)}
				<li class="line other">
					<span class="name">
						<i class={project.icon} aria-hidden="true"></i>
						<a class="title" href="/portal/projects/{project.id}/">{project.name}</a>
						<span class="p-tag see" title="Who can see this project">{audience(project)}</span>
					</span>
					<span class="about p-cut p-muted">{project.summary}</span>
					<span class="leads p-small p-cut">{#each sorted(project.leadIds) as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}</span>
					<span class="tally"><Spark values={bars(project)} label="Hours on {project.name}" /><span class="p-num" title="Hours logged on this project">{hours(project)} h</span></span>
				</li>
			{:else}
				<li class="p-empty">{yours.length ? 'No other projects.' : 'No projects yet. Propose the first one.'}</li>
			{/each}
		</ul>

		{#if closed.length}
			<h2 class="section">Archived</h2>
			<ul class="p-card p-list">
				{#each closed as project (project.id)}
					<li class="p-row old">
						<span><a class="p-link" href="/portal/projects/{project.id}/">{project.name}</a>{#if onProject(project, person.id)}<span class="p-tag organizer">You were on it</span>{/if}</span>
						<span class="p-small p-muted">{#each project.leadIds as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}, {hours(project)} h logged</span>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>

<style>
	.new { margin-bottom: 28px; max-width: 820px; }
	.cols { display: grid; grid-template-columns: 1fr 1.3fr; gap: 12px; }
	.cols > * { min-width: 0; }
	.actions { display: flex; justify-content: flex-end; gap: 8px; }
	.section { font-size: 15px; margin: 28px 0 10px; }
	.section:first-of-type { margin-top: 0; }
	/* One project to a line. The name opens the project; the whole line is the target. */
	.rows > li + li { border-top: 1px solid var(--maia-border); }
	.line { position: relative; display: grid; align-items: center; column-gap: 20px; padding: 12px 16px; }
	.line:hover { background: var(--p-hover); }
	.mine { grid-template-columns: minmax(0, 1fr) 8em 10em 6.5em; }
	.other { grid-template-columns: minmax(0, max-content) minmax(0, 1fr) minmax(0, 10em) auto; }
	.other .name { max-width: 22em; }
	.name { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.name i { color: var(--maia-muted); font-size: 14px; width: 16px; text-align: center; flex: none; }
	.title { color: inherit; text-decoration: none; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.title::before { content: ''; position: absolute; inset: 0; }
	.line:hover .title { color: var(--maia-accent); }
	.name .p-tag { flex: none; }
	.figure { white-space: nowrap; }
	.figure strong { font-size: 16px; font-weight: 600; }
	.when { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.act { display: flex; justify-content: flex-end; }
	/* Buttons and names sit above the line's link. */
	.act, .leads :global(.p-who) { position: relative; z-index: 1; }
	.about { font-size: 14px; }
	.proposal { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 12px 16px; }
	.proposal .words { min-width: 0; }
	.proposal p { margin: 2px 0 0; }
	.proposal strong { font-weight: 600; }
	@media (max-width: 700px) { .proposal { flex-direction: column; align-items: stretch; } }
	.tally { display: inline-flex; align-items: flex-end; gap: 10px; justify-self: end; white-space: nowrap; }
	.tally .p-num { min-width: 3.5em; text-align: right; }
	@media (max-width: 900px) {
		.mine { grid-template-columns: minmax(0, 1fr) auto; row-gap: 4px; }
		.mine .name { grid-column: 1 / -1; }
		.mine .figure { grid-column: 1; grid-row: 2; }
		.mine .when { grid-column: 1; grid-row: 3; }
		.mine .act { grid-column: 2; grid-row: 2 / 4; align-self: center; }
		.other { grid-template-columns: minmax(0, 1fr) auto; row-gap: 4px; }
		.other .name { grid-column: 1 / -1; max-width: none; }
		.other .about { grid-column: 1; }
		.other .tally { grid-column: 2; grid-row: 2; }
		.other .tally :global(.spark), .other .leads { display: none; }
	}
	@media (max-width: 700px) { .cols { grid-template-columns: 1fr; } }
	.old > span:first-child { display: inline-flex; align-items: center; gap: 10px; }
</style>
