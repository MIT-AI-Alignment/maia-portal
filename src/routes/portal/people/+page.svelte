<script lang="ts">
	import { graduates, studiesLine, yearIn, yearLabel } from '$lib/portal/studies';
	import { majorCodes, majorLabel } from '$lib/portal/courses';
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
	// One class filter: a class (an undergraduate's, or the year a graduate student finishes), or a degree.
	let year = 'all';
	$: YEAR_OPTIONS = [
		{ value: 'all', label: 'Any class' },
		...[...new Set($db.people.map(p => yearIn(p.year)).filter(Boolean))].sort().reverse().map(year => ({ value: `class:${year}`, label: `Class of ${year}` })),
		...[...DEGREES.map(([name]) => name), 'Other'].map(name => ({ value: `degree:${name}`, label: name === 'Undergraduate' ? 'Any undergraduate' : name }))
	];
	const yearMatches = (p: { year: string }, chosen: string) =>
		chosen === 'all' || (chosen.startsWith('class:') ? yearIn(p.year) === chosen.slice(6) : degreeOf(p.year) === chosen.slice(7));
	// Majors by course number, in course order: 2, 6-3, 6-4, 18, 18-C.
	let major = 'all';
	const courseOrder = (a: string, b: string) => parseInt(a) - parseInt(b) || a.localeCompare(b, 'en', { numeric: true });
	$: MAJOR_OPTIONS = [{ value: 'all', label: 'Any major' }, ...[...new Set($db.people.flatMap(p => majorCodes(p.course)))].sort(courseOrder).map(code => ({ value: code, label: code }))];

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
		.filter(p => yearMatches(p, year))
		.filter(p => major === 'all' || majorCodes(p.course).includes(major))
		.filter(p => !query.trim() || `${p.name} ${p.email} ${p.course} ${p.bio ?? ''} ${involved.get(p.id)!.map(item => item.what + ' ' + item.when).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
		// By role, and within a role the active people first.
		.sort((a, b) => ROLES[b.role].rank - ROLES[a.role].rank || ORDER.indexOf(standing(a)) - ORDER.indexOf(standing(b)) || a.name.localeCompare(b.name));

	// Roles and titles are plain text until an exec chooses to edit them.
	let editing = false;
	// Hundreds of rows are slow to draw at once, so the table starts with the first screens
	// and adds more as the end comes into view. Searching looks through everyone regardless.
	const STEP = 60;
	let shown = STEP;
	$: query, filter, status, year, major, view, (shown = STEP);
	function more(node: HTMLElement) {
		const seen = new IntersectionObserver(entries => entries.some(entry => entry.isIntersecting) && (shown += STEP), { rootMargin: '600px' });
		seen.observe(node);
		return { destroy: () => seen.disconnect() };
	}
	let problem = '';
	// A refused change leaves the stored role as it was, and the dropdown shows the stored role.
	const change = (id: string, role: unknown) => (problem = setRole(id, role as Role) ?? '');
	const ROLE_OPTIONS = ROLE_KEYS.map(key => ({ value: key as string, label: ROLES[key].label }));
	const ROLE_FILTER = [{ value: 'all', label: 'All roles' }, ...ROLE_OPTIONS];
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
					<!-- In the list the filters sit under the column each one narrows; cards have no columns, so they stay up here. -->
					{#if view === 'cards'}
						<Select bind:value={filter} label="Filter by role" options={ROLE_FILTER} />
						<Select bind:value={status} label="Filter by whether they are active" options={STATUS} />
						<Select bind:value={year} label="Filter by class" options={YEAR_OPTIONS} />
						<Select bind:value={major} label="Filter by major" options={MAJOR_OPTIONS} />
					{/if}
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
									<span class="p-small p-muted cut" title={[studiesLine(p), p.course].filter(Boolean).join(', ')}>{[yearLabel(p.year), majorLabel(p.course)].filter(Boolean).join(', ')}</span>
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
					<colgroup><col class="c-name" /><col class="c-year" /><col class="c-grad" /><col class="c-major" /><col /></colgroup>
					<thead>
						<tr><th>Name</th><th>Class</th><th>Graduates</th><th>Major</th><th>Bio</th></tr>
						<tr class="filters">
							<th><span class="set"><Select small bind:value={filter} label="Filter by role" options={ROLE_FILTER} /><Select small bind:value={status} label="Filter by whether they are active" options={STATUS} /></span></th>
							<th><Select small bind:value={year} label="Filter by class" options={YEAR_OPTIONS} /></th>
							<th></th>
							<th><Select small bind:value={major} label="Filter by major" options={MAJOR_OPTIONS} /></th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{#each rows.slice(0, shown) as p (p.id)}
							<tr class:off={standing(p) !== 'active'}>
								<td>
									<span class="who">
										<Avatar name={p.name} small /><span class="name"><Who id={p.id} />{p.id === person.id ? ' (you)' : ''}</span>
										{#if editing && canEdit && p.id !== person.id}
											<span class="set"><Select small value={p.role} options={ROLE_OPTIONS} label="Role for {p.name}" on:change={event => change(p.id, event.detail)} />
											<Select small value={standing(p)} options={standings(p.role)} label="Whether {p.name} is active, an affiliate or an alum" on:change={event => stand(p.id, event.detail)} /></span>
										{:else}
											<RoleTag role={p.role} standing={standing(p)} />
										{/if}
									</span>
									<!-- Titles (Operations, leads and so on) are hidden here for now; they are still kept on each person. -->
								</td>
								<td class="cut" title={studiesLine(p)}>{yearLabel(p.year)}</td>
								<td>{graduates(p)}</td>
								<td class="cut" title={p.course}>{majorLabel(p.course)}</td>
								<td class="cut p-muted" title={p.bio}>{p.bio ?? ''}</td>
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
	.tools { flex: 1; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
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
	/* One line per person. Columns hold their width; long text is cut with an ellipsis and the card has the rest. */
	.list { table-layout: fixed; }
	.c-name { width: 36%; }
	.c-year { width: 170px; }
	.c-grad { width: 100px; }
	.c-major { width: 140px; }
	.editing .c-name { width: 44%; }
	/* Pull each filter left by its own border and padding (11px) so its text starts on the same line as the column's text. */
	.filters th { padding-top: 0; padding-left: 1px; font-weight: 400; }
	.filters :global(button) { max-width: 100%; }
	.who :global(.p-tag), .who .set { flex: none; }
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
	/* On a phone the table keeps the name and the role; year, major and bio are on the person's card. */
	@media (max-width: 640px) {
		.list col:not(.c-name), .list :is(th, td):not(:first-child) { display: none; }
		.c-name, .editing .c-name { width: auto; }
		.editing .set { flex-direction: column; align-items: stretch; }
		.tools input { width: 100%; }
		.found { margin-left: 0; }
		.cards { grid-template-columns: minmax(0, 1fr); padding: 12px; }
	}
</style>
