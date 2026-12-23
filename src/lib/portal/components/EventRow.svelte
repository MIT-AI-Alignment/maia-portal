<script lang="ts">
	import type { PortalEvent } from '../model';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Who from './Who.svelte';
	import TopicPill from './TopicPill.svelte';
	import Avatar from './Avatar.svelte';
	import { goingTo } from '../home';
	import { db, me, peopleById, registerSection, toggleRsvp } from '../store';
	import { canEditEvent, photoFolder, rsvpHost, seats, sectionPlace, signupOf, takesPhotos } from '../events';
	import { can } from '../model';
	import { attendanceHref } from '../attendanceNow';
	import { deleteMeeting } from '../deleteMeeting';
	import { editing } from '../eventEdit';
	import FeedbackBox from './FeedbackBox.svelte';
	import { takesComments } from '../feedback';
	import { day, dayNumber, monthShort, placeName, time } from '../format';
	import { AUDIENCE_LABEL } from '../schedule';

	export let event: PortalEvent;
	/** Left column: the date (lists spanning days) or the start time (lists already grouped by day). */
	export let lead: 'date' | 'time' | 'none' = 'date';
	/** False where the title is already shown above the row, as on the home page's ticket. */
	export let titled = true;
	/** Leaves out the description and reading list, as on the home page's timeline. */
	export let compact = false;
	/** Home: the title is plain text (the RSVP button links out) and where to RSVP and who it is for are small chips. */
	export let chips = false;
	/** Photos of who is going, under the details. */
	export let faces = false;
	/** False where the time and place are already shown above the row. */
	export let detailed = true;
	/** False where the list holds sessions that are not the reader's own, as on the Operations page. */
	export let own = true;
	/** Offers the event's feedback under its details. `opened`: they start open and the row is scrolled to. */
	export let comments = false;
	export let opened = false;

	$: past = (event.end ?? event.start) < new Date().toISOString();
	$: going = !!$me && ($db.rsvps[event.id] ?? []).includes($me.id);
	$: attended = !!$me && ($db.checkins[event.id] ?? []).includes($me.id);
	$: count = ($db.rsvps[event.id] ?? []).length;
	// A meeting with a sign-up link is signed up for there, so its places are only listed under the title.
	$: sections = event.source === 'portal' && !event.url ? event.sections ?? [] : [];
	$: places = event.sections?.length ? event.sections.map(sectionPlace).join(', ') : '';
	$: mine = $me ? signupOf(event, $me.id) : undefined;
	$: editable = !!$me && canEditEvent($db, $me, event);
	$: host = rsvpHost(event.url);
	// Organizers add photos of an event once it is over (Atlas reminds the ones who ran it).
	$: photos = past && !!$me && can($me.role, 'organizerEvents') && takesPhotos(event) ? photoFolder(event) : '';
	// Whoever takes attendance here (the host, the project's people, organizers, exec, or an AISF session's
	// facilitators) gets a Take attendance button beside the others, from an hour before it starts.
	$: take = $me ? attendanceHref($db, $me, event) : '';
	let open = false;
	$: talks = comments && takesComments(event);
	$: said = talks ? $db.feedback.filter(item => item.eventId === event.id).length : 0;
	let talking = opened;
	const reveal = (row: HTMLElement) => { if (opened) row.scrollIntoView({ block: 'center' }); };
	$: start = time(event.start);
	$: hours = event.source === 'updates' ? 'by midnight' : start ? start + (event.end ? '–' + time(event.end) : '') : 'All day';
	$: details = [
		lead === 'date' ? `${day(event.start).split(',')[0]} ${hours}` : chips ? hours : event.end && start ? `until ${time(event.end)}` : '',
		placeName(event.location) || places,
		!chips && event.audience !== 'everyone' && event.source !== 'aisf' ? AUDIENCE_LABEL[event.audience] : ''
	].filter(Boolean);
	$: comers = faces && !past ? goingTo($db, event) : [];
	$: tags = chips ? [host, event.audience !== 'everyone' && event.source !== 'aisf' ? AUDIENCE_LABEL[event.audience] : ''].filter(Boolean) : [];
