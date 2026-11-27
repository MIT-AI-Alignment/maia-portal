<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { tick } from 'svelte';
	import { fade, slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { browser } from '$app/environment';
	import { page } from '$app/stores';
	import { db, me } from '$lib/portal/store';
	import Who from '$lib/portal/components/Who.svelte';
	import { ROLES, type Role } from '$lib/portal/model';
	import { HANDBOOK, docUrl } from '$lib/portal/handbook';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	// Two pages are worked out from the portal's own records instead of written: the roles
	// table, and who holds each job this term. Each is listed under a group like a chapter.
	const LIVE: Record<string, { title: string; group: string }> = {
		leads: { title: 'Who runs what this term', group: 'Leadership' },
		roles: { title: 'Roles at a glance', group: 'Leadership' }
	};
	const GROUPS = [...new Set(HANDBOOK.map(item => item.group))];
	const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

	// The address names a chapter, and optionally a section of it: #member/what-you-get
	$: hash = decodeURIComponent($page.url.hash.slice(1));
	$: id = hash.split('/')[0];
	$: doc = HANDBOOK.find(item => item.id === id) ?? HANDBOOK[0];
	$: live = LIVE[id];
	$: group = live?.group ?? doc.group;
	$: execs = $db.people.filter(p => p.role === 'exec').sort((a, b) => a.name.localeCompare(b.name));
	$: titled = $db.people.filter(p => p.titles?.length).flatMap(p => p.titles!.map(title => ({ title, id: p.id }))).sort((a, b) => a.title.localeCompare(b.title));
	$: running = $db.projects.filter(p => p.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
	let shut: Record<string, boolean> = {};
	$: shut[group] = false;
	// Changing chapter or section glides there; nothing snaps.
	const calm = browser && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const glide = { duration: calm ? 0 : 240, easing: cubicOut };
	$: if (browser) tick().then(() => (hash.includes('/') ? document.getElementById(hash)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }) : scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })));
</script>

<svelte:head><title>{live?.title ?? doc.title} | MAIA portal</title></svelte:head>

