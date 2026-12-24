<script lang="ts">
	// The pop-up a Biweekly Brief is written in (updatePost.ts), and the line that says it was posted. Opened from the reminder on
	// the Projects page and from the project's own page. Escape or the cross closes it and keeps the words; Cmd or Ctrl and Enter posts.
	import { tick } from 'svelte';
	import { fade, fly, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Avatar from './Avatar.svelte';
	import UpdateText from './UpdateText.svelte';
	import PostButton from './PostButton.svelte';
	import { db, me, savePulse } from '../store';
	import { PULSE_LENGTH } from '../pulse';
	import { DID, NEXT, bullets, updateParts, updateText } from '../updateText';
	import { keepDraft, keptDraft } from '../drafts';
	import { composing, draftKey, posted } from '../updatePost';

	// The three parts as typed, one bullet a line, and the brief they make.
	let about = '', did = '', next = '';
	let problem = '';
	let box: HTMLTextAreaElement;
	let from: HTMLElement | null = null;
	let timer: ReturnType<typeof setTimeout>;

	$: project = $db.projects.find(p => p.id === $composing?.projectId);
	$: editing = !!$composing?.was;
	$: opened($composing);
	$: words = updateText({ words: about, did: bullets(did), next: bullets(next) });
	$: used = words.length / PULSE_LENGTH;
	$: left = PULSE_LENGTH - words.length;
	$: ready = !!words && left >= 0 && words !== updateText(updateParts($composing?.was ?? ''));
	// A project only exec or its own people can see is not in everyone's feed.
	$: hidden = project?.visibility === 'exec' || project?.visibility === 'private';

	async function opened(now: typeof $composing) {
		if (!now) return;
		from = document.activeElement as HTMLElement | null;
		const parts = updateParts(keptDraft(draftKey(now), now.was, { was: now.was }));
		about = parts.words;
		did = parts.did.join('\n');
		next = parts.next.join('\n');
		problem = '';
		await tick();
		box?.focus();
		box?.setSelectionRange(about.length, about.length);
	}
	/** A box as tall as what is in it. */
	function grow(node: HTMLTextAreaElement, _text: string) {
		const fit = () => {
			node.style.height = 'auto';
			// Nothing has a height until the pop-up is on screen.
			if (node.scrollHeight) node.style.height = `${node.scrollHeight}px`;
		};
		tick().then(fit);
		return { update: () => tick().then(fit) };
	}
	const typed = () => {
		if (!$composing) return;
		const text = updateText({ words: about, did: bullets(did), next: bullets(next) });
		keepDraft(draftKey($composing), text && text !== updateText(updateParts($composing.was)) ? text : null, { was: $composing.was });
	};
	function close() {
		composing.set(null);
		from?.focus();
	}
	function post() {
		if (!$composing || !project || !ready) return;
		problem = savePulse(project.id, $composing.due, words, $composing.was) ?? '';
		if (problem) return;
		keepDraft(draftKey($composing), null);
		posted.set({ id: Date.now(), text: editing ? 'Your changes are saved.' : hidden ? 'Your brief is posted.' : 'Your brief is in everyone’s Home feed.' });
		clearTimeout(timer);
		timer = setTimeout(() => posted.set(null), 6000);
		close();
	}
	function keys(event: KeyboardEvent) {
		if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) post();
	}
	const modal = (node: HTMLDialogElement) => node.showModal();
</script>

