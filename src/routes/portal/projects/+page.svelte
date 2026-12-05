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
	import { VISIBILITY, can, type Project, type Visibility } from '$lib/portal/model';
	import { audience, contactOf, onProject } from '$lib/portal/projects';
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
	// Alphabetical, whether or not you are on them; the Joined mark shows which are yours. Activities kept as
	// projects (tool 'activity') are on the Activities page instead.
	$: active = $db.projects.filter(p => p.status === 'active' && p.tool !== 'activity').sort((a, b) => a.name.localeCompare(b.name));
	$: proposed = $db.projects.filter(p => p.status === 'proposed');
	$: closed = $db.projects.filter(p => p.status === 'closed');
	// Logged hours plus the ones counted automatically (facilitated sessions).
	$: last = (project: Project) => activity($db, project).map(entry => entry.at).sort().at(-1);
	$: hours = (project: Project) => total(activity($db, project));
	const weeks = lastWeeks(8, dayKey(new Date()));
	$: bars = (project: Project) => weekly(activity($db, project), weeks);
	// A list of contributors stops at two lines on the card: names are dropped from the end
	// until it fits, with "and N more" on the same line. The project page has everyone.
	function twoLines(node: HTMLElement) {
		const items = [...node.querySelectorAll<HTMLElement>('.item')];
		const more = node.querySelector<HTMLElement>('.more')!;
		const fit = () => {
			for (const item of items) item.hidden = false;
			more.hidden = true;
			const limit = parseFloat(getComputedStyle(node).lineHeight) * 2 + 2;
			for (let shown = items.length; shown > 1 && node.getBoundingClientRect().height > limit; ) {
				items[--shown].hidden = true;
				more.hidden = false;
				more.textContent = ` and ${items.length - shown} more`;
			}
		};
		fit();
		// Refit when the card changes width.
		const watch = new ResizeObserver(fit);
		watch.observe(node.parentElement!);
		return { destroy: () => watch.disconnect() };
	}

	let proposing = false;
	let draft = blank();
	function blank() {
		return { name: '', summary: '', visibility: 'members' as Visibility, open: true };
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
							<Select value={draft.open ? 'open' : 'closed'} label="Joining" options={[{ value: 'open', label: 'Anyone who can see it can ask to join' }, { value: 'closed', label: 'Only leads add people' }]} on:change={event => (draft.open = event.detail === 'open')} />
						</div>
					</div>
					<div class="actions">
						<button title="Close without proposing a project" type="button" class="p-btn" on:click={() => (proposing = false)}>Cancel</button>
						<button title={exec ? 'Create the project and make it live' : 'Send the proposal to exec to approve'} type="submit" class="p-btn primary">{exec ? 'Create project' : 'Send proposal'}</button>
					</div>
				</div>
			</form>
		{/if}

		{#if proposed.length}
			<h2 class="section">Waiting for approval</h2>
			<ul class="cards">
				{#each proposed as project (project.id)}
					<li class="p-card p-pad card">
						<h3>{project.name}</h3>
						<p>{project.summary}</p>
						<p class="p-small p-muted">Proposed by <Who id={project.proposedBy} />, {ago(project.createdAt)}. {VISIBILITY[project.visibility]}.</p>
						{#if exec}
							<div class="actions left">
								<button title="Make this project live, with the proposer as its lead" type="button" class="p-btn small primary" on:click={() => reviewProject(project.id, true)}>Approve</button>
								<button title="Turn this proposal down" type="button" class="p-btn small" on:click={() => reviewProject(project.id, false)}>Decline</button>
							</div>
						{:else}
							<p class="p-small p-warn">Waiting for an exec.</p>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		<h2 class="section">Active projects</h2>
		<ul class="cards">
			{#each active as project (project.id)}
				{@const mine = onProject(project, person.id)}
				{@const contact = contactOf(project)}
				<li class="p-card p-pad card">
					<div class="p-row top">
						<h3><i class={project.icon} aria-hidden="true"></i><a class="title" href="/portal/projects/{project.id}/">{project.name}</a><span class="p-tag see" title="Who can see this project">{audience(project)}</span></h3>
						{#if mine}<span class="p-tag organizer">{project.inactiveIds.includes(person.id) ? 'Joined, inactive' : 'Joined'}</span>{:else if project.viewerIds?.includes(person.id)}<span class="p-tag">Viewer</span>{/if}
					</div>
					<p>{project.summary}</p>
					{#if project.leadIds.length}
						<p class="names"><span class="p-muted">{project.leadIds.length === 1 ? 'Lead' : 'Leads'}</span>
							{#each sorted(project.leadIds) as id, i (id)}{i ? ', ' : ''}{#if id === contact}<span class="contact" title="Point of contact"><Who {id} /></span>{:else}<Who {id} />{/if}{/each}
						</p>
					{/if}
					{#if project.contributorIds.length}
						<p class="names"><span class="p-muted">Contributors</span>
							{#key project.contributorIds.join()}<span class="list" use:twoLines>{#each sorted(project.contributorIds) as id, i (id)}<span class="item">{i ? ', ' : ''}<Who {id} /></span>{/each}<span class="p-muted more" hidden></span></span>{/key}
						</p>
					{/if}
					<p class="p-small p-muted foot">
						<span>{project.open ? 'Open to join, ' : ''}{last(project) ? `${project.open ? 'updated' : 'Updated'} ${ago(last(project) ?? '')}` : project.open ? 'no updates yet' : 'No updates yet'}</span>
						<span class="tally"><Spark values={bars(project)} label="Hours on {project.name}" /><span class="p-num" title="Hours logged on this project">{hours(project)} h</span></span>
					</p>
				</li>
			{:else}
				<li class="p-card p-empty">No projects yet. Propose the first one.</li>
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
	.actions.left { justify-content: flex-start; margin-top: 12px; }
	.section { font-size: 15px; margin: 28px 0 10px; }
	.section:first-of-type { margin-top: 0; }
	.cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
	.card { position: relative; display: flex; flex-direction: column; height: 100%; }
	.card h3 { display: flex; align-items: center; gap: 10px; font-size: 16px; min-width: 0; }
	.card h3 i { color: var(--maia-accent); font-size: 15px; flex: none; }
	/* The whole card opens the project; the names on it sit above that and open profiles. */
	.title::before { content: ''; position: absolute; inset: 0; border-radius: inherit; }
	.title:hover { color: var(--maia-accent); }
	.card p { margin: 8px 0 0; }
	.top { align-items: flex-start; }
	.names { font-size: 14px; line-height: 1.7; }
	.names > .p-muted { display: block; font-size: 12px; line-height: 1.3; }
	.names :global(.p-who) { position: relative; z-index: 1; }
	/* The point of contact is set in heavy type. */
	.contact { position: relative; z-index: 1; }
	.contact :global(.p-who) { font-weight: 800; }
	.tally { display: inline-flex; align-items: flex-end; gap: 10px; }
	.list { display: block; }
	.more { white-space: nowrap; }
	.foot { margin-top: auto !important; padding-top: 4px; display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
	@media (max-width: 700px) { .cols { grid-template-columns: 1fr; } }
	.old > span:first-child { display: inline-flex; align-items: center; gap: 10px; }
</style>
