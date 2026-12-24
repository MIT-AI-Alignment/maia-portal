<script lang="ts">
	// Writing a forum post, or changing one: a link, a title and the text, which the link's article fills in.
	import { createEventDispatcher } from 'svelte';
	import { MAX_POST, type Post } from '$lib/portal/model';
	import { db, peopleById } from '$lib/portal/store';
	import { keepDraft, keptDraft } from '$lib/portal/drafts';
	import { ago } from '$lib/portal/format';
	import { originalPost } from '$lib/portal/sameArticle';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Who from '$lib/portal/components/Who.svelte';

	/** The post being changed; without one, a new post is written. */
	export let post: Post | undefined = undefined;
	const dispatch = createEventDispatcher<{ save: { title: string; text: string; url?: string; published?: string }; cancel: void }>();

	const was = { title: post?.title ?? '', url: post?.source?.url ?? '', text: post?.paragraphs.join('\n\n') ?? '' };
	/** Unsent, it is there again when the form opens (drafts.ts). */
	const DRAFT = post ? `post:${post.id}` : 'post';
	const left = keptDraft<typeof was & { published?: { url: string; day?: string } }>(DRAFT, { ...was, published: post?.source && { url: post.source.url, day: post.source.date } }, { was });
	let { title, url, text } = left;
	$: keepDraft(DRAFT, title !== was.title || url !== was.url || text !== was.text ? { title, url, text, published } : null, { was });
	/** The post that already shared this article, which a new one leads to instead of being published. */
	$: original = post ? undefined : originalPost($db.posts, url);
	/** The day the article was published, for the link it was read from. */
	let published: { url: string; day?: string } | undefined = left.published;

	// Pasting or typing a link fills in the title and the article's text; anything already
	// typed in the summary is kept above it.
	let reading = false;
	let readError = '';
	let lastRead = '';
	async function readArticle(link = url.trim()) {
		if (!/^https?:\/\/\S+\.\S+/.test(link) || link === lastRead || (!post && originalPost($db.posts, link))) return;
		lastRead = link;
		reading = true;
		readError = '';
		try {
			const response = await fetch(`/portal/api/article?url=${encodeURIComponent(link)}`);
			const page = await response.json();
			if (!response.ok) throw new Error(page.message ?? 'That page could not be read.');
			url = page.url;
			published = { url, day: page.published };
			// A post made from a link is a linkpost, and says so.
			const name = title.trim() || page.title;
			if (!post) title = /^linkpost:/i.test(name) ? name : `Linkpost: ${name}`;
			const byline = [page.author, page.site].filter(Boolean).join(', ');
			const body = page.paragraphs.length ? page.paragraphs : page.description ? [page.description] : [];
			if (!body.length) throw new Error('Found the page, but no article text on it.');
			// A post being changed gets the article in place of what it had.
			text = [post ? '' : text.trim(), byline ? `From ${byline}.` : '', ...body].filter(Boolean).join('\n\n');
		} catch (problem) {
			readError = problem instanceof Error ? problem.message : 'That page could not be read.';
			lastRead = '';
		} finally {
			reading = false;
		}
	}
	function pasted(event: ClipboardEvent) {
		const link = event.clipboardData?.getData('text')?.trim();
		if (link && /^https?:\/\//.test(link)) setTimeout(() => readArticle(link));
	}

	function cancel() {
		keepDraft(DRAFT, null, { was });
		dispatch('cancel');
	}
	function save() {
		keepDraft(DRAFT, null, { was });
		const link = url.trim();
		dispatch('save', { title, text, url: link || undefined, published: published?.url === link ? published.day : undefined });
	}
</script>

<form class="p-card p-pad p-stack write" on:submit|preventDefault={save}>
	<label class="p-field">
		<span>Link to the article</span>
		<span class="paste">
			<input class="p-input" type="url" placeholder="Paste a link and the title and text fill in" bind:value={url} on:paste={pasted} on:change={() => !post && readArticle()} />
			<button title={post ? 'Replace the text below with the article at this link' : 'Read the article at this link into the post'} type="button" class="p-btn" disabled={reading || !url.trim()} on:click={() => ((lastRead = ''), readArticle())}>
				{#if reading}<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Reading{:else}<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Fill in{/if}
			</button>
		</span>
		{#if readError}<span class="p-error">{readError}</span>{/if}
	</label>
	{#if original}
		<div class="original" role="status">
			<Avatar peek id={original.authorId} name={$peopleById.get(original.authorId)?.name ?? '?'} />
			<div>
				<div class="p-small p-muted">Already on the forum, shared by <Who id={original.authorId} /> {ago(original.createdAt)}</div>
				<a class="p-link" href="/portal/forum/{original.id}/">{original.title}</a>
			</div>
		</div>
	{/if}
	<label class="p-field"><span>Title</span><input class="p-input" bind:value={title} required /></label>
	<label class="p-field">
		<span>Your take, then the article’s text</span>
		<textarea class="p-input" rows={post ? 16 : 8} bind:value={text} required></textarea>
	</label>
	<div>
		<button title={post ? 'Save the changes to this post' : 'Post this to the forum'} class="p-btn primary" type="submit" disabled={!!original}>{post ? 'Save' : 'Publish'}</button>
		<button title="{post ? 'Close and leave the post as it was' : 'Close and delete what you wrote'}" class="p-btn quiet" type="button" on:click={cancel}>Cancel</button>
	</div>
</form>

<style>
	.write { max-width: 760px; }
	.original { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 4px; background: color-mix(in srgb, var(--maia-accent) 12%, transparent); }
	.paste { display: flex; gap: 8px; }
	.paste .p-btn { height: auto; flex: none; }
</style>
