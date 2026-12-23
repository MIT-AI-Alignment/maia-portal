<script lang="ts">
	// Projects for fellows, members and affiliates. Until projects open to them (PROJECTS_OPEN in opening.ts) it shows none: the other tabs
	// and the offer to help are grayed. Then each live project is a card with what it is and who is on it, and Ask to join
	// opens the Help with MAIA form with that project chosen. No card opens a project, and there are no hours or logged work.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import Faces from '$lib/portal/components/Faces.svelte';
	import { semesters } from '$lib/portal/history';
	import type { Project } from '$lib/portal/model';
	import { HELP_SOON, PROJECTS_OPEN } from '$lib/portal/opening';
	import { HELP_WORDS } from '$lib/portal/portalForms';
	import { helpForm, listsProject } from '$lib/portal/projects';
	import { db, me } from '$lib/portal/store';
	import Briefs from './Briefs.svelte';

	const FACES = 8;
	const show = (id: string) => goto(id ? `?view=${id}` : '/portal/projects/', { noScroll: true, keepFocus: true });
	$: briefs = PROJECTS_OPEN && ['briefs', 'activity'].includes($page.url.searchParams.get('view') ?? '');
	$: projects = $db.projects.filter(p => PROJECTS_OPEN && p.status === 'active' && p.tool !== 'activity' && listsProject(p, $me!)).sort((a, b) => a.name.localeCompare(b.name));
	const crew = (project: Project) => [...project.leadIds, ...project.contributorIds];
</script>

<div class="p-tabs" role="tablist">
	<button type="button" role="tab" aria-selected={!briefs} on:click={() => show('')}>Projects</button>
	{#if PROJECTS_OPEN}
		<button type="button" role="tab" aria-selected={briefs} on:click={() => show('briefs')}>Briefs</button>
	{:else}
		{#each ['Briefs', 'Updates'] as label}<button type="button" role="tab" aria-selected="false" disabled title="{label} aren't open yet">{label}</button>{/each}
	{/if}
</div>

{#if briefs}
	<Briefs />
{:else}
	<section class="p-card help" class:closed={!PROJECTS_OPEN} data-tour="help">
		<div><h2>Want to help with a project?</h2><p>{PROJECTS_OPEN ? HELP_WORDS : HELP_SOON}</p></div>
		{#if PROJECTS_OPEN}<a class="p-btn primary" href={helpForm()} title="Open the Help with MAIA form">I want to help</a>
		{:else}<button type="button" class="p-btn" disabled title="Not open yet">I want to help</button>{/if}
	</section>
	{#if projects.length}
		<ul>
			{#each projects as project (project.id)}
				<li class="p-card">
					<div class="top">
						<i class={project.icon} aria-hidden="true"></i>
						<h3 class="p-cut">{project.name}</h3>
						{#if semesters(project)}<span class="p-small p-muted terms">{semesters(project)}</span>{/if}
					</div>
					{#if project.summary}<p class="about p-clamp">{project.summary}</p>{/if}
					<div class="foot">
						{#if crew(project).length}<Faces ids={crew(project).slice(0, FACES)} />{#if crew(project).length > FACES}<span class="p-small p-muted">+{crew(project).length - FACES}</span>{/if}
						{:else}<span class="p-small p-muted">Nobody yet</span>{/if}
						<a class="p-btn small ask" href={helpForm(project)} title="Ask to join {project.name}">Ask to join</a>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

<style>
	.p-tabs button:disabled { opacity: 0.45; cursor: not-allowed; color: var(--maia-muted); }
	.help { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; padding: 16px; margin-bottom: 28px; }
	h2 { font-size: 16px; }
	.help p { margin: 4px 0 0; font-size: 14px; color: var(--maia-muted); }
	/* Grayed, with the line that says when it opens still easy to read. */
	.closed h2 { color: var(--maia-muted); }
	.help .p-btn { flex: none; }
	@media (max-width: 560px) { .help { flex-direction: column; align-items: stretch; } }
	ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 12px; }
	li { display: flex; flex-direction: column; gap: 10px; padding: 16px; min-width: 0; }
	.top { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.top i { flex: none; width: 16px; font-size: 14px; text-align: center; color: var(--maia-muted); }
	h3 { font-family: inherit; font-size: inherit; font-weight: 600; letter-spacing: normal; text-transform: none; min-width: 0; }
	.terms { flex: none; }
	.about { margin: 0; font-size: 14px; color: var(--maia-muted); }
	.foot { display: flex; align-items: center; gap: 10px; margin-top: auto; }
	.ask { margin-left: auto; }
</style>
