<script lang="ts">
	// Appreciation, a tab of the Account page: what people thanked you for, what you thanked others for, and
	// the form to thank someone. A thank-you always carries its sender's name; some from before 23 Dec 2026 do not.
	// ?to=<id> opens the form on that person, ?new=1 opens it empty, ?pane=given opens what they sent, with who hearted it, and ?pane=received what they were sent.
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, dismissNotice, me, thank } from '../store';
	import { keepDraft, keptDraft } from '../drafts';
	import { newlyHearted, newlyThanked } from '../notices';
	import { ago } from '../format';
	import { pickPeople } from '../pickPeople';
	import Heart from './Heart.svelte';
	import Select from './Select.svelte';
	import Who from './Who.svelte';

	$: person = $me!;
	$: received = $db.thanks.filter(t => t.toId === person.id);
	$: given = $db.thanks.filter(t => t.fromId === person.id);
	let pane: 'received' | 'given' = 'received';
	$: paneAsked = $page.url.searchParams.get('pane');
	$: if (paneAsked === 'given' || paneAsked === 'received') pane = paneAsked;
	// Their notices that someone thanked them, or hearted a thank-you, go once the list is in front of them.
	const noted = new Set<string>();
	$: for (const key of pane === 'given' ? newlyHearted($db, person).map(t => `hearted:${t.id}`) : newlyThanked($db, person).map(t => `thanked:${t.id}`)) if (!noted.has(key)) {
		noted.add(key);
		dismissNotice(key);
	}
	// Whoever a profile's Send appreciation opened the form on is always listed, so the form never sends to someone it does not show.
	$: options = pickPeople($db.people.filter(p => p.id !== person.id && (p.id === toId || !p.alum)).sort((a, b) => a.name.localeCompare(b.name)));

	const nameOf = (id: string) => $db.people.find(p => p.id === id)?.name.split(' ')[0] ?? 'They';

	// What was left unsent is there again, with the form open (drafts.ts).
	let { toId, words } = keptDraft('thanks', { toId: '', words: '' });
	let open = !!(toId || words);
	$: keepDraft('thanks', open && (toId || words) ? { toId, words } : null);
	/** Words already written stay with the person they were written to. */
	function address(id: string) {
		if (toId && toId !== id && words.trim()) {
			keepDraft(`thanks:${toId}`, words);
			words = '';
		}
		toId = id;
		waiting();
	}
	/** Brings back words left for the person chosen. */
	function waiting() {
		const left = toId && !words.trim() ? keptDraft(`thanks:${toId}`, '') : '';
		if (!left) return;
		words = left;
		keepDraft(`thanks:${toId}`, null);
	}
	let error = '';
	let done = '';
	// The address opens the form once and then lets go of it, so that a reload brings back what was being written, whoever it is to by then.
	let asked = '';
	$: wanted = $page.url.searchParams.get('to') ?? ($page.url.searchParams.has('new') ? 'new' : '');
	$: if (!wanted) asked = '';
	$: if (wanted && wanted !== asked) {
		asked = wanted;
		tick().then(() => {
			const rest = new URL($page.url);
			for (const name of ['to', 'new']) rest.searchParams.delete(name);
			goto(rest, { replaceState: true, noScroll: true, keepFocus: true });
		});
		open = true;
		if (wanted !== 'new' && $db.people.some(p => p.id === wanted && p.id !== person.id)) address(wanted);
	}

	function cancel() {
		toId = '';
		words = '';
		error = '';
		open = false;
	}
	function send() {
		error = thank(toId, words) ?? '';
		if (error) return;
		done = $db.people.find(p => p.id === toId)?.name.split(' ')[0] ?? '';
		toId = '';
		words = '';
		open = false;
		pane = 'given';
	}
</script>

{#if !open}
	<div class="top">
		{#if done}<p class="p-muted" role="status">Sent to {done}.</p>{/if}
		<button type="button" class="p-btn primary" title="Thank someone for their work" on:click={() => { open = true; done = ''; }}>Send appreciation</button>
	</div>
{:else}
	<form class="p-card p-pad p-stack write" on:submit|preventDefault={send}>
		<div class="p-field" data-must={toId ? 'done' : 'empty'}>
			<span>Who</span>
			<Select searchable bind:value={toId} label="Who" options={options} on:change={waiting} />
		</div>
		<label class="p-field">
			<span>Message</span>
			<textarea class="p-input" bind:value={words} maxlength="600" rows="3" required></textarea>
		</label>
		{#if error}<p class="p-error" role="alert">{error}</p>{/if}
		<div class="buttons">
			<button class="p-btn primary" type="submit" title="Send it with your name">Send</button>
			<button class="p-btn" type="button" title="Close and delete what you wrote" on:click={cancel}>Cancel</button>
		</div>
	</form>
{/if}

<section class="p-card">
	<div class="p-tabs panes" role="tablist" aria-label="Appreciation">
		<button role="tab" type="button" aria-selected={pane === 'received'} on:click={() => (pane = 'received')}>Received ({received.length})</button>
		<button role="tab" type="button" aria-selected={pane === 'given'} on:click={() => (pane = 'given')}>Given ({given.length})</button>
	</div>
	<ul class="p-list">
		{#if pane === 'received'}
			{#each received as item (item.id)}
				<li class="item">
					<p>{item.text}</p>
					<div class="foot"><span class="p-small p-muted">{#if item.fromId}<Who id={item.fromId} />{:else}No name{/if}, {ago(item.at)}</span><Heart on="thanks:{item.id}" /></div>
				</li>
			{:else}
				<li class="p-muted">Nobody has thanked you here yet.</li>
			{/each}
		{:else}
			{#each given as item (item.id)}
				<li class="item">
					<p>{item.text}</p>
					<div class="foot"><span class="p-small p-muted">To <Who id={item.toId} />, {item.named ? '' : 'without your name, '}{ago(item.at)}</span>{#if $db.hearts?.[`thanks:${item.id}`]?.includes(item.toId)}<span class="hearted p-small"><Heart own on="thanks:{item.id}" />{nameOf(item.toId)} hearted this</span>{/if}</div>
				</li>
			{:else}
				<li class="p-muted">You have not thanked anyone here yet.</li>
			{/each}
		{/if}
	</ul>
</section>

<style>
	.top { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-bottom: 16px; }
	.top p { margin: 0; }
	.write { margin-bottom: 16px; }
	.buttons { display: flex; gap: 8px; }
	/* Tabs inside a card, inset like the rows below. */
	.panes { margin: 0; padding: 0 16px; }
	.item { display: flex; flex-direction: column; gap: 4px; }
	.foot { display: flex; align-items: center; gap: 12px; }
	.hearted { display: inline-flex; align-items: center; gap: 6px; }
	.foot { flex-wrap: wrap; row-gap: 2px; }
	.item p { margin: 0; white-space: pre-line; }
</style>
