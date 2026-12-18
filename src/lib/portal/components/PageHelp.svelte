<script lang="ts">
	// The small ? beside a page's title. It opens a panel saying what the page is for, taken
	// where it can be from the handbook's "Using the portal" chapter (so it follows the Google
	// Doc), with a link to read more there. The page is worked out from the route.
	import { page } from '$app/stores';
	import { fade } from 'svelte/transition';
	import { HANDBOOK } from '$lib/portal/handbook';

	type Help = { title: string; intro: string; notes?: string[]; chapter?: string; sections?: string[]; more?: string };
	// Own words where the handbook has no section for a page; handbook headings otherwise, from
	// Using the portal unless another chapter is named.
	const PAGES: Record<string, Help> = {
		'/portal': { title: 'Dashboard', intro: 'What is waiting on you, your hours and what is coming up.', sections: ['The dashboard', 'Calendars'] },
		'/portal/events': {
			title: 'Events', intro: 'Everything on the MAIA calendars you can see: talks, socials, member meetings and AISF sessions.',
			notes: ['Speaker events and socials link to their Luma or Partiful page to RSVP.', 'Member meetings take registration here: pick a section, in the office or on campus. Past the seats, you join the waiting list in order.', 'Check in when you arrive. Your attendance and your member meeting count come from check-ins.']
		},
		'/portal/attendance': { title: 'Your attendance', intro: 'The events and AISF sessions you were checked in to.' },
		'/portal/forum': { title: 'Forum', intro: 'Articles members want to talk about, with discussion on the text itself. Polls anyone can ask, each open to a role and up. Yes-or-no forecasting questions about AI and MAIA, scored against everyone else when they resolve.', sections: ['The forum', 'Forecasting'] },
		'/portal/forum/[id]': { title: 'A forum post', intro: 'Select a passage to react to it or add a margin note. Comments are below the post.', sections: ['The forum'] },
		'/portal/projects': { title: 'Projects', intro: 'What MAIA is working on. Join one, propose one, and see the hours everyone has logged. You log your own hours on each project, except AISF facilitation, which the MAIA portal counts for you.', chapter: 'projects', sections: ['Joining a project', 'Running a project'] },
		'/portal/projects/[id]': { title: 'A project', intro: 'The project’s people, its activity log and its pages. People on it log what they did and the hours it took. For AISF facilitation, the MAIA portal adds three hours for every session run.', chapter: 'projects', sections: ['Working on a project'] },
		'/portal/meetings': {
			title: 'Member meetings', intro: 'Discussion meetings for members, and how many you have been to this month.',
			notes: ['Active members aim for two a month. The count comes from check-ins.', 'Each meeting has a lead who is loosely in charge of the discussion. The Member meetings project says who leads and how readings are chosen.'],
			more: '/portal/handbook/#meetings'
		},
		'/portal/people': { title: 'Community', intro: 'The directory: everyone in MAIA this term, their roles and titles, and who is active.', notes: ['Click a name anywhere in the MAIA portal to open their profile.'], sections: ['Meetups'] },
		'/portal/meet': { title: 'Meetups', intro: 'Getting to know people: one-on-ones, weekly pairs, group dinners and Bigs and Littles.', sections: ['Meetups'] },
		'/portal/meet/availability': { title: 'When you can meet', intro: 'Mark the times you are usually free. Pairings and dinners are scheduled from them.', sections: ['Meetups'] },
		'/portal/aisf': { title: 'AI Safety Fundamentals', intro: 'The fellowship: cohorts, sessions, attendance and readings.', sections: ['Taking attendance (facilitators)', 'Missing a session (facilitators)'] },
		'/portal/membership': { title: 'Applications', intro: 'Membership applications and the spring check-in, for exec to review.', sections: ['Reviewing member applications'] },
		'/portal/forms/spring-check-in': { title: 'Spring check-in', intro: 'Asked of every active member at the start of spring term. Not open to members yet.' },
		'/portal/applications': { title: 'Application review', intro: 'This term’s AISF applications, with each director’s stance, the AI reviews and scores.' },
		'/portal/account': { title: 'Account', intro: 'Your status, role, details and notification settings. The other tabs have links to the handbook and forms, appreciation and your record by term.', sections: ['Your account'] },
		'/portal/forms/reimbursement': {
			title: 'Reimbursement', intro: 'For money you spent for MAIA.',
			notes: ['Send it within 30 days of the expense. Approved requests are paid within 30 days.', 'Receipts need the date, the vendor, what was bought, the total and how it was paid.', 'Put related expenses in one request, such as the rides to and from an event. Send the rest separately.', 'For a bank transfer, our bank, Mercury, emails you to enter your account details.'],
			more: '/portal/handbook/#travel/reimbursements'
		},
		'/portal/forms/travel': {
			title: 'Conference travel', intro: 'For MAIA funding to attend an AI safety conference.',
			notes: ['Ask before you book. Rough dates and costs are fine.', 'If you can’t pay upfront, MAIA may be able to give you a card for booking.'],
			more: '/portal/handbook/#travel/conference-travel'
		},
		'/portal/forms/compute': {
			title: 'Compute', intro: 'GPUs and API credits for AI safety research, paid for by CBAI.',
			notes: ['Name a RunPod instance LastNameFirstName_Month_Day_Description, such as BeaverTim_Oct_1_AlignmentExp. Others are deleted.', 'Don’t keep an instance for more than a month. Storage costs money even when it is idle, and access ends on the date you give.', 'Research that used more than $1,000 credits CBAI.'],
			more: '/portal/handbook/#travel/compute'
		},
		'/portal/checks': { title: 'Checks', intro: 'Whether everything the MAIA portal relies on is connected: handbook docs and Slack channels. Exec only.' },
		'/portal/handbook': { title: 'Handbook', intro: 'MAIA’s member handbook, in four documents. Its text is refreshed from their Google Docs.' }
	};

	const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
	// Each form has its own words, though they share a route.
	$: help = PAGES[($page.route.id ?? '').replace(/\/$/, '')] ?? PAGES[$page.url.pathname.replace(/\/$/, '')];
	$: chapter = help?.chapter ?? 'using';
	$: source = HANDBOOK.find(doc => doc.id === chapter);
	$: found = (help?.sections ?? []).map(heading => source?.sections.find(s => s.heading === heading)).filter(Boolean) as NonNullable<typeof source>['sections'];
	$: points = [...(help?.notes ?? []), ...found.flatMap(s => s.items ?? s.text ?? [])].slice(0, 5);
	$: more = help?.more ?? (found.length ? `/portal/handbook/#${chapter}/${slug(found[0].heading)}` : `/portal/handbook/#${chapter}`);

	let open = false;
	let root: HTMLElement;
	// After a long title on a phone the panel moves left, so all of it is on screen.
	function fit(panel: HTMLElement) {
		const over = root.getBoundingClientRect().left - 10 + panel.offsetWidth + 16 - document.documentElement.clientWidth;
		if (over > 0) panel.style.left = `${-10 - over}px`;
	}
	const outside = (event: MouseEvent) => open && !root.contains(event.target as Node) && (open = false);
