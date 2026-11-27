<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, me, setRole, setStanding, setTitles } from '$lib/portal/store';
	import PeopleTabs from '$lib/portal/components/PeopleTabs.svelte';
	import { ROLES, can, standing, type Role, type Standing } from '$lib/portal/model';
	const ORDER: Standing[] = ['active', 'inactive', 'alum'];
	const stand = (id: string, to: unknown) => setStanding(id, to as Standing);
	import { involvement } from '$lib/portal/history';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	let query = '';
	let filter: Role | 'all' = 'all';
	// People who have moved on are left out until asked for.
	let status: 'all' | Standing = 'active';
	const STATUS = [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'alum', label: 'Alums' }, { value: 'all', label: 'Everyone' }];
	const ACTIVE = [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'alum', label: 'Alum' }];

	$: person = $me!;
	$: allowed = can(person.role, 'directory');
	$: canEdit = can(person.role, 'roles');
	// Worked out once for everyone, then used by both the search and the table.
	$: involved = new Map($db.people.map(p => [p.id, involvement($db, p)]));
	$: rows = $db.people
		.filter(p => filter === 'all' || p.role === filter)
		.filter(p => status === 'all' || standing(p) === status)
		.filter(p => !query.trim() || `${p.name} ${p.email} ${p.course} ${p.bio ?? ''} ${involved.get(p.id)!.map(item => item.what + ' ' + item.when).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
		// By role, and within a role the active people first.
		.sort((a, b) => ROLES[b.role].rank - ROLES[a.role].rank || ORDER.indexOf(standing(a)) - ORDER.indexOf(standing(b)) || a.name.localeCompare(b.name));

	// Roles and titles are plain text until an exec chooses to edit them.
	let editing = false;
	// Hundreds of rows are slow to draw at once, so the table starts with the first screens
	// and adds more as the end comes into view. Searching looks through everyone regardless.
	const STEP = 60;
	let shown = STEP;
	$: query, filter, status, (shown = STEP);
	function more(node: HTMLElement) {
		const seen = new IntersectionObserver(entries => entries.some(entry => entry.isIntersecting) && (shown += STEP), { rootMargin: '600px' });
		seen.observe(node);
		return { destroy: () => seen.disconnect() };
	}
	let problem = '';
	// A refused change leaves the stored role as it was, and the dropdown shows the stored role.
	const change = (id: string, role: unknown) => (problem = setRole(id, role as Role) ?? '');
	const ROLE_OPTIONS = ROLE_KEYS.map(key => ({ value: key as string, label: ROLES[key].label }));
</script>

<svelte:head><title>Community | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Community<PageHelp /></h1>
			<p class="p-muted">{ROLE_KEYS.map(key => `${$db.people.filter(p => p.role === key).length} ${key}s`).join(', ')}, {$db.people.filter(p => standing(p) === 'inactive').length} inactive, {$db.people.filter(p => p.alum).length} alums</p>
		</div>
		{#if canEdit}
			{#if editing}
				<button type="button" class="p-btn" title="Lock roles and titles again" on:click={() => (editing = false)}>Done editing</button>
			{:else}
				<button type="button" class="p-btn unlock" title="Unlock everyone’s role and titles for editing. Changes save as you make them." on:click={() => (editing = true)}>Edit roles</button>
			{/if}
		{/if}
	</div>

	<PeopleTabs />

	{#if !allowed}
		<p class="p-card p-empty">Only members, organizers and exec can see this page.</p>
	{:else}
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
		<section class="p-card">
			<header>
				<div class="tools">
					<input class="p-input" type="search" bind:value={query} placeholder="Search people" aria-label="Search people" />
					<Select bind:value={filter} label="Filter by role" options={[{ value: 'all', label: 'All roles' }, ...ROLE_OPTIONS]} />
					<Select bind:value={status} label="Filter by whether they are active" options={STATUS} />
				</div>
			</header>
			<div class="p-table-wrap">
				<table class="p-table text list" class:editing>
					<colgroup><col class="c-name" /><col class="c-year" /><col /><col class="c-role" /></colgroup>
					<thead><tr><th>Name</th><th>Year</th><th>Course</th><th class="mid">Role</th></tr></thead>
					<tbody>
						{#each rows.slice(0, shown) as p (p.id)}
							<tr class:off={standing(p) !== 'active'}>
								<td>
									<span class="who"><Avatar name={p.name} small /><span class="name"><Who id={p.id} />{p.id === person.id ? ' (you)' : ''}{#if p.titles?.length && !editing}<span class="p-small p-muted titles" title={p.titles.join(', ')}>{p.titles.join(', ')}</span>{/if}</span></span>
									{#if editing && canEdit && can(p.role, 'card')}<label class="p-small give"><span class="p-muted">Titles</span><input class="p-input" value={(p.titles ?? []).join(', ')} title="Separate titles with commas, for example Director of AISF" on:change={event => setTitles(p.id, event.currentTarget.value.split(','))} /></label>{/if}
								</td>
								<td class="cut" title={p.year}>{p.year}</td>
								<td class="cut" title={p.course}>{p.course}</td>
								<td class="mid">
									{#if editing && canEdit && p.id !== person.id}
										<span class="set"><Select small value={p.role} options={ROLE_OPTIONS} label="Role for {p.name}" on:change={event => change(p.id, event.detail)} />
										<Select small value={standing(p)} options={ACTIVE} label="Whether {p.name} is active, inactive or an alum" on:change={event => stand(p.id, event.detail)} /></span>
									{:else}
										<RoleTag role={p.role} standing={standing(p)} />
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if rows.length > shown}{#key shown}<div use:more aria-hidden="true"></div>{/key}{/if}
			</div>
		</section>
	{/if}
</div>

<style>
	.tools { display: flex; gap: 8px; flex-wrap: wrap; }
	.set { display: inline-flex; align-items: center; gap: 6px; }
	.tools input { width: 240px; }
	.tools select { width: auto; }
	/* One line per person. Columns hold their width; long text is cut with an ellipsis and the card has the rest. */
	.list { table-layout: fixed; }
	.c-name { width: 38%; }
	.c-year { width: 170px; }
	.c-role { width: 150px; }
	table.list :is(th, td).mid { text-align: center; }
	.editing .c-role { width: 250px; }
	.list :is(th, td) { text-align: left; }
	.list td { padding-top: 6px; padding-bottom: 6px; }
	.cut { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.who { display: flex; align-items: center; gap: 8px; min-width: 0; }
	.name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.titles { margin-left: 8px; }
	.give { display: flex; align-items: center; gap: 8px; margin: 4px 0 0 32px; }
	.give input { height: 28px; flex: 1; min-width: 0; }
	/* Inactive people are greyed back; the role tag carries the colour. */
	tr.off td { color: var(--maia-muted); }
	tr.off :global(.p-avatar) { opacity: 0.5; filter: grayscale(1); }
	tr.off :global(.p-who) { color: var(--maia-muted); text-decoration-color: transparent; }
	.unlock { color: var(--p-bad); border-color: color-mix(in srgb, var(--p-bad) 45%, transparent); }
	.p-error { margin: 0 0 12px; }
	/* On a phone the table keeps the name and the role; year and course are on the person's card. */
	@media (max-width: 640px) {
		.c-year, .list col:nth-child(3), .list :is(th, td):nth-child(2), .list :is(th, td):nth-child(3) { display: none; }
		.c-name { width: auto; }
		.c-role, .editing .c-role { width: 132px; }
		.editing .set { flex-direction: column; align-items: stretch; }
		.tools input { width: 100%; }
	}
</style>
