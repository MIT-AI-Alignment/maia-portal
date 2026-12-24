<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { tick } from 'svelte';
	import { page } from '$app/stores';
	import { addAnnotation, addComment, db, editPost, me, peopleById, removeAnnotation } from '$lib/portal/store';
	import { REACTIONS, REACTION_HELP, REACTION_ICONS, REACTION_LIST, editsPost, type Annotation, type ReactionKey } from '$lib/portal/model';
	import { keepDraft, keptDraft } from '$lib/portal/drafts';
	import { ago, shortDay } from '$lib/portal/format';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import PostForm from '../PostForm.svelte';
	import CommentThread from '$lib/portal/components/CommentThread.svelte';

	$: post = $db.posts.find(p => p.id === $page.params.id);
	$: author = post && $peopleById.get(post.authorId);
	$: annotations = post ? $db.annotations.filter(a => a.postId === post.id) : [];
	$: comments = post ? $db.comments.filter(c => c.postId === post.id) : [];

	let editing = false;
	function saveEdit(event: CustomEvent<{ title: string; text: string; url?: string; published?: string }>) {
		if (!post) return;
		const { title, text, url, published } = event.detail;
		editPost(post.id, title, text, url, published);
		editing = false;
	}

	// An article's headings are kept as plain paragraphs: short lines that do not end like a sentence.
	const isHeading = (text: string, index: number, all: string[]) =>
		text.length <= 90 && index < all.length - 1 && /^[A-Z0-9“"]/.test(text) && !/[.,:;!…)”"]$/.test(text);

	let sort: 'top' | 'new' = 'top';
	const karma = (votes: Record<string, number>) => Object.values(votes).reduce((sum, value) => sum + value, 0);
	$: roots = comments.filter(c => !c.parentId).sort((a, b) =>
		sort === 'top' ? karma(b.votes) - karma(a.votes) || a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));

	// --- Highlights ----------------------------------------------------------
	// Paragraph text is cut at every annotation boundary; a segment is marked when
	// at least one annotation covers it.
	type Segment = { text: string; ids: string[] };
	function segments(text: string, list: Annotation[]): Segment[] {
		const cuts = [...new Set([0, text.length, ...list.flatMap(a => [a.start, a.end])])]
			.filter(cut => cut >= 0 && cut <= text.length).sort((a, b) => a - b);
		return cuts.slice(0, -1).map((from, index) => ({
			text: text.slice(from, cuts[index + 1]),
			ids: list.filter(a => a.start <= from && a.end >= cuts[index + 1]).map(a => a.id)
		}));
	}

	// Margin entries: annotations on the same span are shown together.
	type Group = { key: string; start: number; end: number; quote: string; items: Annotation[] };
	function groups(text: string, list: Annotation[]): Group[] {
		const map = new Map<string, Group>();
		for (const a of [...list].sort((x, y) => x.start - y.start || x.createdAt.localeCompare(y.createdAt))) {
			const key = `${a.para}:${a.start}:${a.end}`;
			if (!map.has(key)) map.set(key, { key, start: a.start, end: a.end, quote: text.slice(a.start, a.end), items: [] });
			map.get(key)!.items.push(a);
		}
		return [...map.values()];
	}
	const reactionCounts = (items: Annotation[]) =>
		(Object.keys(REACTIONS) as ReactionKey[])
			.map(key => ({ key, who: items.filter(a => a.reaction === key).map(a => a.authorId) }))
			.filter(entry => entry.who.length);

	let active: string[] = []; // annotation ids emphasised by hovering the text or the margin

	// --- Selection toolbar ---------------------------------------------------
	let pending: { para: number; start: number; end: number; quote: string; x: number; y: number } | null = null;
	let noting = false;
	let note = '';
	// A comment and a margin note not sent yet are there again (drafts.ts).
	let draftOf = '';
	let composer: HTMLTextAreaElement;
	let draft = '';
	let quote = '';

	$: if (post && draftOf !== post.id) {
		draftOf = post.id;
		({ draft, quote } = keptDraft(`comment:${post.id}`, { draft: '', quote: '' }));
		editing = !!keptDraft<object | null>(`post:${post.id}`, null, { was: { title: post.title, url: post.source?.url ?? '', text: post.paragraphs.join('\n\n') } });
	}
	$: if (draftOf) keepDraft(`comment:${draftOf}`, draft.trim() || quote ? { draft, quote } : null);

	function readSelection() {
		if (noting) return;
		const selection = window.getSelection();
		if (!selection || selection.isCollapsed || !selection.rangeCount) return (pending = null);
		const range = selection.getRangeAt(0);
		const element = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('[data-para]');
		const paragraph = element(range.startContainer);
		if (!paragraph || paragraph !== element(range.endContainer)) return (pending = null);
		const before = document.createRange();
		before.selectNodeContents(paragraph);
		before.setEnd(range.startContainer, range.startOffset);
		const raw = range.toString();
		const start = before.toString().length + (raw.length - raw.trimStart().length);
		const text = raw.trim();
		if (text.length < 3) return (pending = null);
		const box = range.getBoundingClientRect();
		// Keep the toolbar (about 600px wide, wrapping on phones) inside the viewport.
		const half = Math.min(300, window.innerWidth / 2 - 8);
		pending = {
			para: Number(paragraph.dataset.para), start, end: start + text.length, quote: text,
			x: Math.min(Math.max(box.left + box.width / 2, half + 8), window.innerWidth - half - 8), y: box.top
		};
	}

	$: if (draftOf && noting) keepDraft(`note:${draftOf}`, note.trim() ? note : null);
	function startNote() {
		note = keptDraft(`note:${draftOf}`, '');
		noting = true;
	}
	/** Escape closes the note and keeps its words for the next one on this post. */
	function leaveNote() {
		noting = false;
		clear();
	}
	function clear() {
		if (noting) keepDraft(`note:${draftOf}`, null);
		pending = null;
		noting = false;
		note = '';
		window.getSelection()?.removeAllRanges();
	}
	function addReaction(reaction: ReactionKey) {
		if (!pending || !post) return;
		addAnnotation({ postId: post.id, para: pending.para, start: pending.start, end: pending.end, reaction });
		clear();
	}
	function saveNote() {
		if (!pending || !post || !note.trim()) return;
		addAnnotation({ postId: post.id, para: pending.para, start: pending.start, end: pending.end, note: note.trim() });
		clear();
	}
	async function quoteInComment() {
		if (!pending) return;
		quote = pending.quote;
		clear();
		await tick();
		composer.focus();
		composer.scrollIntoView({ block: 'center', behavior: 'smooth' });
	}
	function toggleGroupReaction(group: Group, reaction: ReactionKey) {
		if (!post) return;
		addAnnotation({ postId: post.id, para: Number(group.key.split(':')[0]), start: group.start, end: group.end, reaction });
	}
	function send() {
		if (!post || !draft.trim()) return;
		addComment(post.id, draft, quote ? { quote } : {});
		draft = '';
		quote = '';
	}
