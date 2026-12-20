<script lang="ts">
	import { majorLabel } from '../courses';
	// Appreciation, a tab of the Account page: what people thanked you for, what you thanked others for, and
	// the form to thank someone. A thank-you carries no name unless its sender adds theirs.
	// ?to=<id> opens the form on that person, ?new=1 opens it empty.
	import { page } from '$app/stores';
	import { db, me, thank } from '../store';
	import { ago } from '../format';
	import { ROLES } from '../model';
	import { studiesLine } from '../studies';
	import Select from './Select.svelte';
	import Who from './Who.svelte';

	$: person = $me!;
	$: received = $db.thanks.filter(t => t.toId === person.id);
	$: given = $db.thanks.filter(t => t.fromId === person.id);
	let pane: 'received' | 'given' = 'received';
	// A few old records have a mailing-list address for a name ("[Mailinglist] someone@mit.edu"); they are left out.
	// Whoever a profile's Send thanks opened the form on is always listed, so the form never sends to someone it does not show.
	// Year and course tell people with the same name apart; fellows are not sent those, so they see the role.
	$: options = $db.people.filter(p => p.id !== person.id && (p.id === toId || (!p.alum && !p.name.includes('@')))).sort((a, b) => a.name.localeCompare(b.name))
		.map(p => ({ value: p.id, label: p.name, personId: p.id, detail: [studiesLine(p), majorLabel(p.course)].filter(Boolean).join(', ') || ROLES[p.role].label }));

	let open = false;
	let toId = '';
	let words = '';
	let named = false;
	let error = '';
	let done = '';
	// The address opens the form once; after that the buttons decide.
	let asked = '';
	$: wanted = $page.url.searchParams.get('to') ?? ($page.url.searchParams.has('new') ? 'new' : '');
	$: if (wanted && wanted !== asked) {
		asked = wanted;
		open = true;
		if (wanted !== 'new' && $db.people.some(p => p.id === wanted && p.id !== person.id)) toId = wanted;
	}

	function send() {
		error = thank(toId, words, named) ?? '';
		if (error) return;
		done = $db.people.find(p => p.id === toId)?.name.split(' ')[0] ?? '';
		toId = '';
		words = '';
		named = false;
		open = false;
		pane = 'given';
	}
</script>

{#if !open}
	<div class="top">
		{#if done}<p class="p-muted" role="status">Sent to {done}.</p>{/if}
		<button type="button" class="p-btn primary" title="Thank someone for their work" on:click={() => { open = true; done = ''; }}>Thank someone</button>
	</div>
{:else}
	<form class="p-card p-pad p-stack write" on:submit|preventDefault={send}>
		<div class="p-field">
			<span>Who</span>
			<Select searchable bind:value={toId} label="Who" options={options} />
		</div>
		<label class="p-field">
			<span>What for</span>
			<textarea class="p-input" bind:value={words} maxlength="600" rows="3" required></textarea>
		</label>
		<label class="check" title="Without this, they are not told who it is from"><input type="checkbox" bind:checked={named} /><span>Add my name</span></label>
		{#if error}<p class="p-error" role="alert">{error}</p>{/if}
		<div class="buttons">
			<button class="p-btn primary" type="submit" title={named ? 'Send it with your name' : 'Send it without your name'}>Send</button>
			<button class="p-btn" type="button" title="Close without sending" on:click={() => { open = false; error = ''; }}>Cancel</button>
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
					<span class="p-small p-muted">{#if item.fromId}<Who id={item.fromId} />{:else}No name{/if}, {ago(item.at)}</span>
				</li>
			{:else}
				<li class="p-muted">Nobody has thanked you here yet.</li>
			{/each}
		{:else}
			{#each given as item (item.id)}
				<li class="item">
					<p>{item.text}</p>
					<span class="p-small p-muted">To <Who id={item.toId} />, {item.named ? 'with your name' : 'without your name'}, {ago(item.at)}</span>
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
	.write { max-width: 560px; margin-bottom: 16px; }
	.check { display: flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
	.buttons { display: flex; gap: 8px; }
	/* Tabs inside a card, inset like the rows below. */
	.panes { margin: 0; padding: 0 16px; }
	.item { display: flex; flex-direction: column; gap: 4px; }
	.item p { margin: 0; white-space: pre-line; }
</style>
