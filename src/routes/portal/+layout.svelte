<script lang="ts">
	// The portal's design (CURRENT in design.ts) as one stylesheet for everyone, so the live portal has the
	// look the design panel shows on localhost. On localhost the panel's own sheet comes after it and wins.
	import { CURRENT, css as designCss } from '$lib/portal/design';
	// The tag is spelled in two parts: a whole one in the script would be read as this component's styles.
	const TAG = 'sty' + 'le';
	const designSheet = `<${TAG} id="p-design-base">${designCss(CURRENT)}</${TAG}>`;
	import '$lib/portal/portal.css';
	import { page, updated } from '$app/stores';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { crossfade, fly, slide } from 'svelte/transition';
	import { connect, db, live, me, refresh, resetDemo, syncError } from '$lib/portal/store';
	import { onProject, otherPages } from '$lib/portal/projects';
	import { seesMeetings } from '$lib/portal/meetings';
	import { newlyThanked, notices, unchecked } from '$lib/portal/notices';
	import { aisfHome, aisfViews, runsAisf } from '$lib/portal/aisf';
	import { can, directsAisf, isExample, roleLabel, runsOperations, standing } from '$lib/portal/model';
	import { SITE } from '$lib/portal/site';
	import { pastAisf } from '$lib/portal/history';
	import { SUPPORT_FORM } from '$lib/portal/forms';
	import { OPENS_SOON, meetingsOpen, notOpen, notOpenFor } from '$lib/portal/opening';
	import { theme } from '$lib/stores/theme';
	import { required } from '$lib/portal/required';
	import { tips } from '$lib/portal/tips';
	import { inApp, offerPush, platform, ready, startApp, tick } from '$lib/portal/native';
	import PullRefresh from '$lib/portal/components/PullRefresh.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import ProfileCard from '$lib/portal/components/ProfileCard.svelte';
	import { settingUp, setupSteps, stepsLeft } from '$lib/portal/setup';
	import Tour from '$lib/portal/components/Tour.svelte';
	import Welcome from '$lib/portal/components/Welcome.svelte';
	import ConfirmModal from '$lib/portal/components/ConfirmModal.svelte';
	import PostUpdate from '$lib/portal/components/PostUpdate.svelte';
	import UpdateTrial from '$lib/portal/components/UpdateTrial.svelte';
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
	// A tab left open across a deploy keeps running the old build. Once a newer one is out, the next
	// move within the portal loads the page fresh, so nobody works in an outdated layout for long.
	beforeNavigate(({ to, willUnload, cancel }) => {
		if (!$updated || willUnload || !to?.url || to.url.origin !== location.origin) return;
		cancel();
		location.href = to.url.href;
	});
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
		const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('.p-nav a, .p-nav .more-toggle');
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
		// The first screen is drawn: the app's splash and the loading bar (app.html) can go.
		requestAnimationFrame(() => ready());
		document.documentElement.classList.remove('p-booting');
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
		// Whoever handles requests has them read once the page has settled, so Admin opens with them.
		if (data.portal && $me && runsOperations($me) && !isExample($me.id)) {
			const who = $me.id;
			setTimeout(() => import('$lib/portal/requestsCopy').then(copy => copy.first(who)).catch(() => {}), 1500);
		}
		// The phone layout (portal.css switches at the same width).
		const narrow = matchMedia('(max-width: 860px)');
		const fit = () => (phone = narrow.matches);
		fit();
		narrow.addEventListener('change', fit);
		// Pick up other people's changes when the tab is looked at again.
		const check = () => document.visibilityState === 'visible' && refresh(true);
		document.addEventListener('visibilitychange', check);
		// And while it is open, so two reviewers see each other's work without reloading.
		const every = setInterval(check, 15000);
		// Torch: card and button borders light up as the pointer comes near them, not only once it is
		// over them. Each card and button in view gets the pointer's position relative to itself (--mx, --my);
		// .p-card::after and .p-btn::after in portal.css draws the lit edge. Off for touch and for reduced motion.
		let at: { x: number; y: number } | null = null;
		let queued = 0;
		const paint = () => {
			queued = 0;
			if (!at) return;
			for (const button of document.querySelectorAll<HTMLElement>('.portal :is(.p-card, .p-btn)')) {
				const box = button.getBoundingClientRect();
				if (box.bottom < 0 || box.top > innerHeight || !box.width) continue;
				button.style.setProperty('--mx', `${at.x - box.left}px`);
				button.style.setProperty('--my', `${at.y - box.top}px`);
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
		const torch = !calm && matchMedia('(hover: hover) and (pointer: fine)').matches;
		if (torch) {
			document.addEventListener('pointermove', move, { passive: true });
			document.addEventListener('scroll', queue, { passive: true, capture: true });
			document.documentElement.addEventListener('pointerleave', leave);
		}
		return () => {
			narrow.removeEventListener('change', fit);
			document.removeEventListener('visibilitychange', check);
			clearInterval(every);
			document.removeEventListener('pointermove', move);
			document.removeEventListener('scroll', queue, { capture: true });
			document.documentElement.removeEventListener('pointerleave', leave);
			cancelAnimationFrame(queued);
		};
	});

	// Pages open without signing in: sign-in itself, the privacy note Google's sign-in screen links to, the page that confirms a new sign-in email, and Portal support.
	// Setting up the account is a page of its own, without the sidebar (setup.ts).
	$: bare = $page.route.id === '/portal/setup';
	$: onLogin = $page.route.id === '/portal/login' || $page.route.id === '/portal/privacy' || $page.route.id === '/portal/confirm-email' || (!$me && $page.url.pathname.startsWith(SUPPORT_FORM));
	// In the phone app, once signed in to the real portal: offer push notifications (once).
	$: if ($me && $live) offerPush();
	// Signed out on some page (a button in a Slack message opened it): sign-in brings them back to it.
	$: if (!$me && !onLogin) goto($page.url.pathname === '/portal/' ? '/portal/login/' : `/portal/login/?next=${encodeURIComponent($page.url.pathname + $page.url.search)}`, { replaceState: true });

	// The sidebar has two parts: what everyone uses, then one entry per project the
	// person is involved in, each opening to its pages. `phone` marks the entries that
	// sit in the phone tab bar.
	type Item = { href: string; label: string; short?: string; icon: string; phone?: boolean; closed?: boolean };
	// What each page holds, shown beside a sidebar entry on hover.
	const ABOUT: Record<string, string> = {
		'/portal/': 'Your next events, and what happened at MAIA lately.',
		'/portal/events/': 'Everything on MAIA’s calendars: talks, socials and AISF sessions. RSVP here.',
		'/portal/forum/': 'Posts to read and discuss, polls, and forecasting questions scored on a leaderboard.',
		'/portal/projects/': 'Your projects, where you log hours, and every other MAIA project.',
		'/portal/programs/': 'The AISF fellowship and the other programs MAIA runs.',
		'/portal/meetings/': 'Upcoming member meetings, and who has been to them.',
		'/portal/people/': 'The member directory, and meetups: one-on-ones, weekly pairs and dinners.',
		'/portal/meet/': 'One-on-ones with your facilitators and members, weekly pairs and group dinners.',
		'/portal/operations/': 'Reimbursement, conference travel and compute requests. For exec, also setup checks, logins, promptness and View as.',
		'/portal/checks/': 'Setup checks: what is connected and what still needs attention.',
		'/portal/aisf/': 'Your AISF cohort: sessions, readings and attendance.',
		'/portal/membership/': 'Membership and AISF applications.'
	};
	/** The same for fellows, members and affiliates, where it differs. */
	const ABOUT_OUTSIDE: Record<string, string> = { '/portal/projects/': 'What MAIA is working on.' };

	$: jobs = can($me?.role, 'jobs');
	$: person = $me;
	// Below the shared pages, organizers have a labelled section, Programs (AISF, member meetings and the activity programs they are
	// on). Everyone else has AISF alone there, without the label, if they took part in it.
	// A view is one of the entry's own (?param=id on its base) or, with `href`, a page elsewhere.
	type Entry = Item & { id: string; views: { id: string; label: string; href?: string }[]; home: string; base: string; param: string };
	// AISF sits under Programs for everyone in it, shown by role: fellows see their cohort, and
	// facilitators and directors get the fellowship's pages beneath it (Operations, for whoever orders the food, too). The AISF facilitation
	// project stays under Projects for the people on it, for logging hours.
	$: fellow = !!person?.cohortId;
	$: runs = !!person && runsAisf($db, person);
	$: aisfPages = runs || runsOperations(person ?? undefined) ? aisfViews($db, person!).filter(view => view.id !== 'mine').map(view => ({ ...view, href: `/portal/aisf/?view=${view.id}` })) : [];
	// Applications (membership and the spring check-in) are the exec board's own entry. Facilitators give
	// context on their own fellows under AISF.
	// Exec, facilitators (their fellows' membership applications) and AISF directors (AISF applications).
	$: reviews = !!person && (can(person.role, 'approvals') || $db.cohorts.some(c => c.facilitatorIds.includes(person.id)) || directsAisf($db, person));
	// Programs that are kept as projects (Doing Good in the Age of AGI) sit under Programs for the people on them.
	$: joined = person ? $db.projects.filter(p => p.status === 'active' && onProject(p, person.id)).sort((a, b) => a.name.localeCompare(b.name)) : [];
	$: outside = notOpenFor($me);
	$: programs = [
		...(fellow || runs || aisfPages.length || (outside && !!person && pastAisf(person).length) ? [{
			id: 'aisf', href: '/portal/aisf/', label: 'AISF', icon: 'fa-solid fa-graduation-cap', phone: !jobs,
			views: aisfPages, home: '', base: '', param: ''
		} as Entry] : []),
		...(meetingsOpen($me) && (seesMeetings($me) || runsOperations($me ?? undefined)) ? [{ id: 'meetings', href: '/portal/meetings/', label: 'Member Meetings', short: 'Meetings', icon: 'fa-solid fa-calendar-check', phone: false, views: [], home: '', base: '', param: '' } as Entry] : []),
		...joined.filter(p => !outside && p.tool === 'activity').map((project): Entry => ({
			id: project.id, href: `/portal/projects/${project.id}/`, label: project.name, icon: project.icon, phone: false,
			views: otherPages(project, person!).map(item => ({ id: item.id, label: item.title })), home: '', base: `/portal/projects/${project.id}/`, param: 'page'
		}))
	];
	$: general = [
		{ href: '/portal/', label: 'Home', short: 'Home', icon: 'fa-solid fa-house', phone: true },
		{ href: '/portal/events/', label: 'Events', icon: 'fa-solid fa-calendar-days', phone: true },
		{ href: '/portal/forum/', label: 'Forum', icon: 'fa-solid fa-comments', phone: true },
		// People and Meetups are one entry, Community, with tabs on the pages (PeopleTabs).
		{ href: '/portal/people/', label: 'Community', icon: 'fa-solid fa-user-group', phone: true },
		// Projects: one entry, a page of cards with your own first and where you log hours.
		{ href: '/portal/projects/', label: 'Projects', icon: 'fa-solid fa-shapes', phone: false },
		// What only exec and Operations use: Applications, then Admin last.
		...(reviews ? [{ href: '/portal/membership/', label: 'Applications', short: 'Apps', icon: 'fa-solid fa-user-check', phone: false }] : []),
		// Admin, for exec and the Operations title.
		...(runsOperations($me ?? undefined) ? [{ href: '/portal/operations/', label: 'Admin', icon: 'fa-solid fa-clipboard-check', phone: true }] : [])
	].map(item => ({ ...item, closed: notOpen($me, item.href) })) as Item[];
	// A page that isn't open to this person yet (opening.ts) goes to home.
	// A link to someone's profile (?person=) still opens it there.
	$: if ($me && notOpen($me, $page.url.pathname + $page.url.search)) {
		const person = $page.url.pathname.startsWith('/portal/people') ? $page.url.searchParams.get('person') : null;
		goto(person ? `/portal/?person=${encodeURIComponent(person)}` : '/portal/', { replaceState: true });
	}
	// On a phone the menu under More shows every project's pages as buttons, whatever the sidebar remembers.
	let phone = false;
	const toggleProject = (id: string) =>
		setFold({ closed: fold.closed.includes(id) ? fold.closed.filter(item => item !== id) : [...fold.closed, id] });
	// Each section's label opens a page listing all of them, so an empty section still leads somewhere.
	$: sections = outside && !programs.length ? [] : [
		{ id: 'programs', href: '/portal/programs/', label: 'Programs', icon: 'fa-solid fa-person-chalkboard', phone: false, bare: outside, entries: programs }
	];
	$: nav = [...general, ...sections.filter(section => !section.bare), ...programs];

	// Appreciation they have not opened, counted on their own name, which leads to it.
	$: thanked = person ? newlyThanked($db, person).length : 0;
	// A count sits on an entry with something waiting.
	$: waiting = person ? notices($db, person) : [];
	$: counts = {
		// The same number as the bubbles on home's list: what is waiting that they have not checked yet.
		'/portal/': waiting.filter(n => person && unchecked(person, n) && !notOpen(person, n.href)).length,
		'/portal/meet/': waiting.filter(n => n.href === '/portal/meet/').length,
		'/portal/people/': waiting.filter(n => n.href === '/portal/meet/').length,
		'/portal/projects/': waiting.filter(n => n.href.startsWith('/portal/projects/') && !programs.some(p => n.href === p.href)).length,
		'/portal/membership/': waiting.filter(n => n.href.startsWith('/portal/membership/')).length,
		'/portal/aisf/': waiting.filter(n => n.href.startsWith('/portal/aisf/')).length,
		...Object.fromEntries(joined.map(p => [`/portal/projects/${p.id}/`, waiting.filter(n => n.href === `/portal/projects/${p.id}/`).length]))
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
	let welcome: Welcome;
	let welcomes = false;
	afterNavigate(() => {
		more = false;
		// Setting up comes first: until every step is done, any page leads there and then back to itself. Under View as only the example accounts for it do (settingUp).
		if ($me && !onLogin && !bare && $page.route.id && !$page.url.pathname.startsWith(SUPPORT_FORM) && (!data.portal?.viewingAs || settingUp(data.portal.viewingAs)) && stepsLeft(setupSteps($db, $me, data.calendars, undefined, false, undefined, !!data.portal)).length)
			goto(`/portal/setup/?next=${encodeURIComponent($page.url.pathname + $page.url.search + $page.url.hash)}`, { replaceState: true });
	});
	// Inside a tab (a project's page under Projects) that tab is lit, not More.
	$: moreActive = nav.some(item => !item.phone && current(item.href, $page.url.pathname)) && !sections.some(section => section.phone && $page.url.pathname.startsWith(section.href));
	// The attendance record opens from Events, so Events stays highlighted on it. The
	// Projects entry is the list only; a project's own page lights up its sidebar entry.
	// Whether a view beneath a sidebar entry is the page on show.
	const viewOn = (entry: Entry, item: Entry['views'][number], url: URL) =>
		item.href?.startsWith('/portal/aisf/?view=') ? url.pathname === '/portal/aisf/' && (url.searchParams.get('view') ?? (person ? aisfHome($db, person) : '')) === item.id :
		item.href ? url.pathname + url.search === item.href : current(entry.base, url.pathname) && (url.searchParams.get(entry.param) ?? entry.home) === item.id;
	const current = (href: string, path: string) =>
		href === '/portal/' ? path === href : href === '/portal/projects/' ? path.startsWith(href) && !programs.some(p => path.startsWith(p.href)) : path.startsWith(href) || (href === '/portal/events/' && path.startsWith('/portal/attendance/')) || (href === '/portal/people/' && path.startsWith('/portal/meet/'));

</script>

<svelte:head>
	{@html designSheet}
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="portal" use:tips use:required>
	<DesignPanel />
	{#if /^\/portal\/(projects\/.*|setup\/?)?$/.test($page.url.pathname)}<UpdateTrial />{/if}
	{#if onLogin || ($me && bare)}
		<!-- These pages have no menu, so the light and dark switch sits in the corner. -->
		<div class="p-corner"><ThemeSwitch /></div>
		<slot />
	{:else if $me}
		<ProfileCard />
		<EventModal />
		<PostUpdate />
		<HoverCard />
		<ConfirmModal />
		<Tour bind:this={tour} bind:available={guided} />
		<Welcome bind:this={welcome} bind:available={welcomes} canTour={() => tour.ready()} onTour={guide => tour.start(guide)} />
		{#if app}<PullRefresh />{/if}
		<div class="p-shell" class:rail={fold.rail} class:dragging style:--p-side-w="{Math.max(WIDTH.min, Math.min(WIDTH.max, fold.width || WIDTH.start))}px">
			<aside class="p-side">
				{#if !fold.rail}<div class="p-resize" role="separator" aria-orientation="vertical" aria-label="Resize the sidebar" title="Drag to resize the sidebar. Double-click to reset." on:pointerdown|preventDefault={resize} on:dblclick={() => setFold({ width: WIDTH.start })}></div>{/if}
				<div class="p-top">
					<a class="p-brand" href="{SITE}/" title="Go to mitaialignment.org">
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
				<nav class="p-nav" class:more aria-label="MAIA portal" on:click={tabTap}>
					{#each general as item}
						{#if item.closed}
							<!-- No href: a grayed entry that can't be opened. -->
							<a class="p-closed" class:extra={!item.phone} role="link" aria-disabled="true" title={OPENS_SOON} data-tip-label={item.label} data-tip-side="right">
								<i class={item.icon} aria-hidden="true"></i><span class="long">{item.label}</span><span class="short">{item.short ?? item.label}</span>
							</a>
						{:else}
						<a href={item.href} class:extra={!item.phone} aria-current={current(item.href, $page.url.pathname) ? 'page' : undefined} title={(outside && ABOUT_OUTSIDE[item.href]) || ABOUT[item.href] || item.label} data-tip-label={item.label} data-tip-side="right">
							{#if current(item.href, $page.url.pathname)}<span class="p-pill" in:receive={{ key: 'nav' }} out:send={{ key: 'nav' }}></span>{/if}
							<i class={item.icon} aria-hidden="true"></i><span class="long">{item.label}</span><span class="short">{item.short ?? item.label}</span>
							{#if counts[item.href]}<span class="p-count" title="{counts[item.href]} waiting">{counts[item.href]}</span>{/if}
						</a>
						{/if}
					{/each}
					<!-- Programs: a label that opens the full list, then this person's own. Without the label for whoever isn't an organizer. -->
					{#each sections as section (section.id)}
						{#if !section.bare}<a href={section.href} class="p-nav-head" class:solo={section.entries.every(entry => entry.phone)} class:extra={!section.phone} class:within={section.phone && $page.url.pathname.startsWith(section.href) && !current(section.href, $page.url.pathname)} aria-current={current(section.href, $page.url.pathname) ? 'page' : undefined} title={ABOUT[section.href] ?? section.label} data-tip-label={section.label} data-tip-side="right">
							<i class={section.icon} aria-hidden="true"></i><span class="long">{section.label}</span><span class="short">{section.label}</span>
							{#if counts[section.href]}<span class="p-count" title="{counts[section.href]} waiting">{counts[section.href]}</span>{/if}
						</a>{/if}
						<div class="p-sub">
							{#each section.entries as project (project.id)}
								{@const here = current(project.href, $page.url.pathname) || (!!project.base && current(project.base, $page.url.pathname))}
								{@const open = phone || !fold.closed.includes(project.id)}
								{@const nested = open && project.views.length > 0 && !fold.rail}
								<div class="p-project">
									<a href={project.href} class:extra={!project.phone} class:parent={nested} aria-current={here ? 'page' : undefined} title={$db.projects.find(p => p.id === project.id)?.summary || ABOUT[project.href] || ABOUT[project.base] || project.label} data-tip-label={project.label} data-tip-side="right">
										{#if here && (!nested || !project.views.some(item => viewOn(project, item, $page.url)))}<span class="p-pill" in:receive={{ key: 'nav' }} out:send={{ key: 'nav' }}></span>{/if}
										<i class={project.icon} aria-hidden="true"></i><span class="long">{project.label}</span><span class="short">{project.short ?? project.label}</span>
										{#if counts[project.href]}<span class="p-count" title="{counts[project.href]} waiting">{counts[project.href]}</span>{/if}
									</a>
									{#if project.views.length > 0 && !phone}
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
					<button title="Show the rest of the menu" type="button" class="more-toggle" aria-expanded={more} class:active={moreActive || more} on:click={() => (more = !more)}>
						<i class="fa-solid fa-ellipsis" aria-hidden="true"></i><span>More</span>
					</button>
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
						<Avatar id={$me.id} name={$me.name} />
						<span class="who"><strong>{$me.name}</strong><span class="p-small p-muted">{roleLabel($me.role, standing($me))}, {$me.email}</span></span>
						{#if thanked}<span class="p-count" title="{thanked} new under Appreciation">{thanked}</span>{/if}
						<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
					</a>
					<div class="p-tools">
						<ThemeSwitch />
						{#if guided || welcomes}
							<button title="Walk through this page, one part at a time" type="button" class="p-guide" data-tour="guide" on:click={() => (welcomes ? welcome.open() : tour.start())}>
								<i class="fa-regular fa-circle-question" aria-hidden="true"></i><span>Guide</span>
							</button>
						{/if}
					</div>
				</div>
			</aside>
			<!-- On a phone the open menu dims the page behind it, and a tap on the page puts the menu away. -->
			<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
			<main class="p-main" class:dim={more} on:click|capture={event => { if (more) { event.preventDefault(); event.stopPropagation(); more = false; } }}>
				{#if data.portal?.viewingAs}
					<p class="p-viewas" role="status"><i class="fa-regular fa-eye" aria-hidden="true"></i><span>You're viewing the portal as <strong>{$me.name}</strong> ({roleLabel($me.role, standing($me))}). {data.portal.readOnly ? 'This is their real account, so nothing you change here is saved.' : 'Everything here is example data, apart from the member meetings.'}</span> <button title="Stop viewing as this account and go back to your own" type="button" class="p-btn small" on:click={stopViewing}>Back to my account</button></p>
				{/if}
				<DutyFlags />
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
