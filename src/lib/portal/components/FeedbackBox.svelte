<script lang="ts">
	// Feedback on a project or an event (feedback.ts): the box to write one, then the ones this person may
	// read, newest first. The name goes with it unless the box is unticked, and then it is not stored at all.
	import { onDestroy } from 'svelte';
	import Heart from './Heart.svelte';
	import SlackLink from './SlackLink.svelte';
	import Who from './Who.svelte';
	import { confirm } from '../confirm';
	import { db, leaveFeedback, removeFeedback } from '../store';
	import { shortDay } from '../format';
	import { heardBy, readsFeedback, removesFeedback } from '../feedback';
	import { FEEDBACK_LENGTH, type Feedback, type Person, type PortalEvent } from '../model';

	/** The project or the event it is about. */
	export let about: { projectId: string; event?: undefined } | { event: PortalEvent; projectId?: undefined };
	export let person: Person;

	const FIRST = 5;
	let words = '';
	let named = true;
	let all = false;
	let problem = '';
	let sent = false;
	let timer: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(timer));

	$: list = $db.feedback.filter(item => (about.projectId ? item.projectId === about.projectId : item.eventId === about.event?.id) && readsFeedback($db, item, person));
	$: team = heardBy($db.projects, about);
	$: shown = all ? list : list.slice(0, FIRST);

	function send() {
		const { id, title, start, audience } = about.event ?? ({} as Partial<PortalEvent>);
		problem = leaveFeedback(about.projectId ? { projectId: about.projectId } : { event: { id: id!, title, start, audience } }, words, named) ?? '';
		if (problem) return;
		words = '';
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
		<textarea class="p-input" aria-label="Your feedback" bind:value={words} maxlength={FEEDBACK_LENGTH} rows="2" required></textarea>
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
		{#if team}<p class="p-small p-muted slack">Also posted on Slack in {#if team.facts?.slack}<SlackLink name={team.facts.slack} id={team.facts.slackId} />{:else}the team’s channel{/if}</p>{/if}
		<div class="row">
			<label class="check" title="Untick to send it anonymously. Your name is then not stored anywhere, so you can’t delete it later."><input type="checkbox" bind:checked={named} /><span>Include my name</span></label>
			<button type="submit" class="p-btn small primary" class:done={sent} disabled={sent || !words.trim()} title={about.projectId ? 'The people on the project and exec read it here' : 'Everyone who can see the event reads it here'}>
				{#if sent}<i class="fa-solid fa-check" aria-hidden="true"></i>Sent{:else}{about.projectId ? 'Send to the team' : 'Send feedback'}{/if}
			</button>
		</div>
	</form>
	{#if shown.length}
		<ul>
			{#each shown as item (item.id)}
				<li>
					<p>{item.text}</p>
					<span class="by p-small p-muted">{#if item.authorId}<Who id={item.authorId} />{:else}<span>Anonymous</span>{/if}<span>{shortDay(item.at)}</span><Heart on="feedback:{item.id}" own={item.authorId === person.id} />{#if removesFeedback(item, person)}<button type="button" class="p-link" title="Delete this from the portal" on:click={() => remove(item)}>Delete</button>{/if}</span>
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
	.check { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
	.check input { accent-color: var(--maia-accent); width: 16px; height: 16px; }
	ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
	li p { margin: 0; max-width: 72ch; white-space: pre-line; overflow-wrap: anywhere; }
	.by { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; margin-top: 2px; }
</style>
