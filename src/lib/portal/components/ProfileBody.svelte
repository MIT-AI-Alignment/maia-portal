<script lang="ts">
	// What a profile card says about someone: who they are, what they do at MAIA, their bio.
	// The same body is shown in the side panel when a name is clicked (ProfileCard) and when it is hovered (HoverCard).
	import { graduates, yearLabel } from '$lib/portal/studies';
	import { majorLabel } from '$lib/portal/courses';
	import { page } from '$app/stores';
	import { db, me } from '../store';
	import { ago, day, oneLine, time } from '../format';
	import { roleLine } from '../history';
	import { can, standing, type Person } from '../model';
	import { MEETINGS_PER_MONTH, lastMonths, monthRecord } from '../meetings';
	import { insider } from '../opening';
	import Avatar from './Avatar.svelte';
	import RoleTag from './RoleTag.svelte';
	import ExecNotes from './ExecNotes.svelte';
	import FullHistory from './FullHistory.svelte';
	import Together from './Together.svelte';

	export let person: Person;
	/** Shown on hover: the full history, which is read when asked for, stays on the clicked card. */
	export let hover = false;
	// Check-ins go to the person and to organizers, so the meeting count shows only to them.
	$: counted = person.role === 'member' && standing(person) === 'active' && (person.id === $me?.id || can($me?.role, 'register'));
	$: month = monthRecord($db, person.id, lastMonths(1)[0]);
	// Which projects someone leads is shown to organizers and exec only.
	// When they last opened the portal: sent to exec only.
	$: seen = ($page.data.portal as { lastSeen?: Record<string, string> } | null)?.lastSeen;
	$: leads = can($me?.role, 'register') ? $db.projects.filter(p => p.status === 'active' && p.leadIds.includes(person.id)) : [];
	// Phone numbers are sent to organizers and exec only, and left off the cards opened in Community.
	$: community = /^\/portal\/(people|meet)\//.test($page.url.pathname);
	$: phone = !community && can($me?.role, 'register') ? person.phone : undefined;
</script>

<div class="head">
	<Avatar id={person.id} name={person.name} />
	<div>
		<strong>{person.name}</strong>
		{#if person.titles?.length}<div class="p-small">{person.titles.join(', ')}</div>{/if}
		<div class="p-small p-muted">{[yearLabel(person.year), majorLabel(person.course)].filter(Boolean).join(', ')}</div>
		{#if yearLabel(person.year) && graduates(person)}<div class="p-small p-muted">Expected {graduates(person)}</div>{/if}
	</div>
	<RoleTag role={person.role} standing={standing(person)} />
</div>
{#if person.bio}<p class="bio">{oneLine(person.bio)}</p>{/if}
{#if can($me?.role, 'approvals') && !hover}<ExecNotes {person} />{/if}
{#if leads.length}
	<p class="p-small"><span class="p-muted">Leads</span> {#each leads as project, i}{i ? ', ' : ''}{#if insider($me)}<a class="p-link" href="/portal/projects/{project.id}/">{project.name}</a>{:else}{project.name}{/if}{/each}</p>
{/if}
{#if counted}<p class="p-small"><span class="p-muted">Member meetings</span> <span class="p-{month.met ? 'ok' : month.behind ? 'warn' : 'muted'}">{month.attended} of {MEETINGS_PER_MONTH} this month</span></p>{/if}
<ul class="p-small past">
	{#each roleLine($db, person) as item}<li>{item.what}{#if item.when}{' '}<span class="p-muted">{item.when}</span>{/if}</li>{/each}
</ul>
{#if seen}<p class="p-small"><span class="p-muted">Last login</span> {#if seen[person.id]}<span title="{day(seen[person.id])}, {time(seen[person.id])}">{ago(seen[person.id])}</span>{:else}<span class="p-muted">never</span>{/if}</p>{/if}
{#if can($me?.role, 'approvals') && !hover}<FullHistory {person} />{/if}
<div class="foot">
	{#if person.email || phone}
		<span class="reach">
			{#if person.email}<a class="mail" href="mailto:{person.email}">{person.email}</a>{/if}
			{#if phone}<a class="mail" href="tel:{phone.replace(/[^0-9+]/g, '')}">{phone}</a>{/if}
		</span>
	{/if}
	{#if $me && person.id !== $me.id}<a class="p-btn small" href="/portal/account/?tab=appreciation&to={person.id}" title="Send {person.name.split(' ')[0]} a note of thanks for their work">Send thanks</a>{/if}
	{#if person.id === $me?.id}
		<a class="p-btn small" href="/portal/account/?tab=history" title="See the programs and events you took part in">History</a>
		<a class="p-btn small" href="/portal/account/" title="Change your bio, year, course and contact details">Edit profile</a>
	{/if}
</div>
{#if $me && person.id !== $me.id && !hover}<Together {person} />{/if}

<style>
	.head { display: flex; align-items: flex-start; gap: 10px; }
	.head > :global(.p-avatar) { width: 36px; height: 36px; font-size: 13px; }
	.head > div { flex: 1; min-width: 0; }
	.bio { margin: 10px 0 0; font-size: 14px; }
	p.p-small { margin: 10px 0 0; }
	/* Roles run on in one line with a thin rule between them, and wrap only where the card is too narrow. The rule before
	   the first on a line falls outside the list, which hides it. */
	.past { display: flex; flex-wrap: wrap; gap: 4px 0; list-style: none; margin: 10px 0 0; padding: 0; overflow: hidden; font-size: 12.5px; line-height: 1.3; }
	.past:empty { display: none; }
	.past li { position: relative; left: -7px; margin-right: 6px; padding-left: 6px; border-left: 1px solid color-mix(in srgb, var(--maia-muted) 55%, transparent); }
	.foot { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
	.reach { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.mail { font-size: 12.5px; color: var(--maia-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.mail:hover { color: var(--maia-accent); }
</style>
