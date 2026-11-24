<script lang="ts">
	import { page } from '$app/stores';
	import { me } from '$lib/portal/store';
	import { ROLES, type Role } from '$lib/portal/model';
	import { HANDBOOK, HANDBOOK_DRAFT } from '$lib/portal/handbook';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	$: id = $page.url.hash.slice(1);
	$: doc = HANDBOOK.find(item => item.id === id) ?? HANDBOOK[0];
</script>

<svelte:head><title>{doc.title} · MAIA handbook</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Handbook</h1>
			<p class="p-muted">What each role means and what MAIA expects of the people in it.</p>
		</div>
	</div>

	<div class="layout">
		<nav aria-label="Handbook">
			{#each HANDBOOK as item (item.id)}
				<a href="#{item.id}" aria-current={item.id === doc.id ? 'page' : undefined}>{item.title}</a>
			{/each}
			<a href="#roles-table" class="jump">Roles at a glance</a>
		</nav>

		<div class="p-stack">
			<article class="p-card p-pad">
				{#if HANDBOOK_DRAFT}<p class="draft p-small">Draft text. The exec board has not approved it yet.</p>{/if}
				<h2>{doc.title}</h2>
				<p class="p-muted lede">{doc.summary}</p>
				{#each doc.sections as section}
					<h3>{section.heading}</h3>
					{#each section.text ?? [] as paragraph}<p>{paragraph}</p>{/each}
					{#if section.items}<ul>{#each section.items as item}<li>{item}</li>{/each}</ul>{/if}
				{/each}
			</article>

			<section class="p-card" id="roles-table">
				<header><h2>Roles at a glance</h2><span class="p-small p-muted">You are <RoleTag role={$me?.role ?? 'fellow'} /></span></header>
				<div class="p-table-wrap">
					<table class="p-table">
						<thead><tr><th>Role</th><th>Who</th><th>What it adds</th></tr></thead>
						<tbody>
							{#each ROLE_KEYS as key}
								<tr>
									<td><RoleTag role={key} /></td>
									<td>{ROLES[key].summary}</td>
									<td><ul class="plain">{#each ROLES[key].grants as grant}<li>{grant}</li>{/each}</ul></td>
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
	.layout { display: grid; grid-template-columns: 200px minmax(0, 720px); gap: 32px; align-items: start; }
	nav { position: sticky; top: 24px; display: flex; flex-direction: column; gap: 2px; }
	nav a { padding: 6px 10px; border-left: 2px solid var(--maia-border); color: var(--maia-muted); font-weight: 550; }
	nav a:hover { color: var(--maia-ink); }
	nav a[aria-current='page'] { border-left-color: var(--maia-accent); color: var(--maia-ink); }
	nav .jump { margin-top: 10px; }
	article { font-size: 16px; line-height: 1.6; padding: 24px 28px; }
	article h2 { font-size: 20px; letter-spacing: -0.01em; }
	article h3 { font-size: 15px; margin: 24px 0 6px; }
	article p { margin: 0 0 10px; }
	.lede { margin-top: 4px; }
	article ul { margin: 0; padding-left: 20px; list-style: disc; }
	article li { margin-bottom: 4px; }
	.draft { margin: 0 0 16px; padding: 6px 10px; border: 1px solid var(--maia-border); border-radius: 6px; color: var(--p-warn); }
	.plain { margin: 0; padding: 0; list-style: none; font-size: 14px; }
	td { vertical-align: top; }
	section { scroll-margin-top: 72px; }
	@media (max-width: 860px) {
		.layout { grid-template-columns: minmax(0, 1fr); gap: 16px; }
		nav { position: static; flex-direction: row; flex-wrap: wrap; gap: 4px 0; }
		nav a { border-left: 0; border-bottom: 2px solid var(--maia-border); padding: 6px 10px; }
		nav a[aria-current='page'] { border-bottom-color: var(--maia-accent); }
		nav .jump { margin-top: 0; }
		article { padding: 16px; }
	}
</style>
