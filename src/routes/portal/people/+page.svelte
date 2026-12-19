<script lang="ts">
	import { classOf, studiesLine } from '$lib/portal/studies';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { db, me, setRole, setStanding } from '$lib/portal/store';
	import PeopleTabs from '$lib/portal/components/PeopleTabs.svelte';
	import { ROLES, can, isAffiliate, standing, type Role, type Standing } from '$lib/portal/model';
	const ORDER: Standing[] = ['active', 'inactive', 'alum'];
	const stand = (id: string, to: unknown) => setStanding(id, to as Standing);
	import { involvement } from '$lib/portal/history';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	let query = '';
	let filter: Role | 'all' = 'all';
	// People who have moved on are left out until asked for.
	let status: 'all' | Standing = 'active';
	// Inactive fellows, members and organizers are affiliates; only exec on leave are called inactive.
	const STATUS = [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Affiliates' }, { value: 'alum', label: 'Alums' }, { value: 'all', label: 'Everyone' }];
	const standings = (role: Role) => [{ value: 'active', label: 'Active' }, { value: 'inactive', label: isAffiliate(role, 'inactive') ? 'Affiliate' : 'Inactive' }, { value: 'alum', label: 'Alum' }];

	// Degree and class are read off the year as the roster gives it ("Bachelor's 2028", "PhD").
	const DEGREES: [string, RegExp][] = [['Undergraduate', /^bachelor/i], ['MEng', /^meng/i], ['Master’s', /^master/i], ['PhD', /^phd/i], ['Postdoc', /^postdoc/i]];
	const degreeOf = (year: string) => DEGREES.find(([, test]) => test.test(year.trim()))?.[0] ?? 'Other';
	let degree = 'all';
	let grad = 'all';
	$: DEGREE_OPTIONS = [{ value: 'all', label: 'Any degree' }, ...[...DEGREES.map(([name]) => name), 'Other'].map(name => ({ value: name, label: name }))];
	$: CLASS_OPTIONS = [{ value: 'all', label: 'Any class' }, ...[...new Set($db.people.map(p => classOf(p.year)).filter(Boolean))].sort().reverse().map(year => ({ value: year, label: `Class of ${year}` }))];

	// List or cards, kept in the address so a link opens the same view.
	$: view = $page.url.searchParams.get('view') === 'cards' ? 'cards' : 'list';
	function showView(to: 'list' | 'cards') {
		const url = new URL($page.url);
		if (to === 'cards') url.searchParams.set('view', 'cards'); else url.searchParams.delete('view');
		goto(url, { replaceState: true, noScroll: true, keepFocus: true });
	}

	$: person = $me!;
	$: allowed = can(person.role, 'directory');
	$: canEdit = can(person.role, 'roles');
	// Worked out once for everyone, then used by both the search and the table.
	$: involved = new Map($db.people.map(p => [p.id, involvement($db, p)]));
	$: rows = $db.people
		.filter(p => filter === 'all' || p.role === filter)
		.filter(p => status === 'all' || standing(p) === status)
		.filter(p => degree === 'all' || degreeOf(p.year) === degree)
		.filter(p => grad === 'all' || classOf(p.year) === grad)
		.filter(p => !query.trim() || `${p.name} ${p.email} ${p.course} ${p.bio ?? ''} ${involved.get(p.id)!.map(item => item.what + ' ' + item.when).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
		// By role, and within a role the active people first.
		.sort((a, b) => ROLES[b.role].rank - ROLES[a.role].rank || ORDER.indexOf(standing(a)) - ORDER.indexOf(standing(b)) || a.name.localeCompare(b.name));

	// Roles and titles are plain text until an exec chooses to edit them.
	let editing = false;
	// Hundreds of rows are slow to draw at once, so the table starts with the first screens
	// and adds more as the end comes into view. Searching looks through everyone regardless.
	const STEP = 60;
	let shown = STEP;
	$: query, filter, status, degree, grad, view, (shown = STEP);
	function more(node: HTMLElement) {
		const seen = new IntersectionObserver(entries => entries.some(entry => entry.isIntersecting) && (shown += STEP), { rootMargin: '600px' });
		seen.observe(node);
		return { destroy: () => seen.disconnect() };
	}
	let problem = '';
	// A refused change leaves the stored role as it was, and the dropdown shows the stored role.
	const change = (id: string, role: unknown) => (problem = setRole(id, role as Role) ?? '');
	const ROLE_OPTIONS = ROLE_KEYS.map(key => ({ value: key as string, label: ROLES[key].label }));
	// The counts leave out example people.
	$: counted = $db.people;
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
</script>

<svelte:head><title>Community | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Community<PageHelp /></h1>
			<p class="p-muted">{ROLE_KEYS.map(key => plural(counted.filter(p => p.role === key && !isAffiliate(p.role, standing(p)) && !p.alum).length, ROLES[key].label.toLowerCase())).join(', ')}, {plural(counted.filter(p => isAffiliate(p.role, standing(p))).length, 'affiliate')}, {plural(counted.filter(p => p.alum).length, 'alum')}</p>
		</div>
		{#if canEdit}
			{#if editing}
				<button type="button" class="p-btn" title="Lock roles again" on:click={() => (editing = false)}>Done editing</button>
			{:else}
				<button type="button" class="p-btn unlock" title="Unlock everyone’s role for editing. Changes save as you make them." on:click={() => (editing = true)}>Edit roles</button>
			{/if}
		{/if}
	</div>

	<PeopleTabs />

	{#if !allowed}
		<p class="p-card p-empty">Only members and organizers can see this page.</p>
	{:else}
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
		<section class="p-card">
			<header>
				<div class="tools">
					<input class="p-input" type="search" bind:value={query} placeholder="Search people" aria-label="Search people" />
					<Select bind:value={filter} label="Filter by role" options={[{ value: 'all', label: 'All roles' }, ...ROLE_OPTIONS]} />
					<Select bind:value={status} label="Filter by whether they are active" options={STATUS} />
					<Select bind:value={degree} label="Filter by degree" options={DEGREE_OPTIONS} />
					<Select bind:value={grad} label="Filter by class year" options={CLASS_OPTIONS} />
					<span class="p-muted p-small found">{rows.length} {rows.length === 1 ? 'person' : 'people'}</span>
					<div class="choice" role="radiogroup" aria-label="Show people as">
						<button type="button" role="radio" aria-checked={view === 'list'} title="Show people as a list" on:click={() => showView('list')}><i class="fa-solid fa-list" aria-hidden="true"></i>List</button>
						<button type="button" role="radio" aria-checked={view === 'cards'} title="Show people as cards" on:click={() => showView('cards')}><i class="fa-solid fa-grip" aria-hidden="true"></i>Cards</button>
					</div>
				</div>
			</header>
			{#if view === 'cards'}
				<ul class="cards">
					{#each rows.slice(0, shown) as p (p.id)}
						<li class="card" class:off={standing(p) !== 'active'}>
							<div class="top">
								<Avatar name={p.name} />
								<div class="ident">
									<span class="name"><Who id={p.id} />{p.id === person.id ? ' (you)' : ''}</span>
									<span class="p-small p-muted cut" title={[studiesLine(p), p.course].filter(Boolean).join(', ')}>{[p.year, p.course].filter(Boolean).join(', ')}</span>
								</div>
							</div>
							{#if p.titles?.length}<p class="titles p-small">{p.titles.join(', ')}</p>{/if}
							{#if p.bio}<p class="bio p-small">{p.bio}</p>{/if}
							<div class="foot">
								{#if editing && canEdit && p.id !== person.id}
									<span class="set"><Select small value={p.role} options={ROLE_OPTIONS} label="Role for {p.name}" on:change={event => change(p.id, event.detail)} />
									<Select small value={standing(p)} options={standings(p.role)} label="Whether {p.name} is active, an affiliate or an alum" on:change={event => stand(p.id, event.detail)} /></span>
								{:else}
									<RoleTag role={p.role} standing={standing(p)} />
								{/if}
							</div>
						</li>
					{:else}
						<li class="p-muted none">Nobody matches these filters.</li>
					{/each}
				</ul>
				{#if rows.length > shown}{#key shown}<div use:more aria-hidden="true"></div>{/key}{/if}
			{:else}
			<div class="p-table-wrap">
				<table class="p-table text list" class:editing>
					<colgroup><col class="c-name" /><col class="c-year" /><col /><col class="c-role" /></colgroup>
					<thead><tr><th>Name</th><th>Year</th><th>Course</th><th class="mid">Role</th></tr></thead>
					<tbody>
						{#each rows.slice(0, shown) as p (p.id)}
							<tr class:off={standing(p) !== 'active'}>
								<td>
									<span class="who"><Avatar name={p.name} small /><span class="name"><Who id={p.id} />{p.id === person.id ? ' (you)' : ''}</span></span>
									<!-- Titles (Operations, leads and so on) are hidden here for now; they are still kept on each person. -->
								</td>
								<td class="cut" title={studiesLine(p)}>{p.year}</td>
								<td class="cut" title={p.course}>{p.course}</td>
								<td class="mid">
									{#if editing && canEdit && p.id !== person.id}
										<span class="set"><Select small value={p.role} options={ROLE_OPTIONS} label="Role for {p.name}" on:change={event => change(p.id, event.detail)} />
										<Select small value={standing(p)} options={standings(p.role)} label="Whether {p.name} is active, an affiliate or an alum" on:change={event => stand(p.id, event.detail)} /></span>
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
			{/if}
		</section>
	{/if}
</div>

<style>
	.tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
	.found { margin-left: auto; white-space: nowrap; }
	.choice { display: inline-flex; flex: none; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; }
	.choice button { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; font: inherit; font-size: 13px; font-weight: 600; color: var(--maia-muted); background: none; border: 0; cursor: pointer; }
	.choice button + button { border-left: 1px solid var(--maia-border); }
	.choice button[aria-checked='true'] { color: var(--maia-ink); background: var(--p-mark); }
	.cards { list-style: none; margin: 0; padding: 16px; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
	.card { display: flex; flex-direction: column; gap: 10px; padding: 14px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); min-width: 0; }
	.card .top { display: flex; align-items: center; gap: 10px; min-width: 0; }
	.card .ident { display: flex; flex-direction: column; min-width: 0; }
	.card .bio { margin: 0; color: var(--maia-muted); display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
	.card .titles { margin: 0; }
	.card .foot { margin-top: auto; }
	.card.off { opacity: 0.6; }
	.card.off :global(.p-avatar) { filter: grayscale(1); }
	.none { grid-column: 1 / -1; }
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
		.found { margin-left: 0; }
		.cards { grid-template-columns: minmax(0, 1fr); padding: 12px; }
	}
</style>
