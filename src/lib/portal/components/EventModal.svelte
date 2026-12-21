<script lang="ts">
	import DateField from './DateField.svelte';
	// Adding an event, or changing one. A member meeting takes registration here, split into
	// sections; anything else can carry a link to its Luma or Partiful page.
	// Member meetings get a shorter form ('new-meeting', or editing one): a topic, when, the
	// sections and a reading list. Its project and kind are filled in, and it has no RSVP link.
	import { fade, scale, slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Select from './Select.svelte';
	import { editing } from '../eventEdit';
	import { confirm } from '../confirm';
	import { db, me, removeEvent, saveEvent } from '../store';
	import { EVENT_KINDS, PLACES, can, type EventKind } from '../model';
	import { ALL_MEMBERS, addsForAll, eventProjects, kindFor } from '../events';
	import { AUDIENCE_LABEL } from '../schedule';
	import { clock24, dayKey, easternIso } from '../format';

	type Section = { id?: string; name: string; place: string; room: string; capacity: number | null };
	const section = (): Section => ({ name: '', place: 'office', room: '', capacity: null });

	$: old = $editing && $editing !== 'new' && $editing !== 'new-meeting' && !('session' in $editing) ? $editing : null;
	$: session = $editing && typeof $editing === 'object' && 'session' in $editing ? $editing.session : '';
	$: chosen = projects.find(p => p.id === draft.projectId);
	$: meetingForm = old ? old.kind === 'meeting' : $editing === 'new-meeting';
	// The project a member meeting belongs to: Member meetings, if this person can add to it.
	$: meetingProject = projects.find(p => kindFor(p) === 'meeting') ?? projects[0];
	type Reading = { title: string; url: string };
	let readings: Reading[] = [];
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
	function blank() {
		return { title: '', projectId: '', kind: 'other' as EventKind, day: dayKey(new Date()), from: '18:00', to: '19:30', location: '', description: '', audience: 'members', url: '', sections: [] as Section[], invite: false };
	}
	// Fill the form each time the dialog opens.
	$: if ($editing !== shown) {
		shown = $editing;
		problem = '';
		kindChosen = !!old;
		if (old) {
			draft = {
				title: old.title, projectId: old.projectId ?? '', kind: old.kind ?? 'other', day: dayKey(old.start), from: clock24(old.start), to: old.end ? clock24(old.end) : '',
				location: old.location ?? '', description: old.description ?? '', audience: old.audience, url: old.url ?? '',
				sections: (old.sections ?? []).map(item => ({ id: item.id, name: item.name, place: item.place, room: item.room ?? '', capacity: item.capacity ?? null })),
				invite: !!old.invite
			};
			readings = (old.readings ?? []).map(item => ({ title: item.title, url: item.url ?? '' }));
			if (meetingForm && !readings.length) readings = [{ title: '', url: '' }];
		} else if ($editing === 'new-meeting') {
			draft = { ...blank(), projectId: meetingProject?.id ?? '', kind: 'meeting', from: '19:00', to: '20:30', sections: [{ ...section(), name: 'Office' }] };
			kindChosen = true;
			readings = [{ title: '', url: '' }];
		} else if (session) {
			draft = { ...blank(), projectId: projects.some(p => p.id === session) ? session : projects[0]?.id ?? '', title: 'Session', invite: true };
			kindChosen = true;
			readings = [];
		} else if ($editing) {
			draft = { ...blank(), projectId: projects[0]?.id ?? (forAll ? ALL_MEMBERS : '') };
			readings = [];
			fit();
		}
	}
	// A new event takes its kind from the project until someone picks a kind themselves.
	function fit() {
		if (!kindChosen) draft.kind = kindFor(projects.find(p => p.id === draft.projectId));
		if (draft.kind === 'meeting' && !draft.sections.length) draft.sections = [{ ...section(), name: 'Office' }];
	}
	const close = () => editing.set(null);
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
		const meeting = draft.kind === 'meeting';
		problem = saveEvent({
			id: old?.id, title: draft.title, projectId: draft.projectId, kind: draft.kind, start, end: draft.to ? easternIso(draft.day, draft.to) : undefined,
			location: meeting ? '' : draft.location, description: draft.description, audience: draft.audience,
			url: meeting ? '' : draft.url, sections: meeting ? draft.sections : [],
			readings: meeting ? readings.filter(item => item.title.trim()) : [],
			invite: !meeting && draft.invite
		}).error ?? '';
		if (!problem) close();
	}
	async function remove() {
		if (!old) return;
		const count = (old.signups ?? []).length + ($db.rsvps[old.id] ?? []).length;
		if (await confirm({ title: `Delete “${old.title}”?`, text: `It comes off everyone’s schedule${count ? `, and the ${count} ${count === 1 ? 'person' : 'people'} registered are removed` : ''}. This cannot be undone.`, yes: meetingForm ? 'Delete meeting' : 'Delete event', danger: true })) {
			removeEvent(old.id);
			close();
		}
	}
