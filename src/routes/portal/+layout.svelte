<script lang="ts">
	import '$lib/portal/portal.css';
	import { page } from '$app/stores';
	import { afterNavigate, goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { crossfade, fly, slide } from 'svelte/transition';
	import { connect, db, live, me, refresh, resetDemo, signOut, syncError } from '$lib/portal/store';
	import { onProject, pagesFor } from '$lib/portal/projects';
	import { seesMeetings } from '$lib/portal/meetings';
	import { notices, prompts } from '$lib/portal/notices';
	import { aisfHome, aisfViews, inAisf } from '$lib/portal/aisf';
	import { TERM } from '$lib/portal/model';
	import { ROLES, can, directsAisf } from '$lib/portal/model';
	import { theme } from '$lib/stores/theme';
	import { tips } from '$lib/portal/tips';
	import { seesChecks } from '$lib/portal/checks';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import ProfileCard from '$lib/portal/components/ProfileCard.svelte';
	import Tour from '$lib/portal/components/Tour.svelte';
	import ConfirmModal from '$lib/portal/components/ConfirmModal.svelte';
	import EventModal from '$lib/portal/components/EventModal.svelte';
	import HoverCard from '$lib/portal/components/HoverCard.svelte';
	import ThemeSwitch from '$lib/portal/components/ThemeSwitch.svelte';
	import DesignPanel from '$lib/portal/components/DesignPanel.svelte';

	export let data;
	// With a portal database the server sends this person's data; without one the demo data stays.
	if (data.portal) connect(data.portal);
	// Motion. Everything here is switched off for people who ask for reduced motion.
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const enter = { y: calm ? 0 : 10, duration: calm ? 0 : 240, easing: cubicOut };
	// The highlight behind the current sidebar entry slides from the old entry to the new one.
	const [send, receive] = crossfade({ duration: calm ? 0 : 260, easing: cubicOut });

	onMount(() => {
		// Pick up other people's changes when the tab is looked at again.
		const check = () => document.visibilityState === 'visible' && refresh();
		document.addEventListener('visibilitychange', check);
		// A card's border lights up nearest the pointer (see .p-card::after in portal.css).
		const light = (event: PointerEvent) => {
			const card = (event.target as Element | null)?.closest?.<HTMLElement>('.portal .p-card');
			if (!card) return;
			const box = card.getBoundingClientRect();
			card.style.setProperty('--mx', `${event.clientX - box.left}px`);
			card.style.setProperty('--my', `${event.clientY - box.top}px`);
		};
		if (!calm) document.addEventListener('pointermove', light, { passive: true });
		return () => {
			document.removeEventListener('pointermove', light);
			document.removeEventListener('visibilitychange', check);
		};
	});

	$: onLogin = $page.route.id === '/portal/login';
	$: if (!$me && !onLogin) goto('/portal/login/', { replaceState: true });

	// The sidebar has two parts: what everyone uses, then one entry per project the
	// person is involved in, each opening to its pages. `phone` marks the entries that
	// sit in the phone tab bar.
	type Item = { href: string; label: string; short?: string; icon: string; phone?: boolean };
	$: jobs = can($me?.role, 'jobs');
	$: person = $me;
	// "Your projects": the ones this person is on. A project with a built-in workspace
	// (AISF, member applications) lists that workspace's pages beneath it. Someone who
	// uses a workspace without being on its project, a fellow for instance, gets it directly.
	// A view is one of the entry's own (?param=id on its base) or, with `href`, a page elsewhere.
	type Entry = Item & { id: string; views: { id: string; label: string; href?: string }[]; home: string; base: string; param: string };
	$: aisf = person && inAisf($db, person) ? { views: aisfViews($db, person), home: aisfHome($db, person) } : null;
	// Member applications are the exec board's. Facilitators give context on their own fellows under AISF.
	$: reviews = !!person && can(person.role, 'approvals');
	$: mine = person ? $db.projects.filter(p => p.status === 'active' && onProject(p, person.id)).sort((a, b) => a.name.localeCompare(b.name)) : [];
	$: aisfProject = $db.projects.find(p => p.tool === 'aisf' && p.status === 'active');
	$: membership = $db.projects.find(p => p.tool === 'membership' && p.status === 'active');
	$: projects = [
		...mine.map((project): Entry => ({
			id: project.id, href: `/portal/projects/${project.id}/`, label: project.name, icon: project.icon, phone: false,
			// Beneath a project: its built-in workspace's pages (AISF), or its own pages, Overview first.
			...(project.tool === 'aisf' && aisf
				// The AISF project: its own pages (Overview) first, then the workspace's views.
				? { views: [...pagesFor(project, person!).map(item => ({ id: item.id, label: item.title, href: `/portal/projects/${project.id}/?page=${item.id}` })), ...aisf.views], home: aisf.home, base: '/portal/aisf/', param: 'view' }
				// The applications project lists its applications beneath it, after its own pages.
				: { views: [...pagesFor(project, person!).map(item => ({ id: item.id, label: item.title })), ...(project.tool === 'membership' ? [{ id: 'applications', label: 'Applications', href: '/portal/membership/' }] : []), ...(project.tool === 'applications' && directsAisf(person!) ? [{ id: 'applications', label: 'Application review', href: '/portal/applications/' }] : [])], home: '', base: `/portal/projects/${project.id}/`, param: 'page' })
		})),
		...(aisf && !mine.some(p => p.tool === 'aisf') ? [{
			// Named after the project the workspace belongs to, so it reads the same everywhere.
			id: 'aisf', href: aisfProject && jobs ? `/portal/projects/${aisfProject.id}/` : '/portal/aisf/', label: aisfProject?.name ?? `AISF ${TERM.label}`, short: 'AISF', icon: aisfProject?.icon ?? 'fa-solid fa-graduation-cap', phone: !jobs,
			// A fellow has the one page, so the entry opens it with nothing beneath.
			views: aisf.views.length > 1 ? aisf.views : [], home: aisf.home, base: '/portal/aisf/', param: 'view'
		} as Entry] : []),
		// Reviewers who are not on the applications project still get it: the project's page
		// (its people and activity are open to everyone with Projects), with the applications beneath.
		...(reviews && !mine.some(p => p.tool === 'membership') ? [{
			id: 'membership', href: membership ? `/portal/projects/${membership.id}/` : '/portal/membership/', label: membership?.name ?? 'Member apps', short: 'Members', icon: membership?.icon ?? 'fa-solid fa-user-check', phone: false,
			views: membership ? [{ id: 'applications', label: 'Applications', href: '/portal/membership/' }] : [], home: '', base: membership ? `/portal/projects/${membership.id}/` : '', param: 'page'
		} as Entry] : [])
	];
	$: general = [
		{ href: '/portal/', label: 'Dashboard', short: 'Home', icon: 'fa-solid fa-house', phone: true },
		{ href: '/portal/events/', label: 'Events', icon: 'fa-solid fa-calendar-days', phone: true },
		{ href: '/portal/forum/', label: 'Forum', icon: 'fa-solid fa-comments', phone: true },
		{ href: '/portal/forecasts/', label: 'Forecasting', icon: 'fa-solid fa-chart-line' },
		...(jobs ? [{ href: '/portal/projects/', label: 'Projects', icon: 'fa-solid fa-shapes', phone: true }] : []),
		...(seesMeetings($me) ? [{ href: '/portal/meetings/', label: 'Member meetings', short: 'Meetings', icon: 'fa-solid fa-people-group' }] : []),
		{ href: '/portal/meet/', label: 'Meetups', icon: 'fa-solid fa-mug-hot', phone: true },
		{ href: '/portal/history/', label: 'History', icon: 'fa-solid fa-clock-rotate-left' },
		...(can($me?.role, 'directory') ? [{ href: '/portal/people/', label: 'People', icon: 'fa-solid fa-user-group' }] : []),
		{ href: '/portal/handbook/', label: 'Handbook', icon: 'fa-solid fa-book' },
		...(seesChecks($me ?? undefined) ? [{ href: '/portal/checks/', label: 'Checks', icon: 'fa-solid fa-list-check' }] : [])
	] as Item[];
	const toggleProject = (id: string) =>
		setFold({ closed: fold.closed.includes(id) ? fold.closed.filter(item => item !== id) : [...fold.closed, id] });
	// People without Projects (fellows) get their AISF entry straight under the shared pages, with no heading.
	$: groups = [{ label: jobs ? 'Your projects' : '', items: projects }].filter(group => group.items.length);
	$: nav = [...general, ...projects];

	// A count sits on an entry with something waiting.
	$: waiting = person ? notices($db, person) : [];
	$: counts = {
		// The same number as the dashboard's To do list: what is waiting plus its suggestions.
		'/portal/': waiting.length + (person ? prompts($db, person).length : 0),
		'/portal/meet/': waiting.filter(n => n.href === '/portal/meet/').length,
		'/portal/projects/': waiting.filter(n => n.href === '/portal/projects/').length,
		'/portal/membership/': waiting.filter(n => n.href === '/portal/membership/').length,
		...(membership ? { [`/portal/projects/${membership.id}/`]: waiting.filter(n => n.href === '/portal/membership/').length } : {}),
		...Object.fromEntries(mine.map(p => [`/portal/projects/${p.id}/`, waiting.filter(n => n.href === `/portal/projects/${p.id}/` || (p.tool === 'membership' && n.href === '/portal/membership/')).length]))
	} as Record<string, number>;

	// Remembered per browser: whether the sidebar is folded down to icons (`rail`), how
	// wide it has been dragged, and which projects have their pages tucked away.
	const FOLD_KEY = 'maia-portal:sidebar';
	const WIDTH = { min: 200, start: 248, max: 400 };
	let fold: { rail: boolean; closed: string[]; width: number } = { rail: false, closed: [], width: WIDTH.start };
	try {
		fold = { ...fold, ...JSON.parse(localStorage.getItem(FOLD_KEY) ?? '{}') };
	} catch {
		// Storage unavailable: the sidebar starts open.
	}
	function setFold(change: Partial<typeof fold>) {
		fold = { ...fold, ...change };
		try {
			localStorage.setItem(FOLD_KEY, JSON.stringify(fold));
		} catch {
			// Not remembered this time.
		}
	}
	// Dragging the sidebar's right edge resizes it; a double click puts it back.
	let dragging = false;
	function resize(event: PointerEvent) {
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		dragging = true;
		const move = (to: PointerEvent) => (fold = { ...fold, width: Math.round(Math.max(WIDTH.min, Math.min(WIDTH.max, to.clientX))) });
		const stop = () => {
			dragging = false;
			handle.removeEventListener('pointermove', move);
			setFold({});
		};
		handle.addEventListener('pointermove', move);
		handle.addEventListener('pointerup', stop, { once: true });
		handle.addEventListener('pointercancel', stop, { once: true });
	}
	let more = false;
	let tour: Tour;
	let guided = false;
	afterNavigate(() => (more = false));
	$: moreActive = nav.some(item => !item.phone && current(item.href, $page.url.pathname));
	// The attendance record opens from Events, so Events stays highlighted on it. The
	// Projects entry is the list only; a project's own page lights up its sidebar entry.
	// Whether a view beneath a sidebar entry is the page on show.
	const viewOn = (entry: Entry, item: Entry['views'][number], url: URL) =>
		item.href ? url.pathname + url.search === item.href : current(entry.base, url.pathname) && (url.searchParams.get(entry.param) ?? entry.home) === item.id;
	const current = (href: string, path: string) =>
		href === '/portal/' || href === '/portal/projects/' ? path === href : path.startsWith(href) || (href === '/portal/events/' && path.startsWith('/portal/attendance/'));

	async function leave() {
		await signOut();
		goto('/portal/login/');
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="portal" use:tips>
	<DesignPanel />
	{#if onLogin}
		<slot />
	{:else if $me}
		<ProfileCard />
		<EventModal />
		<HoverCard />
		<ConfirmModal />
		<Tour bind:this={tour} bind:available={guided} />
		<div class="p-shell" class:rail={fold.rail} class:dragging style:--p-side-w="{Math.max(WIDTH.min, Math.min(WIDTH.max, fold.width || WIDTH.start))}px">
			<aside class="p-side">
				{#if !fold.rail}<div class="p-resize" role="separator" aria-orientation="vertical" aria-label="Resize the sidebar" title="Drag to resize the sidebar. Double-click to reset." on:pointerdown|preventDefault={resize} on:dblclick={() => setFold({ width: WIDTH.start })}></div>{/if}
				<div class="p-top">
					<a class="p-brand" href="/" title="Back to mitaialignment.org">
						<img
							src={$theme === 'dark' ? '/images/brand/maia-horizontal-size-5-dark-transparent.svg' : '/images/brand/maia-horizontal-size-5-light-transparent.svg'}
							alt="MAIA"
						/>
					</a>
					<button title="Collapse or expand the sidebar" type="button" class="p-fold" aria-label={fold.rail ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!fold.rail} on:click={() => setFold({ rail: !fold.rail })}>
						<i class="fa-solid {fold.rail ? 'fa-angles-right' : 'fa-angles-left'}" aria-hidden="true"></i>
					</button>
				</div>
				<nav class="p-nav" class:more aria-label="Portal">
					{#each general as item}
						{@const on = current(item.href, $page.url.pathname)}
						<a href={item.href} class:extra={!item.phone} aria-current={on ? 'page' : undefined} title={item.label}>
							{#if on}<span class="p-pill" in:receive={{ key: 'nav' }} out:send={{ key: 'nav' }}></span>{/if}
							<i class={item.icon} aria-hidden="true"></i><span class="long">{item.label}</span><span class="short">{item.short ?? item.label}</span>
							{#if counts[item.href]}<span class="p-count" title="{counts[item.href]} waiting">{counts[item.href]}</span>{/if}
						</a>
					{/each}
					{#each groups as group (group.label)}
						{#if group.label}<span class="p-nav-head">{group.label}</span>{/if}
						{#each group.items as project (project.id)}
							{@const here = current(project.href, $page.url.pathname) || (!!project.base && current(project.base, $page.url.pathname))}
							{@const open = !fold.closed.includes(project.id)}
							{@const nested = open && project.views.length > 0 && !fold.rail}
							<div class="p-project">
								<a href={project.href} class:extra={!project.phone} class:parent={nested} aria-current={here ? 'page' : undefined} title={project.label}>
									{#if here && (!nested || !project.views.some(item => viewOn(project, item, $page.url)))}<span class="p-pill" in:receive={{ key: 'nav' }} out:send={{ key: 'nav' }}></span>{/if}
									<i class={project.icon} aria-hidden="true"></i><span class="long">{project.label}</span><span class="short">{project.short}</span>
									{#if counts[project.href]}<span class="p-count" title="{counts[project.href]} waiting">{counts[project.href]}</span>{/if}
								</a>
								{#if project.views.length > 0}
									<button title="Show or hide this project’s pages" type="button" class="p-twist" aria-label="{open ? 'Hide' : 'Show'} {project.label} pages" aria-expanded={open} on:click={() => toggleProject(project.id)}>
										<i class="fa-solid fa-chevron-down" class:shut={!open} aria-hidden="true"></i>
									</button>
								{/if}
								{#if project.views.length > 0 && open}
									<ul class="p-tree" transition:slide={{ duration: calm ? 0 : 200, easing: cubicOut }}>
											{#each project.views as item (item.id)}
												{@const on = viewOn(project, item, $page.url)}
												<li>
													<a href={item.href ?? (item.id ? `${project.base}?${project.param}=${item.id}` : project.base)} aria-current={on ? 'page' : undefined}>
														{#if on && !fold.rail}<span class="p-pill" in:receive={{ key: 'nav' }} out:send={{ key: 'nav' }}></span>{/if}
														<span>{item.label}</span>
													</a>
												</li>
											{/each}
									</ul>
								{/if}
							</div>
						{/each}
					{/each}
					<button title="Show the rest of the menu" type="button" class="more-toggle" aria-expanded={more} class:active={moreActive || more} on:click={() => (more = !more)}>
						<i class="fa-solid fa-ellipsis" aria-hidden="true"></i><span>More</span>
					</button>
				</nav>
				<div class="p-side-foot">
					{#if !$live}
						<p class="p-demo">
							Prototype with example data saved in this browser.
							<button title="Replace everything saved in this browser with the example data" type="button" on:click={resetDemo}>Reset</button>
						</p>
					{/if}
					{#if guided}
						<button title="Walk through this page, one part at a time" type="button" class="p-guide" data-tour="guide" on:click={() => tour.start()}>
							<i class="fa-regular fa-circle-question" aria-hidden="true"></i><span>Guide</span>
						</button>
					{/if}
					<a class="p-user" href="/portal/account/" title="Open your account">
						<Avatar name={$me.name} />
						<span class="who"><strong>{$me.name}</strong><span class="p-small p-muted">{ROLES[$me.role].label}, {$me.email}</span></span>
						<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
					</a>
					<div class="p-tools">
						<ThemeSwitch />
						<button title="Sign out of the portal on this browser" type="button" class="p-btn quiet signout" on:click={leave}>Sign out</button>
					</div>
				</div>
			</aside>
			<main class="p-main">
				{#if $syncError}
					<p class="p-sync" role="alert">{$syncError} <button title="Hide this message" type="button" class="p-link" on:click={() => syncError.set('')}>Dismiss</button></p>
				{/if}
				<!-- Each page rises into place as it opens. -->
				{#key $page.url.pathname}
					<div in:fly={enter}><slot /></div>
				{/key}
			</main>
		</div>
	{/if}
</div>