</script>

<svelte:window on:click={outside} on:keydown={event => event.key === 'Escape' && (open = false)} />

{#if help}
	<span class="p-help" bind:this={root}>
		<button type="button" class="q" aria-expanded={open} aria-label="What is this page?" on:click|stopPropagation={() => (open = !open)}>?</button>
		{#if open}
			<div class="p-pop panel" role="dialog" aria-label="About {help.title}" use:fit transition:fade={{ duration: 140 }}>
				<strong>{help.title}</strong>
				<p>{help.intro}</p>
				{#if points.length}<ul>{#each points as point}<li>{point}</li>{/each}</ul>{/if}
				<a href={more} on:click={() => (open = false)}>More in the handbook <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
			</div>
		{/if}
	</span>
{/if}

<style>
	/* Sits inside an h1, so it sets its own type rather than inheriting the title's. */
	.p-help {
		position: relative; display: inline-flex; vertical-align: middle; margin-left: 10px;
		font-family: var(--p-body-font, inherit); font-size: 13px; font-weight: 400; line-height: 1.45; letter-spacing: 0; text-transform: none;
	}
	.q {
		width: 20px; height: 20px; border-radius: 50%; display: inline-grid; place-items: center; font-size: 12px; font-weight: 650; line-height: 1;
		color: var(--maia-muted); border: 1px solid color-mix(in srgb, var(--maia-muted) 70%, transparent); background: transparent;
		transition: color 160ms ease, border-color 160ms ease, background-color 160ms ease;
	}
	.q:hover, .q[aria-expanded='true'] { color: var(--maia-accent); border-color: var(--maia-accent); background: color-mix(in srgb, var(--maia-accent) 10%, transparent); }
	.panel {
		position: absolute; z-index: 65; top: calc(100% + 8px); left: -10px; width: min(340px, calc(100vw - 32px)); padding: 14px 16px 12px;
		color: var(--maia-ink); text-align: left; white-space: normal;
	}
	strong { display: block; font-size: 14px; font-weight: 650; margin-bottom: 4px; }
	p { margin: 0 0 8px; color: var(--maia-ink); }
	ul { margin: 0 0 10px; padding-left: 18px; list-style: disc; color: var(--maia-muted); }
	li { margin-bottom: 4px; }
	a { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600; color: var(--maia-accent); text-decoration: none; }
	a i { font-size: 10px; }
	a:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