</script>

<svelte:window on:keydown={event => $editing && event.key === 'Escape' && close()} />

{#if $editing}
	<div class="veil" transition:fade={{ duration: 140 }} on:click={close} aria-hidden="true"></div>
	<form class="modal" role="dialog" aria-modal="true" aria-labelledby="p-event-title" transition:scale={{ start: 0.97, duration: 200, easing: cubicOut }} on:submit|preventDefault={save}>
		<h2 id="p-event-title">{meetingForm ? (old ? 'Edit member meeting' : 'Add member meeting') : old ? 'Edit event' : session ? 'Add session' : 'Add event'}</h2>
		<div class="fields">
			<label class="p-field wide"><span>{meetingForm ? 'Topic' : 'Name'}</span><input class="p-input" bind:value={draft.title} required maxlength="120" placeholder={meetingForm ? 'For example: scalable oversight' : ''} /></label>
			{#if !meetingForm}
			<div class="p-field"><span>Project</span>
				<Select bind:value={draft.projectId} label="Project" options={projectOptions} on:change={fit} />
			</div>
			<div class="p-field"><span>Kind</span>
				<Select bind:value={draft.kind} label="Kind" options={Object.entries(EVENT_KINDS).map(([value, label]) => ({ value, label }))} on:change={() => { kindChosen = true; fit(); }} />
			</div>
			{/if}
			<div class="when wide">
				<div class="p-field"><span>Date</span><DateField bind:value={draft.day} label="Date" /></div>
				<label class="p-field"><span>Starts</span><input class="p-input" type="time" bind:value={draft.from} required /></label>
				<label class="p-field"><span>Ends</span><input class="p-input" type="time" bind:value={draft.to} /></label>
			</div>
			{#if !meetingForm}
			<div class="p-field"><span>Who can come</span>
				<Select bind:value={draft.audience} label="Who can come" options={Object.entries(AUDIENCE_LABEL).map(([value, label]) => ({ value, label }))} />
			</div>
			{/if}
			{#if draft.kind !== 'meeting'}
				<label class="p-field"><span>Location</span><input class="p-input" bind:value={draft.location} maxlength="120" /></label>
				<label class="p-field wide"><span>{draft.kind === 'speaker' ? 'Luma link' : 'Luma or Partiful link'}</span><input class="p-input" type="url" bind:value={draft.url} maxlength="500" required={draft.kind === 'speaker'} /></label>
			{:else}
				<div class="p-field wide" transition:slide={{ duration: 200, easing: cubicOut }}>
					<span>Sections people register for</span>
					<ul class="sections">
						<li class="heads" aria-hidden="true"><span>Name</span><span>Place</span><span>Room</span><span>Seats</span><span></span></li>
						{#each draft.sections as item, index}
							<li>
								<input class="p-input" bind:value={item.name} aria-label="Section name" title="What this section is called, for example Office or Campus" maxlength="60" required />
								<Select small bind:value={item.place} label="Where it meets" options={Object.entries(PLACES).map(([value, label]) => ({ value, label }))} />
								<input class="p-input" bind:value={item.room} aria-label="Room" title="The room on campus, for example 4-149" maxlength="80" disabled={item.place !== 'campus'} />
								<input class="p-input seats" type="number" min="1" max="500" bind:value={item.capacity} aria-label="Seats" title="How many seats. Leave empty for no limit." />
								<button type="button" class="drop" aria-label="Remove this section" title="Remove this section" disabled={draft.sections.length === 1} on:click={() => (draft.sections = draft.sections.filter((_, at) => at !== index))}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
							</li>
						{/each}
					</ul>
					<div><button type="button" class="p-btn small" title="Add another section, for example one on campus" on:click={() => (draft.sections = [...draft.sections, section()])}>Add section</button></div>
				</div>
			{/if}
			{#if meetingForm}
				<div class="p-field wide">
					<span>Reading list</span>
					<ul class="readings">
						{#each readings as item, index}
							<li>
								<input class="p-input" bind:value={item.title} aria-label="Reading title" placeholder="Title" maxlength="200" />
								<input class="p-input" type="url" bind:value={item.url} aria-label="Reading link" placeholder="https://… (optional)" maxlength="500" />
								<button type="button" class="drop" aria-label="Remove this reading" title="Remove this reading" disabled={readings.length === 1} on:click={() => (readings = readings.filter((_, at) => at !== index))}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
							</li>
						{/each}
					</ul>
					<div><button type="button" class="p-btn small" title="Add another reading" on:click={() => (readings = [...readings, { title: '', url: '' }])}>Add reading</button></div>
				</div>
			{:else}
				<label class="p-field wide"><span>Description</span><textarea class="p-input" bind:value={draft.description} maxlength="2000"></textarea></label>
				<label class="invite wide" title="Each person gets an email invitation they can accept into their own calendar, and an update or cancellation if this changes.">
					<input type="checkbox" bind:checked={draft.invite} />
					<span>{toAll ? `Send a calendar invite to ${everyone} (${reach})` : `Send a calendar invite to everyone on ${chosen?.name ?? 'the project'}`}<span class="p-small p-muted">They answer in Google Calendar, Outlook or Apple Calendar. Changes and cancellations follow.</span></span>
				</label>
			{/if}
		</div>
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
		<div class="go">
			{#if old}<button type="button" class="p-btn danger" title="Delete this for everyone. You are asked to confirm." on:click={remove}>{meetingForm ? 'Delete meeting' : 'Delete event'}</button>{/if}
			<span class="gap"></span>
			<button type="button" class="p-btn" on:click={close}>Cancel</button>
			<button type="submit" class="p-btn primary" title={old ? 'Save the changes for everyone' : 'Put the event on everyone’s schedule'} disabled={!draft.projectId}>{old ? 'Save changes' : meetingForm ? 'Add member meeting' : session ? 'Add session' : 'Add event'}</button>
		</div>
	</form>
{/if}

<style>
	.veil { position: fixed; inset: 0; z-index: 80; background: rgba(10, 8, 16, 0.5); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
	.modal {
		position: fixed; z-index: 81; left: 50%; top: 50%; translate: -50% -50%; width: min(640px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow-y: auto; padding: 20px 22px;
		border-radius: 12px; border: 1px solid color-mix(in srgb, var(--maia-ink) 14%, transparent);
		background: color-mix(in srgb, var(--maia-card) 88%, transparent); backdrop-filter: blur(18px) saturate(1.6); -webkit-backdrop-filter: blur(18px) saturate(1.6);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 18%, transparent), 0 8px 28px rgba(0, 0, 0, 0.28);
	}
	h2 { font-size: 17px; margin-bottom: 14px; }
	.fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 14px; }
	.wide { grid-column: 1 / -1; }
	.when { display: grid; grid-template-columns: 1.3fr 1fr 1fr; gap: 12px; }
	.sections { list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.sections li { display: grid; grid-template-columns: minmax(0, 1.1fr) 168px minmax(0, 1fr) 70px 28px; gap: 6px; align-items: center; }
	.heads { font-size: 12px; color: var(--maia-muted); }
	.heads span { padding-left: 2px; }
	.sections .p-input { min-height: 32px; padding: 4px 8px; }
	.sections .p-input:disabled { opacity: 0.4; }
	.drop { width: 28px; height: 28px; border-radius: 6px; color: var(--maia-muted); }
	.drop:hover:not(:disabled) { background: var(--p-hover); color: var(--p-bad); }
	.drop:disabled { opacity: 0.3; }
	textarea.p-input { min-height: 70px; }
	.readings { list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.readings li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 28px; gap: 6px; align-items: center; }
	.readings .p-input { min-height: 32px; padding: 4px 8px; }
	.invite { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; font-size: 14px; }
	.invite input { margin-top: 3px; accent-color: var(--maia-accent); }
	.invite > span { display: flex; flex-direction: column; gap: 2px; }
	.go { display: flex; align-items: center; gap: 8px; margin-top: 18px; }
	.gap { flex: 1; }
	.danger { color: var(--p-bad); border-color: color-mix(in srgb, var(--p-bad) 45%, transparent); }
	@media (max-width: 620px) { .heads { display: none !important; } .fields { grid-template-columns: minmax(0, 1fr); } .sections li { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
	/* On a phone the date takes a row of its own so neither it nor the times are cut off. */
	@media (max-width: 480px) { .when { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .when > :first-child { grid-column: 1 / -1; } }
</style>
