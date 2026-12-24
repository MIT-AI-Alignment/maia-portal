<script lang="ts">
	// What a profile card says about someone: who they are, what they do at MAIA, their bio.
	// The same body is shown in the side panel when a name is clicked (ProfileCard) and when it is hovered (HoverCard).
	import { graduates, yearLabel } from '$lib/portal/studies';
	import { majorLabel } from '$lib/portal/courses';
	import { page } from '$app/stores';
	import { db, me } from '../store';
	import { ago, day, oneLine, shortDay, time } from '../format';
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
	$: roles = roleLine($db, person);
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
{#if person.bio}
	<p class="bio">{oneLine(person.bio)}</p>
	{#if person.bioAt}<p class="written">Bio updated {shortDay(person.bioAt)}</p>{/if}
{/if}
<dl class="p-small">
	{#if leads.length}<div><dt>Leads</dt><dd>{#each leads as project, i}{i ? ', ' : ''}{#if insider($me)}<a class="p-link" href="/portal/projects/{project.id}/">{project.name}</a>{:else}{project.name}{/if}{/each}</dd></div>{/if}
	{#if roles.length}<div><dt>Roles</dt><dd><ul class="past">{#each roles as item}<li>{item.what}{#if item.when}{' '}<span class="p-muted">{item.when}</span>{/if}</li>{/each}</ul></dd></div>{/if}
	{#if counted}<div><dt>Meetings</dt><dd class="p-{month.met ? 'ok' : month.behind ? 'warn' : 'muted'}">{month.attended} of {MEETINGS_PER_MONTH} this month</dd></div>{/if}
	{#if person.email}<div><dt>Email</dt><dd><a class="mail" href="mailto:{person.email}">{person.email}</a></dd></div>{/if}
	{#if phone}<div><dt>Phone</dt><dd><a class="mail" href="tel:{phone.replace(/[^0-9+]/g, '')}">{phone}</a></dd></div>{/if}
	{#if seen && hover}<div><dt>Last login</dt><dd>{seen[person.id] ? ago(seen[person.id]) : 'Never'}</dd></div>{/if}
</dl>
{#if $me && !hover}
	<div class="foot">
		{#if person.id !== $me.id}<a class="p-btn small" href="/portal/account/?tab=appreciation&to={person.id}" title="Send {person.name.split(' ')[0]} a note of thanks for their work">Send thanks</a>
		{:else}
			<a class="p-btn small" href="/portal/account/?tab=history" title="See your programs, projects and events">History</a>
			<a class="p-btn small" href="/portal/account/" title="Change your bio, year, course and contact details">Edit profile</a>
		{/if}
	</div>
{/if}
{#if can($me?.role, 'approvals') && !hover}
	<section class="exec">
		<h3>Exec only</h3>
		<ExecNotes {person} />
		{#if seen}<p class="p-small"><span class="p-muted">Last login</span> {#if seen[person.id]}<span title="{day(seen[person.id])}, {time(seen[person.id])}">{ago(seen[person.id])}</span>{:else}<span class="p-muted">never</span>{/if}</p>{/if}
		<FullHistory {person} />
	</section>
{/if}
{#if $me && person.id !== $me.id && !hover}<Together {person} />{/if}

<style>
	.head { display: flex; align-items: center; gap: 10px; }
	.head > :global(.p-avatar) { width: 36px; height: 36px; font-size: 13px; }
	.head > div { flex: 1; min-width: 0; }
	.bio { margin: 10px 0 0; font-size: 14px; }
	.written { margin: 3px 0 0; font-size: 12.5px; color: var(--maia-muted); }
	dl { margin: 12px 0 0; display: grid; gap: 6px; }
	dl:empty { display: none; }
	dl > div { display: grid; grid-template-columns: 68px minmax(0, 1fr); gap: 10px; }
	dt { color: var(--maia-muted); }
	dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
	/* Roles run on in one line with a thin rule between them, and wrap only where the card is too narrow. The rule before
	   the first on a line falls outside the list, which hides it. */
	.past { display: flex; flex-wrap: wrap; list-style: none; margin: 0; padding: 0; overflow: hidden; }
	.past li { position: relative; left: -7px; margin-right: 6px; padding-left: 7px; }
	.past li::before { content: ''; position: absolute; left: 0; top: 0.3em; bottom: 0.3em; border-left: 1px solid color-mix(in srgb, var(--maia-muted) 55%, transparent); }
	.mail { color: inherit; }
	.mail:hover { color: var(--maia-accent); }
	.foot { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
	.exec { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--maia-border); }
	h3 { margin: 0; font-size: 13px; }
	.exec p { margin: 8px 0 0; }
</style>
