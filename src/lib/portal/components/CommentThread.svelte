<script lang="ts">
	import Who from './Who.svelte';
	import { REACTIONS, REACTION_LIST, type Comment, type ReactionKey } from '../model';
	import { addComment, db, karmaOf, me, peopleById, react, vote } from '../store';
	import { keepDraft, keptDraft } from '../drafts';
	import { SCORE_FLOOR, scoreOf } from '../karma';
	import { ago } from '../format';
	import Avatar from './Avatar.svelte';
	import RoleTag from './RoleTag.svelte';

	export let comment: Comment;
	export let depth = 0;

	// A reply not sent yet is there again, with its box open (drafts.ts).
	let reply = keptDraft(`reply:${comment.id}`, '');
	let replying = !!reply;
	/** Opened by hand just now, so the cursor goes in it. */
	let pressed = false;
	$: keepDraft(`reply:${comment.id}`, reply.trim() ? reply : null);
	let menu: HTMLDetailsElement;

	$: author = $peopleById.get(comment.authorId);
	$: score = scoreOf(comment);
	$: mine = $me ? comment.votes[$me.id] : undefined;
	$: replies = $db.comments.filter(c => c.parentId === comment.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
	$: used = (Object.keys(REACTIONS) as ReactionKey[]).filter(key => comment.reactions[key]?.length);

	function send() {
		if (!reply.trim()) return;
		addComment(comment.postId, reply, { parentId: comment.id });
		reply = '';
		replying = false;
	}
	function pick(key: ReactionKey) {
		react(comment.id, key);
		menu.open = false;
	}
</script>

<article class="comment" id="c-{comment.id}" class:nested={depth > 0}>
	<div class="meta">
		<Avatar peek id={author?.id} name={author?.name ?? '?'} small />
		<strong><Who id={author?.id} fallback="Former member" /></strong>
		{#if author}<span class="p-small p-muted" title="Karma: the votes on everything {author.name.split(' ')[0]} has written here">{$karmaOf.get(author.id) ?? 0} karma</span>{/if}
		{#if author}<RoleTag role={author.role} />{/if}
		<span class="p-small p-muted">{ago(comment.createdAt)}</span>
	</div>
	{#if comment.quote}<blockquote>{comment.quote}</blockquote>{/if}
	<p class="body">{comment.body}</p>
	<div class="actions">
		<span class="votes">
			<button title="Vote this comment up" type="button" class:on={mine === 1} on:click={() => vote(comment.id, 1)} aria-label="Upvote" aria-pressed={mine === 1}><i class="fa-solid fa-chevron-up"></i></button>
			<span class="p-num" title="Upvotes less downvotes. It cannot go below {SCORE_FLOOR}.">{score}</span>
			<button title="Vote this comment down" type="button" class:on={mine === -1} disabled={score <= SCORE_FLOOR && mine !== -1} on:click={() => vote(comment.id, -1)} aria-label="Downvote" aria-pressed={mine === -1}><i class="fa-solid fa-chevron-down"></i></button>
		</span>
		{#each used as key}
			{@const who = comment.reactions[key] ?? []}
			<button
				type="button" class="reaction" class:on={!!$me && who.includes($me.id)} on:click={() => react(comment.id, key)}
				title={who.map(id => $peopleById.get(id)?.name ?? id).join(', ')}
			>{REACTIONS[key]} <span class="p-num">{who.length}</span></button>
		{/each}
		<details class="menu" bind:this={menu}>
			<summary class="link">React</summary>
			<div class="p-card options">
				{#each REACTION_LIST as [key, label]}
					<button type="button" on:click={() => pick(key)}>{label}</button>
				{/each}
			</div>
		</details>
		<button title="Write a reply under this comment" type="button" class="link" on:click={() => { pressed = true; replying = !replying; }}>Reply</button>
	</div>
	{#if replying}
		<form class="reply" on:submit|preventDefault={send}>
			<!-- svelte-ignore a11y-autofocus -->
			<textarea class="p-input" bind:value={reply} autofocus={pressed}></textarea>
			<div>
				<button title="Post your reply" class="p-btn primary small" type="submit" disabled={!reply.trim()}>Reply</button>
				<button title="Close and delete what you wrote" class="p-btn quiet small" type="button" on:click={() => { reply = ''; replying = false; }}>Cancel</button>
			</div>
		</form>
	{/if}
	{#each replies as child (child.id)}
		<svelte:self comment={child} depth={depth + 1} />
	{/each}
</article>

<style>
	.comment { padding: 14px 0 0; scroll-margin-top: 72px; }
	.comment.nested { margin: 12px 0 0 10px; padding: 0 0 0 14px; border-left: 2px solid var(--maia-border); }
	.meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
	strong { font-weight: 600; }
	.body { margin: 6px 0; white-space: pre-wrap; }
	blockquote { margin: 8px 0 0; padding: 6px 10px; border-radius: var(--p-radius); background: color-mix(in srgb, var(--maia-ink) 5%, transparent); color: var(--maia-muted); font-size: 14px; }
	.actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 13px; color: var(--maia-muted); }
	.votes { display: inline-flex; align-items: center; gap: 6px; }
	.votes button { font-size: 11px; padding: 2px; }
	.votes button.on, .votes button:hover { color: var(--maia-accent); }
	.reaction { padding: 1px 6px; border: 1px solid var(--maia-border); border-radius: 4px; color: var(--maia-ink); }
	.reaction.on { border-color: var(--maia-accent); background: var(--p-mark); }
	.link { font-weight: 600; cursor: pointer; list-style: none; }
	.link::-webkit-details-marker { display: none; }
	.link:hover { color: var(--maia-ink); }
	.menu { position: relative; }
	.options { position: absolute; z-index: 5; top: 22px; left: 0; display: flex; flex-direction: column; padding: 4px; min-width: 150px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12); }
	.options button { text-align: left; padding: 5px 8px; border-radius: 4px; color: var(--maia-ink); }
	.options button:hover { background: var(--p-hover); }
	.reply { margin-top: 10px; display: flex; flex-direction: column; gap: 8px; }
</style>
