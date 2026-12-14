<script lang="ts">
	import '$lib/portal/portal.css';
	import { page } from '$app/stores';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { onMount, tick as settle } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { crossfade, fly, slide } from 'svelte/transition';
	import { connect, db, live, me, refresh, resetDemo, syncError } from '$lib/portal/store';
	import { onProject, otherPages } from '$lib/portal/projects';
	import { seesMeetings } from '$lib/portal/meetings';
	import { notices, prompts } from '$lib/portal/notices';
	import { aisfHome, aisfViews, runsAisf } from '$lib/portal/aisf';
	import { ROLES, can, directsAisf, runsOperations } from '$lib/portal/model';
	import { theme } from '$lib/stores/theme';
	import { tips } from '$lib/portal/tips';
	import { inApp, offerPush, platform, ready, startApp, tick } from '$lib/portal/native';
	import PullRefresh from '$lib/portal/components/PullRefresh.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import ProfileCard from '$lib/portal/components/ProfileCard.svelte';
	import Tour from '$lib/portal/components/Tour.svelte';
	import ConfirmModal from '$lib/portal/components/ConfirmModal.svelte';
	import EventModal from '$lib/portal/components/EventModal.svelte';
	import HoverCard from '$lib/portal/components/HoverCard.svelte';
	import ThemeSwitch from '$lib/portal/components/ThemeSwitch.svelte';
	import DesignPanel from '$lib/portal/components/DesignPanel.svelte';
	import DutyFlags from '$lib/portal/components/DutyFlags.svelte';
	import { hasLocalData, loadLocalData } from '$lib/portal/localData';

	export let data;
	// Operations > View as: the exec's own session is still there underneath (auth/as).
	async function stopViewing() {
		await fetch('/portal/auth/as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: null }) });
		location.assign('/portal/operations/?tab=view');
	}
	// With a portal database the server sends this person's data; without one the demo data stays.
	if (data.portal) connect(data.portal);
	// Motion. Everything here is switched off for people who ask for reduced motion.
	const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	let enter = { x: 0, y: calm ? 0 : 10, opacity: 0, duration: calm ? 0 : 240, easing: cubicOut };
	// In the phone app pages move the way a phone's own apps do: switching tabs is a quick fade in place, going
	// deeper slides the new page in from the right, and coming back slides it in from the left.
	const app = inApp();
	const depth = (path: string) => path.split('/').filter(Boolean).length;
	beforeNavigate(({ from, to, type }) => {
		if (!app || calm || !from?.url || !to?.url || from.url.pathname === to.url.pathname) return;
		// Swiping back on an iPhone already slid the old page away under the finger: the page just appears.
		if (type === 'popstate' && platform() === 'ios') return void (enter = { ...enter, x: 0, y: 0, opacity: 1, duration: 0 });
		const tab = (url: URL) => nav.some(item => item.phone && item.href === url.pathname);
		const step = tab(from.url) && tab(to.url) ? 0 : Math.sign(depth(to.url.pathname) - depth(from.url.pathname));
		enter = step === 0
			? { x: 0, y: 0, opacity: 0.4, duration: 140, easing: cubicOut }
			: { x: step * 36, y: 0, opacity: 0.3, duration: 260, easing: cubicOut };
	});
	// Tapping the tab you are already on goes back to the top of it, and every tab tap is felt.
	function tabTap(event: MouseEvent) {
		if (!app) return;
		const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('.p-nav a, .p-nav .p-nav-open button');
		if (!link) return;
		tick();
		if (link.getAttribute('aria-current') === 'page' && link.pathname === $page.url.pathname) {
			event.preventDefault();
			window.scrollTo({ top: 0, behavior: 'smooth' });
		}
	}
	// The highlight behind the current sidebar entry slides from the old entry to the new one.
	const [send, receive] = crossfade({ duration: calm ? 0 : 260, easing: cubicOut });

	// On your own machine, real MAIA data from Slack can replace the examples (lib/portal/localData.ts).
	let slackData = false;
	let slackBusy = false;
	let slackNote = '';
	async function useSlack() {
		slackBusy = true;
		slackNote = await loadLocalData();
		slackBusy = false;
	}
	onMount(() => {
		// Inside the MAIA phone app: safe-area padding, and Google sign-in coming back from the system browser.
		startApp();
		// The first screen is drawn: the app's splash can go.
		requestAnimationFrame(() => ready());
		// The first time this browser opens the demo with the local Slack file present, the real
		// data loads by itself. After that it is the button (Reset brings back the examples).
		hasLocalData().then(found => {
			slackData = found;
			let seen = true;
			try {
				seen = localStorage.getItem('maia-portal:slack-loaded') === '1';
				if (found && !seen) localStorage.setItem('maia-portal:slack-loaded', '1');
			} catch {
				// Without storage, leave it to the button.
			}
			if (found && !seen) useSlack();
		});
		// Pick up other people's changes when the tab is looked at again.
		const check = () => document.visibilityState === 'visible' && refresh();
		document.addEventListener('visibilitychange', check);
		// And while it is open, so two reviewers see each other's work without reloading.
		const every = setInterval(check, 15000);
		// Torch: card borders light up as the pointer comes near them, not only once it is over
		// the card. Each card in view gets the pointer's position relative to itself (--mx, --my);
		// .p-card::after in portal.css draws the lit edge. Off for touch and for reduced motion.
		let at: { x: number; y: number } | null = null;
		let queued = 0;
		const paint = () => {
			queued = 0;
			if (!at) return;
			for (const card of document.querySelectorAll<HTMLElement>('.portal .p-card')) {
				const box = card.getBoundingClientRect();
				if (box.bottom < 0 || box.top > innerHeight) continue;
				card.style.setProperty('--mx', `${at.x - box.left}px`);
				card.style.setProperty('--my', `${at.y - box.top}px`);
			}
		};
		const queue = () => (queued ||= requestAnimationFrame(paint));
		const move = (event: PointerEvent) => {
			if (event.pointerType !== 'mouse') return;
			at = { x: event.clientX, y: event.clientY };
			queue();
		};
		const leave = () => {
			at = { x: -9999, y: -9999 };
			queue();
		};
		// Rows of tabs that run off a narrow screen: marked as they scroll, as the page changes and as the window does.
		let marking = 0;
		const markTabs = () => (marking ||= requestAnimationFrame(() => { marking = 0; tabRows(); }));
		const rowScroll = (event: Event) => (event.target as HTMLElement).classList?.contains('p-tabs') && markTabs();
		const pageWatch = new MutationObserver(markTabs);
		pageWatch.observe(document.querySelector('.portal')!, { childList: true, subtree: true });
		document.addEventListener('scroll', rowScroll, { passive: true, capture: true });
		addEventListener('resize', markTabs);
		markTabs();
		const torch = !calm && matchMedia('(hover: hover) and (pointer: fine)').matches;
		if (torch) {
			document.addEventListener('pointermove', move, { passive: true });
			document.addEventListener('scroll', queue, { passive: true, capture: true });
			document.documentElement.addEventListener('pointerleave', leave);
		}
		return () => {
			document.removeEventListener('visibilitychange', check);
			clearInterval(every);
			document.removeEventListener('pointermove', move);
			document.removeEventListener('scroll', queue, { capture: true });
			document.documentElement.removeEventListener('pointerleave', leave);
			cancelAnimationFrame(queued);
			cancelAnimationFrame(marking);
			pageWatch.disconnect();
			document.removeEventListener('scroll', rowScroll, { capture: true });
			removeEventListener('resize', markTabs);
		};
	});

	// Pages open without signing in: sign-in itself, and the privacy note Google's sign-in screen links to.
	$: onLogin = $page.route.id === '/portal/login' || $page.route.id === '/portal/privacy';
	// In the phone app, once signed in to the real portal: offer push notifications (once).
	$: if ($me && $live) offerPush();
	// Signed out on some page (a button in a Slack message opened it): sign-in brings them back to it.
	$: if (!$me && !onLogin) goto($page.url.pathname === '/portal/' ? '/portal/login/' : `/portal/login/?next=${encodeURIComponent($page.url.pathname + $page.url.search)}`, { replaceState: true });

	// The sidebar has two parts: what everyone uses, then one entry per project the
	// person is involved in, each opening to its pages. `phone` marks the entries that
	// sit in the phone tab bar.
	type Item = { href: string; label: string; short?: string; icon: string; phone?: boolean };
	// What each page holds, shown beside a sidebar entry on hover.
	const ABOUT: Record<string, string> = {
		'/portal/': 'Your to-do list, what is coming up and your hours.',
		'/portal/events/': 'Everything on MAIA’s calendars: talks, socials and member meetings. RSVP or register here.',
		'/portal/forum/': 'Posts to read and discuss, polls, and forecasting questions scored on a leaderboard.',
		'/portal/projects/': 'Every MAIA project. Join one, propose one, and log the hours you put in.',
		'/portal/activities/': 'The AISF fellowship, member meetings and the other programmes MAIA runs.',
		'/portal/meetings/': 'Upcoming member meetings, and how many you have been to this month.',
		'/portal/people/': 'The member directory, and meetups: one-on-ones, weekly pairs and dinners.',
		'/portal/meet/': 'One-on-ones with your facilitators and members, weekly pairs and group dinners.',
		'/portal/operations/': 'What people cannot eat, by AISF cohort and for everyone; for exec, the setup checks and View as.',
		'/portal/checks/': 'Setup checks: what is connected and what still needs attention.',
		'/portal/aisf/': 'Your AISF cohort: sessions, readings and attendance.',
		'/portal/membership/': 'Membership applications waiting for review.'
	};

	$: jobs = can($me?.role, 'jobs');
	$: person = $me;
	// Below the shared pages, two labelled sections: Activities (AISF for fellows, Member
	// meetings for active members) and Projects (the ones this person is on, each with its pages).
	// A view is one of the entry's own (?param=id on its base) or, with `href`, a page elsewhere.
	type Entry = Item & { id: string; views: { id: string; label: string; href?: string }[]; home: string; base: string; param: string };
	// AISF is the fellow's entry, their cohort. Facilitators and directors get the fellowship's
	// pages beneath the AISF facilitation project instead, whether or not they are on it.
	$: fellow = !!person?.cohortId;
	$: runs = !!person && runsAisf($db, person);
	$: facilitation = $db.projects.find(p => p.tool === 'aisf' && p.status === 'active');
	$: aisfPages = runs ? aisfViews($db, person!).filter(view => view.id !== 'mine').map(view => ({ ...view, href: `/portal/aisf/?view=${view.id}` })) : [];
	// Member applications are the exec board's. Facilitators give context on their own fellows under AISF.
	$: reviews = !!person && can(person.role, 'approvals');
	// Activities that are kept as projects (Doing Good in the Age of AGI) sit under Activities for the people on them.
	$: joined = person ? $db.projects.filter(p => p.status === 'active' && (onProject(p, person.id) || (runs && p === facilitation))).sort((a, b) => a.name.localeCompare(b.name)) : [];
	$: mine = joined.filter(p => p.tool !== 'activity');
	$: membership = $db.projects.find(p => p.tool === 'membership' && p.status === 'active');
	$: activities = [
		...(fellow ? [{
			id: 'aisf', href: '/portal/aisf/', label: 'AISF', icon: 'fa-solid fa-graduation-cap', phone: !jobs,
			views: [], home: '', base: '', param: ''
		} as Entry] : []),
		...(seesMeetings($me) ? [{ id: 'meetings', href: '/portal/meetings/', label: 'Member meetings', short: 'Meetings', icon: 'fa-solid fa-calendar-check', phone: false, views: [], home: '', base: '', param: '' } as Entry] : []),
		...joined.filter(p => p.tool === 'activity').map((project): Entry => ({
			id: project.id, href: `/portal/projects/${project.id}/`, label: project.name, icon: project.icon, phone: false,
			views: otherPages(project, person!).map(item => ({ id: item.id, label: item.title })), home: '', base: `/portal/projects/${project.id}/`, param: 'page'
		}))
	];
	$: projects = [
		...mine.map((project): Entry => ({
			id: project.id, href: `/portal/projects/${project.id}/`, label: project.name, icon: project.icon, phone: false,
			// Beneath a project: its own pages (the Overview is on the project's page), and for the
			// applications projects, the applications.
			views: [...(project === facilitation ? aisfPages : []), ...otherPages(project, person!).map(item => ({ id: item.id, label: item.title })), ...(project.tool === 'membership' ? [{ id: 'applications', label: 'Applications', href: '/portal/membership/' }] : []), ...(project.tool === 'applications' && directsAisf($db, person!) ? [{ id: 'applications', label: 'Application review', href: '/portal/applications/' }] : [])],
			home: '', base: `/portal/projects/${project.id}/`, param: 'page'
		})),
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
		// People and Meetups are one entry, Community, with tabs on the pages (PeopleTabs). Fellows have Meetups only.
		can($me?.role, 'directory')
			? { href: '/portal/people/', label: 'Community', icon: 'fa-solid fa-user-group', phone: true }
			: { href: '/portal/meet/', label: 'Meetups', icon: 'fa-solid fa-mug-hot', phone: true },
		// One entry for Operations (Food, for the Operations title and exec) and, for exec, its Checks tab.
		...(runsOperations($me ?? undefined) ? [{ href: '/portal/operations/', label: 'Admin', icon: 'fa-solid fa-clipboard-check' }] : [])
	] as Item[];
	const toggleProject = (id: string) =>
		setFold({ closed: fold.closed.includes(id) ? fold.closed.filter(item => item !== id) : [...fold.closed, id] });
	// Each section's label opens a page listing all of them, so an empty section still leads somewhere.
	$: sections = [
		{ id: 'activities', href: '/portal/activities/', label: 'Activities', icon: 'fa-solid fa-person-chalkboard', phone: false, entries: activities },
		...(jobs ? [{ id: 'projects', href: '/portal/projects/', label: 'Projects', icon: 'fa-solid fa-shapes', phone: true, entries: projects }] : [])
	];
	$: nav = [...general, ...sections, ...activities, ...projects];

	// A count sits on an entry with something waiting.
	$: waiting = person ? notices($db, person) : [];
	$: counts = {
		// The same number as the dashboard's To do list: what is waiting plus its suggestions.
		'/portal/': waiting.length + (person ? prompts($db, person).length : 0),
		'/portal/meet/': waiting.filter(n => n.href === '/portal/meet/').length,
		'/portal/people/': waiting.filter(n => n.href === '/portal/meet/').length,
		'/portal/projects/': waiting.filter(n => n.href === '/portal/projects/').length,
		'/portal/membership/': waiting.filter(n => n.href === '/portal/membership/').length,
		...(membership ? { [`/portal/projects/${membership.id}/`]: waiting.filter(n => n.href === '/portal/membership/').length } : {}),
		...Object.fromEntries(joined.map(p => [`/portal/projects/${p.id}/`, waiting.filter(n => n.href === `/portal/projects/${p.id}/` || (p.tool === 'membership' && n.href === '/portal/membership/') || (p === facilitation && n.href.startsWith('/portal/aisf/?view='))).length]))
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
	// On a phone the bottom bar holds the shared pages, which scroll sideways when they do not fit, then Activities
	// and Projects as plain words. Either word opens one list above the bar with both sections in it, each project
	// with its pages beneath; `more` is whether that list is open.
	let more = false;
	let sheet: HTMLElement;
	async function openSheet(id: string) {
		const head = () => sheet?.querySelector<HTMLElement>(`[data-section="${id}"]`);
		// The word that opened the list puts it away again, unless the list has been scrolled to the other section.
		if (more && opened === id) return void (more = false);
		more = true;
		opened = id;
		await settle();
		const to = head();
		if (to && sheet) sheet.scrollTo({ top: to.offsetTop - sheet.offsetTop, behavior: calm ? 'auto' : 'smooth' });
	}
	let opened = '';
	// The bar fades at an edge that has more tabs past it, and keeps the current tab in sight.
	function edges(node: HTMLElement) {
		const mark = () => {
			node.classList.toggle('more-left', node.scrollLeft > 2);
			node.classList.toggle('more-right', node.scrollLeft + node.clientWidth < node.scrollWidth - 2);
		};
		const watch = new ResizeObserver(mark);
		watch.observe(node);
		const kids = new MutationObserver(mark);
		kids.observe(node, { childList: true });
		node.addEventListener('scroll', mark, { passive: true });
		mark();
		return { destroy: () => { watch.disconnect(); kids.disconnect(); node.removeEventListener('scroll', mark); } };
	}
	// The same for every row of page tabs (.p-tabs), on whichever page is open.
	function tabRows() {
		for (const row of document.querySelectorAll<HTMLElement>('.portal .p-tabs')) {
			// The tab that is open is brought into sight once, when it becomes the open one.
			const on = row.querySelector<HTMLElement>('[aria-selected="true"]');
			const name = on?.textContent ?? '';
			if (on && row.dataset.on !== name) {
				row.dataset.on = name;
				const box = row.getBoundingClientRect();
				const tab = on.getBoundingClientRect();
				if (tab.left < box.left + 24 || tab.right > box.right - 24) row.scrollLeft += tab.left - box.left - 24;
			}
			row.classList.toggle('more-left', row.scrollLeft > 2);
			row.classList.toggle('more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 2);
		}
	}
	let bar: HTMLElement;
	const showTab = () => bar?.querySelector<HTMLElement>('a[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	let tour: Tour;
	let guided = false;
	afterNavigate(() => {
		more = false;
		settle().then(showTab);
	});
	// Activities or Projects is lit on its list and on any page of one of its entries.
	$: inSection = (section: (typeof sections)[number], url: URL) =>
		current(section.href, url.pathname) || (section.id === 'projects' && url.pathname.startsWith(section.href) && !activities.some(entry => current(entry.href, url.pathname))) || section.entries.some(entry => current(entry.href, url.pathname) || (!!entry.base && current(entry.base, url.pathname)) || entry.views.some(item => viewOn(entry, item, url)));
	// The attendance record opens from Events, so Events stays highlighted on it. The
	// Projects entry is the list only; a project's own page lights up its sidebar entry.
	// Whether a view beneath a sidebar entry is the page on show.
	const viewOn = (entry: Entry, item: Entry['views'][number], url: URL) =>
		item.href?.startsWith('/portal/aisf/?view=') ? url.pathname === '/portal/aisf/' && (url.searchParams.get('view') ?? (person ? aisfHome($db, person) : '')) === item.id :
		item.href ? url.pathname + url.search === item.href : current(entry.base, url.pathname) && (url.searchParams.get(entry.param) ?? entry.home) === item.id;
	const current = (href: string, path: string) =>
		href === '/portal/' || href === '/portal/projects/' ? path === href : path.startsWith(href) || (href === '/portal/events/' && path.startsWith('/portal/attendance/')) || (href === '/portal/people/' && path.startsWith('/portal/meet/'));

</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<svelte:window on:keydown={event => { if (event.key === 'Escape') more = false; }} />

<div class="portal" use:tips>
	<DesignPanel />
	{#if onLogin}
		<slot />
	{:else if $me}
		<ProfileCard />
		<EventModal />
		<HoverCard />
		<DutyFlags />
		<ConfirmModal />
		<Tour bind:this={tour} bind:available={guided} />
		{#if app}<PullRefresh />{/if}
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
				<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
				{#if more}<button type="button" class="p-nav-scrim" aria-label="Close the menu" on:click={() => (more = false)}></button>{/if}
				<nav class="p-nav" class:more aria-label="MAIA portal" on:click={tabTap}>
					<div class="p-nav-tabs" bind:this={bar} use:edges>
					{#each general as item}
						<a href={item.href} aria-current={current(item.href, $page.url.pathname) ? 'page' : undefined} title={ABOUT[item.href] ?? item.label} data-tip-label={item.label} data-tip-side="right">
							{#if current(item.href, $page.url.pathname)}<span class="p-pill" in:receive={{ key: 'nav' }} out:send={{ key: 'nav' }}></span>{/if}
							<i class={item.icon} aria-hidden="true"></i><span class="long">{item.label}</span><span class="short">{item.short ?? item.label}</span>
							{#if counts[item.href]}<span class="p-count" title="{counts[item.href]} waiting">{counts[item.href]}</span>{/if}
						</a>
					{/each}
					</div>
					<!-- Activities, then Projects: each a label that opens the full list, then this person's own.
					     On a phone this part is the list that opens above the bar. -->
					<div class="p-nav-sheet" id="p-nav-sheet" bind:this={sheet}>
					{#each sections as section (section.id)}
						<a href={section.href} class="p-nav-head" data-section={section.id} aria-current={current(section.href, $page.url.pathname) ? 'page' : undefined} title={ABOUT[section.href] ?? section.label} data-tip-label={section.label} data-tip-side="right">
							<span class="long">{section.label}</span>
							{#if counts[section.href]}<span class="p-count" title="{counts[section.href]} waiting">{counts[section.href]}</span>{/if}
							<span class="p-nav-all">See all</span>
						</a>
						<div class="p-sub">
							{#each section.entries as project (project.id)}
								{@const here = current(project.href, $page.url.pathname) || (!!project.base && current(project.base, $page.url.pathname))}
								{@const open = !fold.closed.includes(project.id)}
								{@const nested = open && project.views.length > 0 && !fold.rail}
								<div class="p-project">
									<a href={project.href} class:parent={nested} aria-current={here ? 'page' : undefined} title={$db.projects.find(p => p.id === project.id)?.summary || ABOUT[project.href] || ABOUT[project.base] || project.label} data-tip-label={project.label} data-tip-side="right">
										{#if here && (!nested || !project.views.some(item => viewOn(project, item, $page.url)))}<span class="p-pill" in:receive={{ key: 'nav' }} out:send={{ key: 'nav' }}></span>{/if}
										<i class={project.icon} aria-hidden="true"></i><span class="long">{project.label}</span>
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
							{#if !section.entries.length}<span class="p-nav-none">None</span>{/if}
						</div>
					{/each}
					</div>
					<!-- Phones only: the two sections as plain words, each with a caret, opening the list above. -->
					<div class="p-nav-open">
						{#each sections as section (section.id)}
							<button title="Show {section.label.toLowerCase()} and their pages" type="button" aria-expanded={more} aria-controls="p-nav-sheet" class:active={inSection(section, $page.url)} on:click={() => openSheet(section.id)}>
								<i class="fa-solid fa-chevron-up" class:down={more} aria-hidden="true"></i><span>{section.label}</span>
								{#if section.entries.reduce((sum, entry) => sum + (counts[entry.href] ?? 0), counts[section.href] ?? 0)}<span class="p-count">{section.entries.reduce((sum, entry) => sum + (counts[entry.href] ?? 0), counts[section.href] ?? 0)}</span>{/if}
							</button>
						{/each}
					</div>
				</nav>
				<div class="p-side-foot">
					{#if !$live}
						<p class="p-demo">
							Prototype with example data saved in this browser.
							<button title="Replace everything saved in this browser with the example data" type="button" on:click={resetDemo}>Reset</button>
							{#if slackData}
								<button title="Add MAIA's real members and photos, and use the real member meetings, events and shared articles from Slack. Kept in this browser only." type="button" disabled={slackBusy} on:click={useSlack}>{slackBusy ? 'Loading…' : 'Use Slack data'}</button>
							{/if}
							{#if slackNote}<span class="p-slack-note">{slackNote}</span>{/if}
						</p>
					{/if}
					<a class="p-user" href="/portal/account/" title="Open your account">
						<Avatar name={$me.name} />
						<span class="who"><strong>{$me.name}</strong><span class="p-small p-muted">{ROLES[$me.role].label}, {$me.email}</span></span>
						<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
					</a>
					<div class="p-tools">
						<ThemeSwitch />
						{#if guided}
							<button title="Walk through this page, one part at a time" type="button" class="p-guide" data-tour="guide" on:click={() => tour.start()}>
								<i class="fa-regular fa-circle-question" aria-hidden="true"></i><span>Guide</span>
							</button>
						{/if}
					</div>
				</div>
			</aside>
			<!-- In the app the open menu dims the page behind it, and a tap on the page puts the menu away. -->
			<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
			<main class="p-main">
				{#if data.portal?.viewingAs}
					<p class="p-viewas" role="status"><i class="fa-regular fa-eye" aria-hidden="true"></i><span>You're viewing the portal as <strong>{$me.name}</strong> ({ROLES[$me.role].label}). {data.portal.readOnly ? 'This is their real account, so nothing you change here is saved.' : 'Everything here is example data.'}</span> <button title="Stop viewing as this account and go back to your own" type="button" class="p-btn small" on:click={stopViewing}>Back to my account</button></p>
				{/if}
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
