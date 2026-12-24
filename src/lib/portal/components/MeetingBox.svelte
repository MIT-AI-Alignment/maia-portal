<script lang="ts">
	// Adding a member meeting, or changing one: a small box like Google Calendar's. Everything but the
	// title and the reading is filled in and shown as a line of words; pressing a line turns it into its fields.
	import { tick } from 'svelte';
	import { fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import DateField from './DateField.svelte';
	import MeetingAdded from './MeetingAdded.svelte';
	import MeetingSections, { newSection, type SectionDraft } from './MeetingSections.svelte';
	import Select from './Select.svelte';
	import TopicPill from './TopicPill.svelte';
	import { page } from '$app/stores';
	import { deleteMeeting } from '../deleteMeeting';
	import { editing } from '../eventEdit';
	import { meetingProject, rsvpHost } from '../events';
	import { clock24, dayKey, easternIso, time } from '../format';
	import { keepDraft, keptDraft } from '../drafts';
	import { overPage } from '../overPage';
	import { PLACES, ROOM_BOOKING, type PortalEvent } from '../model';
	import { db, me, saveEvent } from '../store';
	import { TOPIC_LIST, type Topic } from '../topics';

	/** The meeting to change. Left out, the box adds one. */
	export let old: PortalEvent | undefined = undefined;

	type Line = 'when' | 'where' | 'signup' | 'reading' | 'about';
	const evening = () => {
		// Tonight, or tomorrow once tonight's usual start has passed.
		const now = new Date();
		return dayKey(clock24(now.toISOString()) < '19:00' ? now : new Date(now.getTime() + 86_400_000));
	};
	let title = old?.title ?? '';
	let topics: Topic[] = [...(old?.topics ?? [])];
	let day = old ? dayKey(old.start) : evening();
	let from = old ? clock24(old.start) : '19:00';
	let to = old ? (old.end ? clock24(old.end) : '') : '20:30';
	let sections: SectionDraft[] = old?.sections?.length
		? old.sections.map(item => ({ id: item.id, name: item.name, place: item.place, room: item.room ?? '', capacity: item.capacity ?? null }))
		: [{ ...newSection(), name: 'Office' }];
	/** A meeting needs a reading. One already on the schedule without any can still be changed. */
	const needsReading = !old || !!old.readings?.length;
	let readings = old ? (old.readings ?? []).map(item => ({ title: item.title, url: item.url ?? '' })) : [{ title: '', url: '' }];
	let about = old?.description ?? '';
	/** A Partiful page (or Luma), when people sign up there. Left empty, they sign up in the portal. */
	let url = old?.url ?? '';
	/** The portal makes the Luma page itself, once the meeting is saved (luma.ts). */
	$: made = !!old?.lumaId || (!!$page.data.portal?.luma && !old?.url);
	let open: Record<Line, boolean> = { when: false, where: false, signup: false, reading: !old, about: false };
	/** Shows every section with its seats, in place of the one place. */
	let split = false;
	// What was filled in and not saved is there when the box opens again (drafts.ts).
	const DRAFT = old ? `event:${old.id}` : 'meeting';
	const first = { title, topics, day, from, to, sections, readings, about, url, split };
	const start = JSON.stringify(first);
	const was = old && start;
	({ title, topics, day, from, to, sections, readings, about, url, split } = keptDraft(DRAFT, structuredClone(first), { was }));
	if (split) open.where = true;
	$: now = { title, topics, day, from, to, sections, readings, about, url, split };
	$: if (!added) keepDraft(DRAFT, JSON.stringify(now) === start ? null : now, { was });
	let problem = '';
	let box: HTMLFormElement;

	$: simple = sections.length === 1 && !sections[0].capacity && !split;
	$: dayText = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));
	$: clock = (value: string) => time(easternIso(day, value));
	$: hours = clock(from) + (to ? ` – ${clock(to)}` : '');
	$: whereText = sections.map(item => (item.place === 'campus' ? item.room.trim() || PLACES.campus : PLACES.office) + (item.capacity ? ` (${item.capacity} seats)` : '')).join(', ');

	$: atOffice = sections.some(item => item.place === 'office');
	/** The new meeting, once it is saved: the box then gives its sign-up link and the way to book a room. */
	let added: PortalEvent | undefined;

	const close = () => editing.set(null);
	/** Cancel, and once it is saved. The cross and Escape keep what was filled in. */
	function done() {
		keepDraft(DRAFT, null, { was });
		close();
	}
	/** Once something is typed or picked, a click beside the box leaves it open. */
	let typed = JSON.stringify({ title, topics, day, from, to, sections, readings, about, url, split }) !== start;
	const focus = (node: HTMLElement) => node.focus();

	/** Turns a line into its fields and puts the cursor in the one that was pressed. */
	async function edit(line: Line, target: string, press = false) {
		open[line] = true;
		if (line === 'reading' && !readings.length) readings = [{ title: '', url: '' }];
		if (line === 'where' && !simple) split = true;
		await tick();
		const field = box.querySelector<HTMLElement>(target);
		field?.focus();
		if (press) field?.click();
	}
	const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
	/** Moving the start moves the end with it, so the meeting stays as long as it was. */
	function starts(event: Event & { currentTarget: HTMLInputElement }) {
		const next = event.currentTarget.value;
		if (!next) return;
		if (to && from) {
			const end = Math.min(minutes(next) + Math.max(minutes(to) - minutes(from), 0), 23 * 60 + 59);
			to = `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
		}
		from = next;
	}
	/** The one section is named after where it meets, unless someone named it. */
	function placed() {
		if (['Office', 'Campus', ''].includes(sections[0].name)) sections[0].name = sections[0].place === 'campus' ? 'Campus' : 'Office';
	}
	function toggle(topic: Topic) {
		typed = true;
		topics = topics.includes(topic) ? topics.filter(id => id !== topic) : [...topics, topic];
	}
	function more() {
		open = { when: true, where: true, signup: true, reading: true, about: true };
		split = true;
		if (!readings.length) readings = [{ title: '', url: '' }];
	}

	function save() {
		const saved = saveEvent({
			id: old?.id, title, projectId: old ? old.projectId ?? '' : meetingProject($db, $me ?? undefined)?.id ?? '', kind: 'meeting', audience: 'members', topics,
			start: easternIso(day, from), end: to ? easternIso(day, to) : undefined, description: about, url, sections,
			// A pasted link with no title is listed by its address.
			readings: readings.map(item => ({ title: item.title.trim() || item.url.trim(), url: item.url })).filter(item => item.title)
		});
		problem = saved.error ?? '';
		if (problem) return;
		if (!old && (atOffice || made || url || $page.data.portal?.viewingAs)) added = $db.events.find(event => saved.ids.includes(event.id));
		if (!added) done();
		else keepDraft(DRAFT, null, { was });
	}
	async function remove() {
		if (old && (await deleteMeeting(old))) done();
	}
</script>

<svelte:window on:keydown={event => event.key === 'Escape' && close()} />

<div class="veil" transition:fade={{ duration: 140 }} on:click={() => (typed && !added) || close()} aria-hidden="true"></div>
<form bind:this={box} use:overPage class="box" class:wide={split && !added} role="dialog" aria-modal="true" class:added aria-label={added ? 'Member meeting added' : old ? 'Edit member meeting' : 'Add member meeting'} transition:scale={{ start: 0.97, duration: 200, easing: cubicOut }} on:input={() => (typed = true)} on:submit|preventDefault={save}>
{#if added}
	<MeetingAdded meeting={added} luma={made} {close} />
{:else}
	<button type="button" class="x" aria-label="Close" title="Close. What you filled in is kept." on:click={close}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
	<input class="title" bind:value={title} use:focus aria-label="Title" placeholder="Add title *" required maxlength="120" />

	<div class="line">
		<i class="fa-solid fa-tag" aria-hidden="true"></i>
		<div class="topics" role="group" aria-label="Topics">
			{#each TOPIC_LIST as topic (topic)}<TopicPill {topic} on={topics.includes(topic)} on:click={() => toggle(topic)} />{/each}
		</div>
	</div>

	<div class="line">
		<i class="fa-regular fa-clock" aria-hidden="true"></i>
		{#if open.when}
			<div class="when">
				<div class="date"><DateField bind:value={day} label="Date" /></div>
				<input class="p-input from" type="time" value={from} on:change={starts} required aria-label="Starts" />
				<span class="p-muted" aria-hidden="true">–</span>
				<input class="p-input" type="time" bind:value={to} aria-label="Ends" />
			</div>
		{:else}
			<div class="said">
				<button type="button" class="word" title="Change the date" on:click={() => edit('when', '.date button', true)}>{dayText}</button>
				<button type="button" class="word" title="Change the time" on:click={() => edit('when', '.from')}>{hours}</button>
			</div>
		{/if}
	</div>

	<div class="line">
		<i class="fa-solid fa-location-dot" aria-hidden="true"></i>
		{#if open.where && split}
			<MeetingSections bind:sections />
		{:else if open.where}
			<div class="where">
				<Select bind:value={sections[0].place} label="Where it meets" options={Object.entries(PLACES).map(([value, label]) => ({ value, label }))} on:change={placed} />
				{#if sections[0].place === 'campus'}<input class="p-input" bind:value={sections[0].room} aria-label="Room" placeholder="Room, for example 4-149" maxlength="80" />{/if}
			</div>
		{:else}
			<button type="button" class="word" title="Change where it meets" on:click={() => edit('where', '.where button')}>{whereText}</button>
		{/if}
	</div>
	{#if old && atOffice}
		<div class="line">
			<i class="fa-solid fa-door-open" aria-hidden="true"></i>
			<a class="word" href={ROOM_BOOKING} target="_blank" rel="noopener" title="Opens the CIC’s room booking page">Book a room at the CIC</a>
		</div>
	{/if}

	<div class="line">
		<i class="fa-solid fa-ticket" aria-hidden="true"></i>
		{#if made}
			{#if old?.lumaId}<a class="word" href={url} target="_blank" rel="noopener" title="Opens the sign-up page. It changes with the meeting.">Sign up on Luma</a>
			{:else}<p class="note">A Luma sign-up page is made when you save</p>{/if}
		{:else if open.signup}
			<input class="p-input signup" type="url" bind:value={url} aria-label="Partiful link" placeholder="https://partiful.com/e/…" maxlength="500" />
		{:else}
			<button type="button" class="word" class:empty={!url} title="Where people sign up. Without a link, it is here in the portal." on:click={() => edit('signup', '.signup')}>{url ? `Sign up on ${rsvpHost(url) || url}` : 'Add Partiful link'}</button>
		{/if}
	</div>

	<div class="line">
		<i class="fa-solid fa-book-open" aria-hidden="true"></i>
		{#if open.reading}
			<div class="stack">
				{#each readings as item, index}
					<div class="reading">
						<input class="p-input" type="url" bind:value={item.url} aria-label="Reading link" placeholder={needsReading && !index ? 'Reading link *' : 'https://…'} required={needsReading && !index && !item.title.trim()} maxlength="500" />
						<input class="p-input" bind:value={item.title} aria-label="Reading title" placeholder="Title" maxlength="200" />
					</div>
				{/each}
				<div><button type="button" class="p-btn small quiet" title="Add another reading" on:click={() => (readings = [...readings, { title: '', url: '' }])}>Add another</button></div>
			</div>
		{:else}
			<button type="button" class="word" class:empty={!readings.length} on:click={() => edit('reading', '.reading input')}>{readings.map(item => item.title).join(', ') || (needsReading ? 'Add reading *' : 'Add reading')}</button>
		{/if}
	</div>

	<div class="line">
		<i class="fa-solid fa-align-left" aria-hidden="true"></i>
		{#if open.about}
			<textarea class="p-input" bind:value={about} aria-label="Description" placeholder="What you’ll talk about" maxlength="2000"></textarea>
		{:else}
			<button type="button" class="word p-clamp" class:empty={!about} on:click={() => edit('about', 'textarea')}>{about || 'Add description'}</button>
		{/if}
	</div>

	{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
	<div class="go">
		{#if old}<button type="button" class="p-btn danger" title="Delete this for everyone. You are asked to confirm." on:click={remove}>Delete</button>{/if}
		<span class="gap"></span>
		{#if !split}<button type="button" class="p-btn quiet" title="More than one place, and a limit on seats" on:click={more}>More options</button>{/if}
		<button type="button" class="p-btn" title={old ? 'Close and leave the meeting as it was' : 'Close and delete what you filled in'} on:click={done}>Cancel</button>
		<button type="submit" class="p-btn primary" title={old ? 'Save the changes for everyone' : 'Put the meeting on every member’s schedule'}>Save</button>
	</div>
{/if}
</form>

<style>
	.veil { position: fixed; inset: 0; z-index: 80; background: rgba(10, 8, 16, 0.5); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
	.box {
		position: fixed; z-index: 81; left: 50%; top: 50%; translate: -50% -50%; width: min(520px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow-y: auto; padding: 20px;
		display: flex; flex-direction: column; gap: 8px; border-radius: var(--p-radius); border: 1px solid color-mix(in srgb, var(--maia-ink) 14%, transparent);
		background: color-mix(in srgb, var(--maia-card) 94%, transparent); backdrop-filter: blur(18px) saturate(1.6); -webkit-backdrop-filter: blur(18px) saturate(1.6);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 18%, transparent), 0 8px 28px rgba(0, 0, 0, 0.28);
	}
	.box.wide { width: min(660px, calc(100vw - 24px)); }
	.box.added { width: min(420px, calc(100vw - 24px)); }
	.x { position: absolute; top: 12px; right: 12px; width: 30px; height: 30px; border-radius: var(--p-radius); color: var(--maia-muted); }
	.x:hover { background: var(--p-hover); color: var(--maia-ink); }
	.title {
		margin: 4px 34px 8px; padding: 4px 0; font-size: 21px; color: var(--maia-ink); background: transparent; border: 0; border-bottom: 2px solid var(--maia-border); border-radius: 0; outline: none;
		transition: border-color 160ms ease;
	}
	.title:focus { border-bottom-color: var(--maia-accent); }
	.title::placeholder { color: var(--maia-muted); }
	.line { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 12px; align-items: center; }
	.line > i { font-size: 14px; text-align: center; color: var(--maia-muted); }
	.topics { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 0 6px; }
	.said { display: flex; flex-wrap: wrap; column-gap: 8px; margin-left: -8px; }
	/* A line of words that turns into its fields when pressed. */
	.word { justify-self: start; max-width: 100%; margin-left: -8px; padding: 6px 8px; border-radius: var(--p-radius); text-align: left; color: var(--maia-ink); transition: background-color 140ms ease; }
	.said .word { margin-left: 0; }
	.word:is(:hover, :focus-visible) { background: var(--p-hover); }
	.word.empty { color: var(--maia-muted); }
	.note { margin: 0; padding: 6px 0; color: var(--maia-muted); }
	.when { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	.date { flex: 1 1 170px; }
	.when input { width: 118px; }
	.where, .stack { display: flex; flex-direction: column; gap: 6px; }
	.reading { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6px; }
	textarea { min-height: 70px; }
	.go { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
	.gap { flex: 1; }
	.danger { color: var(--p-bad); border-color: color-mix(in srgb, var(--p-bad) 45%, transparent); }
</style>