</script>

<div class="fit" use:reveal><div class="event" class:past class:bare={lead === 'none'} class:chips>
	{#if lead === 'none'}{:else if lead === 'date'}
		<div class="lead date" aria-hidden="true"><span>{monthShort(event.start)}</span><strong class="p-num">{dayNumber(event.start)}</strong></div>
	{:else}
		<div class="lead p-num">{start || 'All day'}</div>
	{/if}
	<div class="body">
		{#if titled}<div class="title">
			{#if event.url && !chips}<a class="lit" href={event.url} target={event.url.startsWith('/') ? null : '_blank'} rel="noopener">{event.title}</a>{:else}{event.title}{/if}
		</div>{/if}
		{#if detailed}<div class="p-small p-muted" title={placeName(event.location) === (event.location ?? '') ? undefined : event.location}>{details.join(', ')}{#each tags as tag}<span class="chip">{tag}</span>{/each}</div>{/if}
		{#if event.topics?.length}<div class="topics">{#each event.topics as topic (topic)}<TopicPill {topic} />{/each}</div>{/if}
		{#if comers.length}
			<div class="faces" title={comers.map(id => $peopleById.get(id)?.name ?? '').filter(Boolean).join('\n')}>
				{#each comers.slice(0, 8) as id (id)}<Avatar small {id} name={$peopleById.get(id)?.name ?? ''} />{/each}
				<span class="p-small p-muted">{comers.length} going</span>
			</div>
		{/if}
		{#if event.description && !compact}<div class="p-small description p-clamp">{event.description}</div>{/if}
		{#if event.readings?.length && !compact}
			<ol class="p-small readings" aria-label="Reading list">
				{#each event.readings as item}<li class="p-cut">{#if item.url}<a class="lit" href={item.url} target="_blank" rel="noopener">{item.title}</a>{:else}{item.title}{/if}</li>{/each}
			</ol>
		{/if}
		{#if photos || talks}<div class="p-small under">
			{#if talks}<button type="button" class="lit said" aria-expanded={talking} title="{said ? 'Read the feedback or add yours' : 'Leave feedback on this event'}" on:click={() => (talking = !talking)}><i class="fa-regular fa-comment" aria-hidden="true"></i>{said ? `Feedback (${said})` : 'Feedback'}</button>{/if}
			{#if photos}<a class="lit" href={photos} target="_blank" rel="noopener" title="Opens the photo folder in MAIA’s drive. Make a folder with the event’s name and date, and put the photos in it.">Add photos</a>{/if}
		</div>{/if}
	</div>
	{#if event.source === 'portal'}
		<div class="side" class:stack={past && take}>
		{#if editable}<button type="button" class="pen" aria-label="Edit {event.title}" title="Edit this event’s details" on:click={() => editing.set(event)}><i class="fa-solid fa-pen" aria-hidden="true"></i></button>{#if event.kind === 'meeting'}<button type="button" class="pen bin" aria-label="Delete {event.title}" title="Delete this meeting. You are asked to confirm." on:click={() => deleteMeeting(event)}><i class="fa-solid fa-trash" aria-hidden="true"></i></button>{/if}{/if}
		{#if sections.length}
			<span class="p-small state" class:p-ok={mine && !mine.waiting} class:p-muted={!mine || !!mine.waiting}>{mine ? (mine.waiting ? `Waiting, ${mine.section.name}` : mine.section.name) : ''}</span>
			{#if !past}<button type="button" class="p-btn small" class:primary={!mine} aria-expanded={open} title="See the sections and register for one" on:click={() => (open = !open)}>{mine ? 'Change' : 'Register'}</button>{/if}
		{:else if event.url && !past}
			<a class="p-btn small" href={event.url} target="_blank" rel="noopener" title="Opens the event’s {host || 'RSVP'} page">RSVP{host ? ` on ${host}` : ''}</a>
		{:else if past}
			<span class="p-small state" class:p-ok={attended} class:p-muted={!attended}>{attended ? 'Attended' : 'Not checked in'}</span>
		{:else}
			<button type="button" class="p-btn small" class:on={going} aria-pressed={going} on:click={() => toggleRsvp(event.id)} title="Say whether you are going. {count} going so far.">
				{#if going}<i class="fa-solid fa-check" aria-hidden="true"></i>{/if}
				{going ? 'Going' : 'RSVP'}
			</button>
		{/if}
		{#if take}<a class="p-btn small take" class:primary={!past} href={take} title="Scan people's QR codes or check them in by name"><i class="fa-solid fa-qrcode" aria-hidden="true"></i>Take attendance</a>{/if}
		</div>
	{:else if take}
		<div class="side"><a class="p-btn small take" class:primary={!past} href={take} title="Scan people's QR codes or mark them by hand"><i class="fa-solid fa-qrcode" aria-hidden="true"></i>Take attendance</a></div>
	{:else if event.source === 'aisf' && own}
		<span class="p-small p-muted state">Your cohort</span>
	{/if}
	{#if sections.length && open && !past}
		<ul class="sections" transition:slide={{ duration: 220, easing: cubicOut }}>
			{#each sections as section (section.id)}
				{@const list = seats(event, section)}
				{@const here = mine?.section.id === section.id}
				<li class:here>
					<span class="name"><strong>{section.name}</strong><span class="p-small p-muted">{sectionPlace(section)}</span></span>
					<span class="p-small who">{#each list.in as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}{#if list.waiting.length}<span class="p-muted">{list.in.length ? ', ' : ''}{list.waiting.length} waiting</span>{/if}</span>
					<span class="p-small p-num p-muted count" title="Seats taken">{list.in.length}{section.capacity ? ` of ${section.capacity}` : ''}</span>
					{#if !past}
						{#if here}
							<button type="button" class="p-btn small" title="Give up your place in this section" on:click={() => registerSection(event.id, null)}>Leave</button>
						{:else}
							<button type="button" class="p-btn small" class:primary={!mine} title={section.capacity && list.in.length >= section.capacity ? 'This section is full. You join its waiting list.' : mine ? 'Move your registration to this section' : 'Register for this section'} on:click={() => registerSection(event.id, section.id)}>{section.capacity && list.in.length >= section.capacity ? 'Join waiting list' : mine ? 'Move here' : 'Register'}</button>
						{/if}
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if talks && talking && $me}
		<div class="talk" transition:slide={{ duration: 220, easing: cubicOut }}><FeedbackBox about={{ event }} person={$me} /></div>
	{/if}
</div></div>

<style>
	.topics { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 5px; }
	.faces { display: flex; align-items: center; gap: 3px; margin-top: 6px; flex-wrap: wrap; }
	.faces .p-small { margin-left: 6px; }
	.chip { display: inline-block; margin-left: 8px; padding: 1px 7px; border-radius: 4px; font-size: 11.5px; line-height: 1.5; color: var(--maia-ink); background: color-mix(in srgb, var(--maia-accent) 22%, transparent); vertical-align: 1px; }
	.event { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 12px; align-items: start; }
	.event.bare { grid-template-columns: minmax(0, 1fr) auto; }
	.event.bare .sections { grid-column: 1 / -1; }
	.lead { font-size: 12.5px; color: var(--maia-muted); padding-top: 2px; white-space: nowrap; }
	.date { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.15; padding-top: 0; }
	.date span { font-size: 12px; }
	.date strong { font-size: 18px; font-weight: 600; color: var(--maia-ink); }
	.title { font-weight: 600; }
	/* Links in a row are plain accent words, with no underline or link mark, that light up under the pointer. */
	.lit { color: var(--maia-accent); text-decoration: none; transition: color 180ms ease, text-shadow 180ms ease; }
	.lit:is(:hover, :focus-visible) {
		color: color-mix(in srgb, var(--maia-accent) 70%, var(--maia-ink));
		text-shadow: 0 0 14px color-mix(in srgb, var(--maia-accent) 85%, transparent), 0 0 4px color-mix(in srgb, var(--maia-accent) 45%, transparent);
	}
	.under { display: flex; gap: 14px; margin-top: 4px; }
	.said { display: inline-flex; align-items: center; gap: 5px; }
	.said i { font-size: 11px; }
	.talk { max-width: 640px; grid-column: 2 / -1; padding: 6px 0 4px; }
	.bare .talk { grid-column: 1 / -1; }
	.description { margin-top: 2px; }
	.readings li { display: list-item; }
	.readings { margin: 4px 0 0; padding-left: 18px; list-style: decimal; display: flex; flex-direction: column; gap: 2px; }
	.state { white-space: nowrap; padding-top: 2px; }
	.side { display: flex; align-items: center; gap: 8px; }
	/* After the event: whether you came goes under the button, leaving the details their width. */
	@container (min-width: 481px) {
		.stack { display: grid; grid-template-columns: repeat(3, auto); gap: 2px 0; justify-items: end; }
		.stack .take { grid-column: 3; }
		.stack .state { grid-area: 2 / 1 / 3 / 4; }
	}
	.take i { margin-right: 2px; }
	.pen { width: 26px; height: 26px; border-radius: 6px; font-size: 12px; color: var(--maia-muted); opacity: 0; transition: opacity 140ms ease, background-color 140ms ease, color 140ms ease; }
	.event:hover .pen, .pen:focus-visible { opacity: 1; }
	.pen:hover { background: var(--p-hover); color: var(--maia-ink); }
	.bin { margin-left: -6px; }
	.bin:hover { color: var(--p-bad); }
	@media (hover: none) { .pen { opacity: 1; } }
	/* A meeting's sections open under it: who is in each, and how full it is. */
	.sections { grid-column: 2 / -1; list-style: none; margin: 4px 0 2px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.sections li { display: grid; grid-template-columns: 170px minmax(0, 1fr) auto auto; gap: 12px; align-items: center; padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, var(--maia-ink) 4%, transparent); border: 1px solid transparent; transition: border-color 180ms ease, background-color 180ms ease; }
	.sections li.here { border-color: color-mix(in srgb, var(--maia-accent) 55%, transparent); background: color-mix(in srgb, var(--maia-accent) 9%, transparent); }
	.name { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }
	.name strong { font-weight: 600; }
	.who { min-width: 0; }
	.count { white-space: nowrap; }
	@media (max-width: 700px) { .talk { grid-column: 1 / -1; } .sections { grid-column: 1 / -1; } .sections li { grid-template-columns: minmax(0, 1fr) auto; } .who { grid-column: 1 / -1; order: 3; } }
	/* The same on a narrow card, whatever the size of the screen. */
	@container (max-width: 480px) { .sections li { grid-template-columns: minmax(0, 1fr) auto; } .sections .name { grid-column: 1 / -1; } .sections .who { grid-column: 1 / -1; } }
	/* In a narrow box (a phone, home's side column) the RSVP or check-in goes under the details,
	   so the title and details get the full width. */
	.fit { container-type: inline-size; }
	@container (max-width: 480px) { .event { grid-template-columns: 44px minmax(0, 1fr); row-gap: 6px; } .event > .side, .event > .state { grid-column: 2; justify-self: start; } .side .pen { order: 2; } .event.bare:not(.chips) { grid-template-columns: minmax(0, 1fr); } .event.bare:not(.chips) > .side, .event.bare:not(.chips) > .state { grid-column: 1; } .event.chips > .side, .event.chips > .state { grid-column: 2; justify-self: end; } }
	/* Home's list keeps the button beside the title until the row is phone-narrow. */
	@container (max-width: 340px) { .event.bare.chips { grid-template-columns: minmax(0, 1fr); } .event.bare.chips > .side, .event.bare.chips > .state { grid-column: 1; justify-self: start; } }
	.past .date strong { color: var(--maia-muted); }
	.event :global(.p-btn) { margin-top: 1px; }
</style>