<div class="p-page wide">
	<div class="p-head">
		<div>
			<h1>Handbook<PageHelp /></h1>
		</div>
	</div>

	<div class="layout">
		<nav aria-label="Handbook contents">
			{#each GROUPS as name (name)}
				<button type="button" class="group" aria-expanded={!shut[name]} title={shut[name] ? 'Show these chapters' : 'Hide these chapters'} on:click={() => (shut[name] = !shut[name])}>
					<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" /></svg>{name}
				</button>
				{#if !shut[name]}
					<ul class="tree" transition:slide={glide}>
						{#each HANDBOOK.filter(item => item.group === name) as item (item.id)}
							<li>
								<a href="#{item.id}" aria-current={!live && item.id === doc.id ? 'page' : undefined}>{item.title}</a>
								{#if !live && item.id === doc.id}
									<ul class="tree" transition:slide={glide}>
										{#each item.sections as section}
											<li><a class="sub" href="#{item.id}/{slug(section.heading)}">{section.heading}</a></li>
										{/each}
									</ul>
								{/if}
							</li>
						{/each}
						{#each Object.entries(LIVE).filter(([, item]) => item.group === name) as [key, item] (key)}
							<li><a href="#{key}" aria-current={id === key ? 'page' : undefined}>{item.title}</a></li>
						{/each}
					</ul>
				{/if}
			{/each}
		</nav>

		{#key id}
		<div class="page" in:fade={{ duration: calm ? 0 : 260, easing: cubicOut }}>
		{#if id === 'leads'}
			<article class="p-card">
				<h2>{LIVE.leads.title}</h2>
				<p class="p-muted lede">Taken from the People and Projects pages, so it is always current. Click a name for their profile.</p>
				<h3>Exec board</h3>
				<p>{#each execs as person, i (person.id)}{i ? ', ' : ''}<Who id={person.id} />{/each}</p>
				{#if titled.length}
					<h3>Directors and leads</h3>
					<table class="p-table text">
						<tbody>{#each titled as row}<tr><td>{row.title}</td><td><Who id={row.id} /></td></tr>{/each}</tbody>
					</table>
				{/if}
				<h3>Projects</h3>
				<table class="p-table text">
					<thead><tr><th>Project</th><th>Leads</th></tr></thead>
					<tbody>
						{#each running as project (project.id)}
							<tr>
								<td><a class="p-link" href="/portal/projects/{project.id}/">{project.name}</a></td>
								<td>{#each project.leadIds as lead, i (lead)}{i ? ', ' : ''}<Who id={lead} />{/each}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</article>
		{:else if id === 'roles'}
			<section class="p-card">
				<header><h2>Roles at a glance</h2><span class="p-small p-muted">You are <RoleTag role={$me?.role ?? 'fellow'} /></span></header>
				<div class="p-table-wrap">
					<table class="p-table text">
						<thead><tr><th>Role</th><th>Who</th></tr></thead>
						<tbody>
							{#each ROLE_KEYS as key}
								<tr>
									<td><RoleTag role={key} /></td>
									<td>{ROLES[key].summary}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{:else}
			<article class="p-card">
				<div class="top">
					<h2>{doc.title}</h2>
					{#if doc.doc}<a class="p-btn small" href={docUrl(doc.doc, doc.tab)} target="_blank" rel="noopener" title="Open this chapter in Google Docs to edit it">Open in Google Docs</a>{/if}
				</div>
				<p class="p-muted lede">{doc.summary}</p>
				{#each doc.sections as section}
					<h3 id="{doc.id}/{slug(section.heading)}">{section.heading}</h3>
					{#each section.text ?? [] as text}<p>{text}</p>{/each}
					{#if section.items}<ul>{#each section.items as item}<li>{item}</li>{/each}</ul>{/if}
				{/each}
			</article>
		{/if}
		</div>
		{/key}
	</div>
</div>

<style>
	.layout { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 28px; align-items: start; max-width: 1240px; }
	nav { position: sticky; top: 24px; max-height: calc(100vh - 48px); overflow-y: auto; font-size: 15px; }
	nav ul { list-style: none; margin: 0; padding: 0; }
	/* Each level hangs off a thin rule that lines up under the arrow above it. */
	nav .tree { margin: 2px 0 2px 13.5px; padding-left: 10px; border-left: 1px solid var(--maia-border); }
	nav > .tree { margin-bottom: 12px; }
	.group { display: flex; align-items: center; gap: 8px; width: 100%; padding: 5px 8px; border-radius: 6px; font-weight: 600; text-align: left; color: var(--maia-ink); }
	.group:hover { background: var(--p-hover); }
	/* Drawn in the middle of its own square, so it turns about its centre. */
	.group svg { width: 12px; height: 12px; flex: none; fill: none; stroke: var(--maia-muted); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; transition: transform 120ms ease; }
	.group[aria-expanded='true'] svg { transform: rotate(90deg); }
	nav a { display: block; padding: 4px 8px; border-radius: 6px; color: var(--maia-muted); }
	nav a:hover { color: var(--maia-ink); background: var(--p-hover); }
	nav a[aria-current='page'] { color: var(--maia-ink); font-weight: 600; }
	nav a.sub { font-size: 14px; }
	article { font-size: 16px; line-height: 1.6; padding: 28px 36px 36px; }
	.top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	article h2 { font-size: 22px; letter-spacing: -0.01em; }
	article h3 { font-size: 16px; margin: 28px 0 6px; scroll-margin-top: 72px; }
	article p { margin: 0 0 10px; max-width: 78ch; }
	.lede { margin-top: 4px; }
	article ul { margin: 0 0 10px; padding-left: 20px; list-style: disc; max-width: 78ch; }
	article li { margin-bottom: 6px; }
	td { vertical-align: top; }
	.page { min-width: 0; }
	nav a { transition: color 160ms ease, background-color 160ms ease; }
	article table { font-size: 15px; margin-bottom: 4px; }
	@media (max-width: 860px) {
		.layout { grid-template-columns: minmax(0, 1fr); gap: 16px; }
		nav { position: static; max-height: none; }
		article { padding: 16px; }
	}
</style>