{#if $composing && project && $me}
	<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
	<dialog use:modal aria-label={editing ? 'Edit brief' : `Write the brief for ${project.name}`} transition:scale={{ start: 0.96, duration: 180, easing: cubicOut }}
		on:cancel|preventDefault={close} on:click|self={close} on:keydown={keys}>
		<form on:submit|preventDefault={post}>
			<header>
				<button type="button" class="shut" aria-label="Close" title="Close. What you wrote is kept." on:click={close}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
				<strong>{project.name} brief</strong>
			</header>
			<div class="write">
				<Avatar id={$me.id} name={$me.name} />
				<div class="field">
					<span class="to"><i class="fa-solid {hidden ? 'fa-lock' : 'fa-earth-americas'}" aria-hidden="true"></i>{hidden ? 'Only people who can see this project' : 'Everyone’s Home feed'}</span>
					<textarea class="about" bind:this={box} bind:value={about} on:input={typed} use:grow={about} maxlength={PULSE_LENGTH} rows="3" aria-label="Your brief" placeholder="Two or three sentences, starting with “We”"></textarea>
					<label><span>{DID}</span><textarea bind:value={did} on:input={typed} use:grow={did} maxlength={PULSE_LENGTH} rows="3" placeholder="One thing on each line"></textarea></label>
					<label><span>{NEXT}</span><textarea bind:value={next} on:input={typed} use:grow={next} maxlength={PULSE_LENGTH} rows="2" placeholder="One thing on each line"></textarea></label>
				</div>
			</div>
			{#if words}
				<div class="look" transition:fade={{ duration: 140 }}>
					<span class="p-small p-muted">How it looks in the feed</span>
					<div class="card">
						<Avatar small id={$me.id} name={$me.name} />
						<div><div class="p-small p-muted"><span class="name">{$me.name}</span>, Biweekly Brief, just now</div><strong>{project.name}</strong><UpdateText text={words} /></div>
					</div>
				</div>
			{/if}
			{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
			<footer>
				<span class="p-small p-muted note">{hidden ? 'Posted with your name.' : 'Posted with your name for all of MAIA to read.'}</span>
				{#if words}
					<span class="count" class:low={left <= 100} title="{left} characters left">
						{#if left <= 100}<span class="p-num p-small">{left}</span>{/if}
						<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle class="fill" cx="12" cy="12" r="9" pathLength="1" stroke-dasharray="{Math.min(used, 1)} 1" /></svg>
					</span>
				{/if}
				<PostButton type="submit" label={editing ? 'Save' : 'Post'} title={editing ? 'Save your changes' : 'Post this brief. You can edit it later.'} disabled={!ready} />
			</footer>
		</form>
	</dialog>
{/if}

{#if $posted}
	{#key $posted.id}
		<div class="toast" role="status" in:fly={{ y: 20, duration: 220, easing: cubicOut }} out:fade={{ duration: 160 }}><span>{$posted.text}</span><a href="/portal/" on:click={() => posted.set(null)}>View</a></div>
	{/key}
{/if}

<style>
	dialog { width: min(600px, calc(100vw - 24px)); max-height: calc(100dvh - 48px); margin: min(9vh, 80px) auto auto; padding: 0; overflow: hidden; border: 1px solid color-mix(in srgb, var(--maia-ink) 14%, transparent); border-radius: var(--p-radius); color: var(--maia-ink); background: var(--maia-card); box-shadow: 0 16px 48px rgb(0 0 0 / 0.4); }
	dialog::backdrop { background: rgb(10 8 16 / 0.6); animation: dim 180ms ease; }
	@keyframes dim { from { opacity: 0; } }
	form { display: flex; flex-direction: column; max-height: calc(100dvh - 50px); }
	header { display: flex; align-items: center; gap: 12px; padding: 10px 16px 6px 10px; }
	header strong { font-weight: 600; font-size: 15px; }
	.shut { width: 36px; height: 36px; border-radius: 50%; font-size: 17px; transition: background-color 140ms ease; }
	.shut:hover { background: var(--p-hover); }
	.write { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; padding: 8px 18px 4px; min-height: 0; overflow-y: auto; }
	.write :global(.p-avatar) { width: 40px; height: 40px; font-size: 14px; }
	.field { min-width: 0; }
	.to { display: inline-flex; align-items: center; gap: 7px; padding: 2px 9px; border-radius: var(--p-radius); border: 1px solid color-mix(in srgb, var(--maia-accent) 60%, transparent); font-size: 13px; font-weight: 600; color: var(--maia-accent); }
	.to i { font-size: 12px; }
	label { display: block; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--maia-border); }
	label span { font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	textarea { display: block; width: 100%; margin-top: 4px; padding: 0; border: 0; outline: 0; box-shadow: none; resize: none; overflow: hidden; background: transparent; color: inherit; font: inherit; font-size: 16px; line-height: 1.5; min-height: 48px; }
	.about { margin-top: 10px; min-height: 81px; font-size: 18px; }
	textarea:focus { outline: 0; border: 0; box-shadow: none; }
	textarea::placeholder { color: var(--maia-muted); opacity: 1; }
	.look { padding: 4px 18px 12px 70px; }
	.card { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; margin-top: 6px; padding: 14px; max-height: 190px; overflow-y: auto; border: 1px solid var(--maia-border); border-radius: var(--p-radius); }
	.card strong { font-weight: 600; }
	.card .name { color: var(--maia-accent); }
	.card :global(.update) { margin-top: 4px; font-size: 14.5px; }
	form > .p-error { margin: 0; padding: 0 18px 10px 70px; }
	footer { display: flex; align-items: center; gap: 14px; padding: 12px 16px 12px 18px; border-top: 1px solid var(--maia-border); }
	.note { flex: 1; min-width: 0; }
	.count { display: inline-flex; align-items: center; gap: 6px; }
	.count svg { rotate: -90deg; }
	circle { fill: none; stroke: var(--maia-border); stroke-width: 2.4; }
	.fill { stroke: var(--maia-accent); }
	.low { color: var(--p-warn); }
	.low .fill { stroke: var(--p-warn); }
	.toast { position: fixed; z-index: 95; left: 50%; bottom: 104px; translate: -50% 0; display: flex; align-items: center; gap: 20px; width: max-content; max-width: calc(100vw - 32px); padding: 13px 20px; border-radius: var(--p-radius); font-weight: 600; font-size: 15px; color: #fff; background: var(--maia-action); box-shadow: 0 8px 28px rgb(0 0 0 / 0.35); }
	.toast a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
	@media (max-width: 560px) { .look { padding-left: 18px; } form > .p-error { padding-left: 18px; } dialog { margin-top: 12px; } }
	@media (prefers-reduced-motion: reduce) { dialog::backdrop { animation: none; } }
</style>
