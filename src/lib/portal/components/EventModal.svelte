<script lang="ts">
	import DateField from './DateField.svelte';
	// Adding an event, or changing one. A member meeting takes registration here, split into
	// sections; anything else can carry a link to its Luma or Partiful page.
	// Adding a member meeting from its page, and changing one, opens the smaller MeetingBox.
	import { fade, scale, slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import MeetingBox from './MeetingBox.svelte';
	import MeetingSections, { newSection, type SectionDraft } from './MeetingSections.svelte';
	import Select from './Select.svelte';
	import { editing } from '../eventEdit';
	import { keepDraft, keptDraft } from '../drafts';
	import { overPage } from '../overPage';
	import { confirm } from '../confirm';
	import { db, me, removeEvent, saveEvent } from '../store';
	import { EVENT_KINDS, can, type EventKind } from '../model';
	import { ALL_MEMBERS, addsForAll, eventProjects, kindFor } from '../events';
	import { meetingsOpen } from '../opening';
	import { AUDIENCE_LABEL } from '../schedule';
	import { clock24, dayKey, easternIso } from '../format';

	$: old = $editing && $editing !== 'new' && $editing !== 'new-meeting' && 'id' in $editing ? $editing : null;
	$: planned = $editing && typeof $editing === 'object' && 'day' in $editing ? $editing : null;
	$: meeting = $editing === 'new-meeting' || old?.kind === 'meeting';
	$: session = $editing && typeof $editing === 'object' && 'session' in $editing ? $editing.session : '';
	$: chosen = projects.find(p => p.id === draft.projectId);
	$: projects = $me ? eventProjects($db, $me) : [];
	// Organizers and exec can also add an event for all members, listed first.
	$: forAll = !!$me && addsForAll($me);
	$: projectOptions = [...(forAll || draft.projectId === ALL_MEMBERS ? [{ value: ALL_MEMBERS, label: 'All members' }] : []), ...projects.map(p => ({ value: p.id, label: p.name }))];
	$: toAll = draft.projectId === ALL_MEMBERS;
	// Who an event for all members reaches: every member it is open to (the same rule as invites.ts).
	$: reach = $db.people.filter(p => can(p.role, 'memberEvents') && (draft.audience === 'organizers' ? can(p.role, 'organizerEvents') : draft.audience === 'exec' ? can(p.role, 'approvals') : true)).length;
	$: everyone = draft.audience === 'organizers' ? 'all organizers' : draft.audience === 'exec' ? 'all of exec' : 'all members';
	let draft = blank();
	let problem = '';
	let kindChosen = false;
	let shown: typeof $editing = null;
	// What was filled in and not saved is there when the same box opens again (drafts.ts). `start` is how it opens otherwise.
	let start = '';
	$: draftKey = old ? `event:${old.id}` : session ? `event:session:${session}` : planned ? `event:planned:${planned.title}` : 'event';
	$: was = old ? start : undefined;
	$: if ($editing && $editing === shown && !meeting) keepDraft(draftKey, JSON.stringify(draft) === start ? null : draft, { was });
	function blank() {
		return { title: '', projectId: '', kind: 'other' as EventKind, day: dayKey(new Date()), from: '18:00', to: '19:30', location: '', description: '', audience: 'members', url: '', reading: '', sections: [] as SectionDraft[], invite: false };
	}
	// Fill the form each time the dialog opens.
	$: if ($editing !== shown) {
		shown = $editing;
		typed = false;
		problem = '';
		kindChosen = !!old;
		if (old) {
			draft = {
				title: old.title, projectId: old.projectId ?? '', kind: old.kind ?? 'other', day: dayKey(old.start), from: clock24(old.start), to: old.end ? clock24(old.end) : '',
				location: old.location ?? '', description: old.description ?? '', audience: old.audience, url: old.url ?? '', reading: '',
				sections: (old.sections ?? []).map(item => ({ id: item.id, name: item.name, place: item.place, room: item.room ?? '', capacity: item.capacity ?? null })),
				invite: !!old.invite
			};
		} else if (session) {
			draft = { ...blank(), projectId: projects.some(p => p.id === session) ? session : projects[0]?.id ?? '', title: 'Session', invite: true };
			kindChosen = true;
		} else if ($editing) {
			draft = { ...blank(), projectId: projects[0]?.id ?? (forAll ? ALL_MEMBERS : '') };
			if (planned) draft = { ...draft, projectId: forAll ? ALL_MEMBERS : draft.projectId, title: planned.title, day: planned.day, audience: planned.audience ?? draft.audience };
			fit();
		}
		if ($editing && !meeting) {
			start = JSON.stringify(draft);
			draft = keptDraft(draftKey, draft, { was: old ? start : undefined });
			typed = JSON.stringify(draft) !== start;
			if (typed && draft.kind !== kindFor(projects.find(p => p.id === draft.projectId))) kindChosen = true;
		}
	}
	// A new event takes its kind from the project until someone picks a kind themselves.
	function fit() {
		if (!kindChosen) draft.kind = kindFor(projects.find(p => p.id === draft.projectId));
		if (draft.kind === 'meeting' && !meetingsOpen($me)) draft.kind = 'other';
		if (draft.kind === 'meeting' && !draft.sections.length) draft.sections = [{ ...newSection(), name: 'Office' }];
	}
	const close = () => editing.set(null);
	/** Cancel, and once it is saved. Escape keeps what was filled in. */
	function done() {
		keepDraft(draftKey, null, { was });
		close();
	}
	/** Once something is typed, a click beside the pop-up leaves it open. */
	let typed = false;
	async function save() {
		// An event for all members reaches everyone, so say so and ask first: when it is added, when an event is
		// moved to all members, and whenever it sends invitations (a change sends everyone an update).
		if (toAll && (!old || old.projectId !== ALL_MEMBERS || draft.invite)) {
			const people = `${reach} ${reach === 1 ? 'person' : 'people'}`;
			const ok = await confirm({
				title: `This goes out to ${everyone}`,
				text: draft.invite
					? `Each of the ${people} gets a calendar invite by email${old?.invite ? ' or an update' : ''}, and another email if you change or cancel it.`
					: `It goes on the schedule of ${everyone}, ${people}. Nobody gets an email.`,
				yes: draft.invite ? `Send to ${everyone}` : old ? 'Save for everyone' : `Add for ${everyone}`
			});
			if (!ok) return;
		}
		const start = easternIso(draft.day, draft.from);
		problem = saveEvent({
			id: old?.id, title: draft.title, projectId: draft.projectId, kind: draft.kind, start, end: draft.to ? easternIso(draft.day, draft.to) : undefined,
			location: draft.kind === 'meeting' ? '' : draft.location, description: draft.description, audience: draft.audience,
			url: draft.kind === 'meeting' ? '' : draft.url, sections: draft.kind === 'meeting' ? draft.sections : [],
			readings: draft.kind === 'meeting' ? [{ title: draft.reading, url: draft.reading }] : old?.readings,
			invite: draft.kind !== 'meeting' && draft.invite
		}).error ?? '';
		if (!problem) done();
	}
	async function remove() {
		if (!old) return;
		const count = (old.signups ?? []).length + ($db.rsvps[old.id] ?? []).length;
		if (await confirm({ title: `Delete “${old.title}”?`, text: `It comes off everyone’s schedule${count ? `, and the ${count} ${count === 1 ? 'person' : 'people'} registered are removed` : ''}. This cannot be undone.`, yes: 'Delete event', danger: true })) {
			removeEvent(old.id);
			done();
		}
	}
</script>

<svelte:window on:keydown={event => $editing && !meeting && event.key === 'Escape' && close()} />

{#if meeting}
	{#key $editing}<MeetingBox old={old ?? undefined} />{/key}
{:else if $editing}
	<div class="veil" transition:fade={{ duration: 140 }} on:click={() => typed || close()} aria-hidden="true"></div>
	<form class="modal" use:overPage role="dialog" aria-modal="true" aria-labelledby="p-event-title" transition:scale={{ start: 0.97, duration: 200, easing: cubicOut }} on:input={() => (typed = true)} on:submit|preventDefault={save}>
		<h2 id="p-event-title">{old ? 'Edit event' : session ? 'Add session' : 'Add event'}</h2>
		<div class="fields">
			<label class="p-field wide"><span>Name</span><input class="p-input" bind:value={draft.title} required maxlength="120" /></label>
			<div class="p-field" data-must={draft.projectId ? 'done' : 'empty'}><span>Project</span>
				<Select bind:value={draft.projectId} label="Project" options={projectOptions} on:change={fit} />
			</div>
			<div class="p-field" data-must="done"><span>Kind</span>
				<Select bind:value={draft.kind} label="Kind" options={Object.entries(EVENT_KINDS).filter(([value]) => value !== 'meeting' || meetingsOpen($me)).map(([value, label]) => ({ value, label }))} on:change={() => { kindChosen = true; fit(); }} />
			</div>
			<div class="when wide">
				<div class="p-field" data-must={draft.day ? 'done' : 'empty'}><span>Date</span><DateField bind:value={draft.day} label="Date" /></div>
				<label class="p-field"><span>Starts</span><input class="p-input" type="time" bind:value={draft.from} required /></label>
				<label class="p-field"><span>Ends</span><input class="p-input" type="time" bind:value={draft.to} /></label>
			</div>
			<div class="p-field" data-must="done"><span>Who can come</span>
				<Select bind:value={draft.audience} label="Who can come" options={Object.entries(AUDIENCE_LABEL).map(([value, label]) => ({ value, label }))} />
			</div>
			{#if draft.kind !== 'meeting'}
				<label class="p-field"><span>Location</span><input class="p-input" bind:value={draft.location} maxlength="120" /></label>
				<label class="p-field wide"><span>{draft.kind === 'speaker' ? 'Luma link' : 'Luma or Partiful link'}</span><input class="p-input" type="url" bind:value={draft.url} maxlength="500" required={draft.kind === 'speaker'} /></label>
			{:else}
				<div class="p-field wide" transition:slide={{ duration: 200, easing: cubicOut }}>
					<span>Where it meets (people sign up for one)</span>
					<MeetingSections bind:sections={draft.sections} />
				</div>
				<label class="p-field wide"><span>Reading link</span><input class="p-input" type="url" bind:value={draft.reading} maxlength="500" required /></label>
			{/if}
			<label class="p-field wide"><span>Description</span><textarea class="p-input" bind:value={draft.description} maxlength="2000"></textarea></label>
			<label class="invite wide" title="Each person gets an email invitation they can accept into their own calendar, and an update or cancellation if this changes.">
				<input class="p-check" type="checkbox" bind:checked={draft.invite} />
				<span>{toAll ? `Send a calendar invite to ${everyone} (${reach})` : `Send a calendar invite to everyone on ${chosen?.name ?? 'the project'}`}<span class="p-small p-muted">They answer in Google Calendar, Outlook or Apple Calendar. Changes and cancellations follow.</span></span>
			</label>
		</div>
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
		<div class="go">
			{#if old}<button type="button" class="p-btn danger" title="Delete this for everyone. You are asked to confirm." on:click={remove}>Delete event</button>{/if}
			<span class="gap"></span>
			<button type="button" class="p-btn" title="{old ? 'Close and leave the event as it was' : 'Close and delete what you filled in'}" on:click={done}>Cancel</button>
			<button type="submit" class="p-btn primary" title={old ? 'Save the changes for everyone' : 'Put the event on everyone’s schedule'}>{old ? 'Save changes' : session ? 'Add session' : 'Add event'}</button>
		</div>
	</form>
{/if}

<style>
	.veil { position: fixed; inset: 0; z-index: 80; background: rgba(10, 8, 16, 0.5); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
	.modal {
		position: fixed; z-index: 81; left: 50%; top: 50%; translate: -50% -50%; width: min(640px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow-y: auto; padding: 20px 22px;
		border-radius: var(--p-radius); border: 1px solid color-mix(in srgb, var(--maia-ink) 14%, transparent);
		background: color-mix(in srgb, var(--maia-card) 88%, transparent); backdrop-filter: blur(18px) saturate(1.6); -webkit-backdrop-filter: blur(18px) saturate(1.6);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 18%, transparent), 0 8px 28px rgba(0, 0, 0, 0.28);
	}
	h2 { font-size: 17px; margin-bottom: 14px; }
	.fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 14px; }
	.wide { grid-column: 1 / -1; }
	.when { display: grid; grid-template-columns: 1.3fr 1fr 1fr; gap: 12px; }
	textarea.p-input { min-height: 70px; }
	.invite { display: flex; gap: 10px; align-items: center; cursor: pointer; font-size: 14px; }
	.invite > span { display: flex; flex-direction: column; gap: 2px; }
	.go { display: flex; align-items: center; gap: 8px; margin-top: 18px; }
	.gap { flex: 1; }
	.danger { color: var(--p-bad); border-color: color-mix(in srgb, var(--p-bad) 45%, transparent); }
	@media (max-width: 620px) { .fields { grid-template-columns: minmax(0, 1fr); } }
	/* On a phone the date takes a row of its own so neither it nor the times are cut off. */
	@media (max-width: 480px) { .when { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .when > :first-child { grid-column: 1 / -1; } }
</style>
