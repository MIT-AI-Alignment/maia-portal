<script lang="ts">
	// Feedback on a project or an event (feedback.ts): the box to write one, then the ones this person may
	// read, newest first. The name goes with it unless Anonymous is chosen, and then it is not stored at all.
	import { onDestroy } from 'svelte';
	import AreaPick from './AreaPick.svelte';
	import Heart from './Heart.svelte';
	import SlackLink from './SlackLink.svelte';
	import Who from './Who.svelte';
	import { confirm } from '../confirm';
	import { db, leaveFeedback, removeFeedback } from '../store';
	import { shortDay } from '../format';
	import { heardBy, readsFeedback, removesFeedback } from '../feedback';
	import { insider } from '../opening';
	import { areaOf, areasOf, channelFor } from '../projects';
	import { FEEDBACK_LENGTH, type Feedback, type Person, type PortalEvent } from '../model';

	/** The project or the event it is about. */
	export let about: { projectId: string; event?: undefined } | { event: PortalEvent; projectId?: undefined };
	export let person: Person;

	const FIRST = 5;
	let words = '';
	let named = true;
	let part: string | undefined;
	let all = false;
	let problem = '';
	let sent = false;
	let timer: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(timer));

	$: list = $db.feedback.filter(item => (about.projectId ? item.projectId === about.projectId : item.eventId === about.event?.id) && readsFeedback($db, item, person));
	$: team = heardBy($db.projects, about);
	// On a project with areas it goes to the channel of the one it is about.
	$: project = about.projectId ? $db.projects.find(p => p.id === about.projectId) : undefined;
	$: areas = project ? areasOf(project) : [];
	$: channel = team && channelFor(team, part);
	$: shown = all ? list : list.slice(0, FIRST);

	function send() {
		const { id, title, start, audience } = about.event ?? ({} as Partial<PortalEvent>);
		problem = leaveFeedback(about.projectId ? { projectId: about.projectId, part } : { event: { id: id!, title, start, audience } }, words, named) ?? '';
		if (problem) return;
		words = '';
		part = undefined;
		named = true;
		sent = true;
		clearTimeout(timer);
		timer = setTimeout(() => (sent = false), 2000);
	}
	async function remove(item: Feedback) {
		if (await confirm({ title: 'Delete this feedback?', text: 'It leaves the portal. The message in Slack stays.', yes: 'Delete', danger: true })) removeFeedback(item.id);
	}
</script>

<div class="p-stack">
	<form on:submit|preventDefault={send}>
		{#if areas.length}<AreaPick {areas} bind:value={part} name="feedback-{about.projectId}" />{/if}
		<textarea class="p-input" aria-label="Your feedback" bind:value={words} maxlength={FEEDBACK_LENGTH} rows="2" required></textarea>
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
		{#if team && areas.length && !part}<!-- Which channel depends on the area. -->
		{:else if team}<p class="p-small p-muted slack">Also posted on Slack in {#if channel}<SlackLink name={channel.name} id={channel.id} />{:else}the team’s channel{/if}</p>
		<!-- Whoever isn't sent the projects (opening.ts) can't be told which channel, only that there may be one. -->
		{:else if !insider(person)}<p class="p-small p-muted slack">May also be posted in the team’s Slack channel</p>{/if}
		<div class="row">
			<div class="as" class:anonymous={!named} role="radiogroup" aria-label="Send as">
				<label class:on={named}><input type="radio" name="as-{about.projectId ?? about.event?.id}" value={true} bind:group={named} />Include my name</label>
				<label class:on={!named} title="Your name is not stored anywhere, so you can’t delete it later"><input type="radio" name="as-{about.projectId ?? about.event?.id}" value={false} bind:group={named} />Anonymous</label>
			</div>
			<button type="submit" class="p-btn small primary" class:done={sent} disabled={sent || !words.trim() || (areas.length > 0 && !part)} title={areas.length && !part ? 'Choose what it is about first' : about.projectId ? 'The people on the project and exec read it here' : 'Everyone who can see the event reads it here'}>
				{#if sent}<i class="fa-solid fa-check" aria-hidden="true"></i>Sent{:else}{about.projectId ? 'Send to the team' : 'Send feedback'}{/if}
			</button>
		</div>
	</form>
	{#if shown.length}
		<ul>
			{#each shown as item (item.id)}
				<li>
					<p>{item.text}</p>
					<span class="by p-small p-muted">{#if item.authorId}<Who id={item.authorId} />{:else}<span>Anonymous</span>{/if}{#if project && item.part}<span>{areaOf(project, item.part)?.name ?? ''}</span>{/if}<span>{shortDay(item.at)}</span><Heart on="feedback:{item.id}" own={item.authorId === person.id} />{#if removesFeedback(item, person)}<button type="button" class="p-link" title="Delete this from the portal" on:click={() => remove(item)}>Delete</button>{/if}</span>
				</li>
			{/each}
		</ul>
		{#if list.length > FIRST && !all}<div><button type="button" class="p-btn small" title="Show all of it, back to the first" on:click={() => (all = true)}>Show all {list.length}</button></div>{/if}
	{/if}
</div>

<style>
	form { display: flex; flex-direction: column; gap: 10px; }
	textarea { min-height: 60px; }
	.slack { margin: 0; }
	.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
	/* Two halves of one switch: the highlight slides to the chosen one. */
	.as { position: relative; display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; background: var(--maia-canvas); }
	.as::before { content: ''; position: absolute; inset: 0 50% 0 0; background: var(--p-mark); transition: transform 180ms ease; }
	.as.anonymous::before { transform: translateX(100%); }
	.as label { position: relative; display: flex; align-items: center; justify-content: center; min-height: 32px; padding: 0 12px; font-size: 13px; font-weight: 600; white-space: nowrap; color: var(--maia-muted); cursor: pointer; transition: color 140ms ease; }
	.as label:hover, .as label.on { color: var(--maia-ink); }
	.as input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
	.as label:has(:focus-visible) { outline: 2px solid var(--maia-accent); outline-offset: -2px; border-radius: 6px; }
	@media (max-width: 480px) { .as { flex: 1 1 100%; } .row .p-btn { margin-left: auto; } }
	@media (prefers-reduced-motion: reduce) { .as::before { transition: none; } }
	ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
	li p { margin: 0; max-width: 72ch; white-space: pre-line; overflow-wrap: anywhere; }
	.by { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; margin-top: 2px; }
</style>