</script>

<svelte:head><title>{post?.title ?? 'Post'} | MAIA portal</title></svelte:head>
<svelte:document on:selectionchange={() => { if (!window.getSelection()?.toString()) { if (!noting) pending = null; } }} />

<div class="p-page">
	<a class="p-back" href="/portal/forum/">Forum</a>
	{#if !post}
		<p class="p-card p-empty">This post does not exist.</p>
	{:else if editing}
		<h1 class="edit-head">Edit post</h1>
		<PostForm {post} on:save={saveEdit} on:cancel={() => (editing = false)} />
	{:else}
		<header class="post-head">
			<h1>{post.title}<PageHelp /></h1>
			<div class="byline">
				{#if post.byline}
					<strong>{post.byline}</strong>
					<Avatar peek id={author?.id} name={author?.name ?? '?'} small />
					<span class="p-muted p-small">Shared by <Who id={author?.id} /> {ago(post.createdAt)}</span>
				{:else}
					<Avatar peek id={author?.id} name={author?.name ?? '?'} small />
					<strong><Who id={author?.id} /></strong>
					{#if author}<RoleTag role={author.role} />{/if}
					<span class="p-muted p-small">{post.source ? 'Shared ' : ''}{ago(post.createdAt)}</span>
				{/if}
				{#if post.source}
					<a class="p-link p-small" href={post.source.url} target="_blank" rel="noopener">Original: {post.source.label}</a>
					{#if post.source.date}<span class="p-muted p-small">Published {shortDay(post.source.date)}</span>{/if}
				{/if}
				<Heart on="post:{post.id}" />
				{#if editsPost(post, $me)}<button title="Change this post's title, link or text" type="button" class="p-btn small" on:click={() => (editing = true)}>Edit</button>{/if}
			</div>
		</header>


		<!-- svelte-ignore a11y-no-static-element-interactions -->
		<div class="article" on:mouseup={readSelection} on:keyup={readSelection} on:touchend={readSelection}>
			{#each post.paragraphs as text, index}
				{@const here = annotations.filter(a => a.para === index)}
				<div class="line">
					<!-- Segments must stay on one line: paragraph offsets count text characters. -->
					<p data-para={index} class:heading={!!post.source && isHeading(text, index, post.paragraphs)}>{#each segments(text, here) as segment}{#if segment.ids.length}<mark class:active={segment.ids.some(id => active.includes(id))} on:mouseenter={() => (active = segment.ids)} on:mouseleave={() => (active = [])}>{segment.text}</mark>{:else}{segment.text}{/if}{/each}</p>
					<div class="margin">
						{#each groups(text, here) as group (group.key)}
							{@const ids = group.items.map(a => a.id)}
							<!-- svelte-ignore a11y-no-static-element-interactions -->
							<div class="note" class:active={ids.some(id => active.includes(id))} on:mouseenter={() => (active = ids)} on:mouseleave={() => (active = [])}>
								<div class="reactions">
									{#each reactionCounts(group.items) as entry}
										<button
											type="button" class="reaction" class:on={!!$me && entry.who.includes($me.id)}
											title="{REACTIONS[entry.key]}: {entry.who.map(id => $peopleById.get(id)?.name ?? id).join(', ')}" aria-label="{REACTIONS[entry.key]}, {entry.who.length}"
											on:click={() => toggleGroupReaction(group, entry.key)}
										><i class={REACTION_ICONS[entry.key]} aria-hidden="true"></i> <span class="p-num">{entry.who.length}</span></button>
									{/each}
								</div>
								{#each group.items.filter(a => a.note) as item (item.id)}
									<div class="note-body">
										<span class="who"><Who id={item.authorId} /></span>
										{item.note}
										{#if item.authorId === $me?.id}
											<button title="Delete this highlight or note" type="button" class="remove" on:click={() => removeAnnotation(item.id)}>Delete</button>
										{/if}
									</div>
								{/each}
							</div>
						{/each}
					</div>
				</div>
			{/each}
		</div>

		<section class="discussion">
			<div class="p-row">
				<h2>{comments.length} {comments.length === 1 ? 'comment' : 'comments'}</h2>
				<div class="sort">
					<button title="Most upvoted comments first" type="button" class:on={sort === 'top'} on:click={() => (sort = 'top')}>Top</button>
					<button title="Newest comments first" type="button" class:on={sort === 'new'} on:click={() => (sort = 'new')}>New</button>
				</div>
			</div>
			<form class="composer" on:submit|preventDefault={send}>
				{#if quote}
					<blockquote>{quote} <button title="Drop the quoted text from your comment" type="button" class="remove" on:click={() => (quote = '')}>Remove quote</button></blockquote>
				{/if}
				<textarea class="p-input" bind:this={composer} bind:value={draft}></textarea>
				<div><button title="Post your comment under this post" class="p-btn primary" type="submit" disabled={!draft.trim()}>Comment</button></div>
			</form>
			{#each roots as comment (comment.id)}
				<div class="root"><CommentThread {comment} /></div>
			{/each}
		</section>
	{/if}
</div>

{#if pending}
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="toolbar p-card" style="left: {pending.x}px; top: {pending.y}px" on:mousedown={event => { if (!noting) event.preventDefault(); }}>
		{#if noting}
			<form on:submit|preventDefault={saveNote}>
				<!-- svelte-ignore a11y-autofocus -->
				<input class="p-input" bind:value={note} placeholder="Margin note" autofocus on:keydown={event => event.key === 'Escape' && leaveNote()} />
				<button title="Save what you wrote" class="p-btn primary small" type="submit" disabled={!note.trim()}>Save</button>
				<button title="Close and delete what you wrote" class="p-btn quiet small" type="button" on:click={clear}>Cancel</button>
			</form>
		{:else}
			{#each REACTION_LIST as [key, label]}
				<button type="button" class="icon" title={label} aria-label={label} on:click={() => addReaction(key)}><i class={REACTION_ICONS[key]} aria-hidden="true"></i></button>
			{/each}
			<details class="legend">
				<summary title="What the symbols mean" aria-label="What the symbols mean"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></summary>
				<ul>
					{#each REACTION_LIST as [key, label]}
						<li><i class={REACTION_ICONS[key]} aria-hidden="true"></i><span><strong>{label}</strong> {REACTION_HELP[key]}</span></li>
					{/each}
				</ul>
			</details>
			<span class="divider"></span>
			<button title="Add a note in the margin beside the text you selected" type="button" on:click={startNote}><i class="fa-regular fa-note-sticky" aria-hidden="true"></i> Note</button>
			<button title="Quote the selected text in a new comment" type="button" on:click={quoteInComment}><i class="fa-solid fa-quote-left" aria-hidden="true"></i> Quote</button>
		{/if}
	</div>
{/if}

<style>
	.post-head { margin: 12px 0 8px; max-width: 720px; }
	.post-head h1 { font-size: 26px; line-height: 1.25; }
	.toolbar .icon { width: 30px; text-align: center; }
	.legend { position: relative; }
	.legend summary { list-style: none; cursor: pointer; padding: 4px 8px; color: var(--maia-muted); border-radius: 4px; }
	.legend summary::-webkit-details-marker { display: none; }
	.legend summary:hover { color: var(--maia-ink); }
	.legend ul {
		position: absolute; z-index: 5; top: calc(100% + 6px); left: 0; width: 280px; margin: 0; padding: 8px 10px; list-style: none;
		background: var(--maia-card); border: 1px solid var(--maia-border); border-radius: var(--p-radius); box-shadow: 0 10px 28px -12px rgb(0 0 0 / 0.45);
	}
	.legend li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 8px; padding: 4px 0; font-size: 13px; font-weight: 400; white-space: normal; }
	.legend li i { color: var(--maia-accent); padding-top: 3px; text-align: center; }
	.legend strong { font-weight: 600; }
	.byline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
	strong { font-weight: 600; }
	.hint { margin: 0 0 20px; }

	.line { display: grid; grid-template-columns: minmax(0, 660px) minmax(0, 280px); gap: 28px; }
	.line p { margin: 0 0 18px; font-size: 16.5px; line-height: 1.7; }
	.line p.heading { margin-top: 14px; margin-bottom: 10px; font-size: 18px; line-height: 1.4; font-weight: 650; }
	.edit-head { margin: 12px 0 16px; font-size: 26px; }
	mark { background: var(--p-mark); color: inherit; border-radius: 2px; cursor: default; box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--maia-accent) 55%, transparent); }
	mark.active { background: var(--p-mark-strong); }
	.margin { display: flex; flex-direction: column; gap: 8px; padding-bottom: 12px; }
	.note { align-self: flex-start; padding: 8px 10px; border-radius: var(--p-radius); background: color-mix(in srgb, var(--maia-ink) 5%, transparent); font-size: 13px; line-height: 1.45; }
	.note.active { background: var(--p-mark); }
	.reactions { display: flex; flex-wrap: wrap; gap: 4px; }
	.reactions:not(:empty) + .note-body { margin-top: 6px; }
	.reaction { padding: 0 6px; border: 1px solid var(--maia-border); border-radius: 4px; font-size: 12px; }
	.reaction.on { border-color: var(--maia-accent); background: var(--p-mark); }
	.note-body + .note-body { margin-top: 6px; }
	.who { font-weight: 600; margin-right: 4px; }
	.remove { color: var(--maia-muted); font-size: 12px; text-decoration: underline; text-underline-offset: 2px; margin-left: 4px; }

	.discussion { max-width: 660px; margin-top: 16px; padding-top: 20px; border-top: 1px solid var(--maia-border); }
	.sort { display: flex; gap: 12px; font-size: 13px; font-weight: 600; color: var(--maia-muted); }
	.sort .on { color: var(--maia-ink); text-decoration: underline; text-underline-offset: 4px; text-decoration-color: var(--maia-accent); }
	.composer { display: flex; flex-direction: column; gap: 8px; margin: 14px 0 6px; }
	blockquote { margin: 0; padding: 6px 10px; border-radius: var(--p-radius); background: color-mix(in srgb, var(--maia-ink) 5%, transparent); color: var(--maia-muted); font-size: 14px; }
	.root { padding-bottom: 14px; }
	.root:last-child { border-bottom: 0; }

	.toolbar {
		position: fixed; z-index: 40; transform: translate(-50%, calc(-100% - 8px)); display: flex; align-items: center; gap: 2px;
		padding: 4px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14); font-size: 13px; max-width: calc(100vw - 16px); flex-wrap: wrap;
	}
	.toolbar > button { padding: 4px 8px; border-radius: 4px; font-weight: 600; white-space: nowrap; }
	.toolbar > button:hover { background: var(--p-hover); color: var(--maia-accent); }
	.toolbar .divider { width: 1px; align-self: stretch; background: var(--maia-border); margin: 2px 4px; }
	.toolbar form { display: flex; gap: 6px; align-items: center; }
	.toolbar input { width: 260px; min-height: 28px; padding: 2px 8px; font-size: 13px; }

	@media (max-width: 980px) {
		.line { grid-template-columns: minmax(0, 1fr); gap: 0; }
		.margin { margin: -8px 0 18px; }
		.margin:not(:has(.note)) { display: none; }
	}
</style>
