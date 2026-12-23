<script lang="ts">
	// The small ? beside a page's title. It opens a panel saying what the page is for, with a
	// link to the handbook document that covers it. The page is worked out from the route.
	import { page } from '$app/stores';
	import { fade } from 'svelte/transition';
	import { BOOKS, docUrl } from '$lib/portal/handbook';

	/** Names the entry to show where one route shows different people different things. */
	export let route: string | undefined = undefined;

	type Help = { title: string; intro: string; notes?: string[]; book: string };
	const PAGES: Record<string, Help> = {
		'/portal': { title: 'Home', intro: 'What is waiting on you, your next events, and what happened at MAIA lately. A 1 marks anything you have not checked yet; it stays listed until it is done.', book: 'logistics' },
		'/portal/events': {
			title: 'Events', intro: 'Everything on the MAIA calendars you can see: talks, socials, member meetings and AISF sessions.',
			notes: ['Week, Month and All on the calendar set how much is listed. Go back or forward for another week or month, or pick a day to see only that day.', 'Speaker events and socials link to their Luma or Partiful page to RSVP.', 'Member meetings take registration here: pick a section, in the office or on campus. Past the seats, you join the waiting list in order.', 'Check in when you arrive. Your attendance and your member meeting count come from check-ins.'],
			book: 'programs'
		},
		'/portal/attendance': { title: 'Your attendance', intro: 'The events and AISF sessions you were checked in to.', book: 'programs' },
		'/portal/forum': { title: 'Forum', intro: 'Articles members want to talk about, with discussion on the text itself. Polls anyone can ask, for everyone, fellows or organizers. Forecasts: a set about the year that everyone answers in full, and yes-or-no questions members ask.', book: 'logistics' },
		forecasts: { title: 'Forecasts', intro: 'Questions about the year ahead. Everyone answers all of them by the same day, and points come in as the answers are known.', book: 'logistics' },
		'/portal/forum/[id]': { title: 'A forum post', intro: 'Select a passage to react to it or add a margin note. Comments are below the post.', book: 'logistics' },
		'/portal/projects': { title: 'Projects', intro: 'What MAIA is working on. Anyone can help with a project. People on one log their hours there, except on AISF facilitation, which the portal counts for them.', book: 'programs' },
		'/portal/projects/[id]': { title: 'A project', intro: 'The project’s people, its activity log and its pages. People on it log what they did and the hours it took. For AISF facilitation, the MAIA portal adds three hours for every session run.', book: 'programs' },
		'/portal/meetings': { title: 'Member Meetings', intro: 'Discussion meetings for members, and how many you have been to this month.', book: 'programs' },
		'/portal/people': { title: 'Community', intro: 'The directory: everyone in MAIA this term, their roles and titles, and who is active, an affiliate or an alum.', notes: ['Click a name anywhere in the MAIA portal to open their profile.'], book: 'roles' },
		'/portal/meet': { title: 'Meetups', intro: 'Getting to know people: one-on-ones, weekly pairs, group dinners and Bigs and Littles.', book: 'logistics' },
		'/portal/meet/availability': { title: 'When you can meet', intro: 'Mark the times you are usually free. Pairings and dinners are scheduled from them.', book: 'logistics' },
		'/portal/aisf': { title: 'AI Safety Fundamentals', intro: 'The fellowship: cohorts, sessions, attendance and readings.', book: 'programs' },
		'/portal/membership': { title: 'Applications', intro: 'Membership applications and the spring check-in, for exec to review.', book: 'roles' },
		'/portal/forms/spring-check-in': { title: 'Spring check-in', intro: 'Asked of every member at the start of spring term, and of past members who are now affiliates. Answering that you are staying makes an affiliate a member again. Not open to members yet.', book: 'roles' },
		'/portal/applications': { title: 'Application review', intro: 'This term’s AISF applications, with each director’s stance, the AI reviews and scores.', book: 'programs' },
		'/portal/account': { title: 'Account', intro: 'Your status, role, details and notification settings. The handbook link at the top opens its Drive folder. The other tabs have forms, appreciation and your record by term.', book: 'logistics' },
		'/portal/forms/reimbursement': { title: 'Reimbursement', intro: 'For money you spent for MAIA.', book: 'logistics' },
		'/portal/forms/organizing': { title: 'Help with MAIA', intro: 'Sending this starts a conversation between you and exec, on Slack or by email.', book: 'roles' },
		'/portal/forms/travel': { title: 'Conference travel', intro: 'For MAIA funding to attend an AI safety conference.', book: 'logistics' },
		'/portal/forms/compute': { title: 'Compute', intro: 'GPUs and API credits for AI safety research, paid for by CBAI.', book: 'logistics' },
		'/portal/checks': { title: 'Checks', intro: 'Whether everything the MAIA portal relies on is connected. Exec only.', book: 'logistics' }
	};

	// Each form has its own words, though they share a route.
	$: help = PAGES[route ?? ''] ?? PAGES[($page.route.id ?? '').replace(/\/$/, '')] ?? PAGES[$page.url.pathname.replace(/\/$/, '')];
	$: book = BOOKS.find(item => item.id === help?.book);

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
				{#if help.notes?.length}<ul>{#each help.notes as note}<li>{note}</li>{/each}</ul>{/if}
				{#if book}<a href={docUrl(book.doc)} target="_blank" rel="noopener" on:click={() => (open = false)}>{book.title} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>{/if}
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
