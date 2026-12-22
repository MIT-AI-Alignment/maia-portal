<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { addPost, db, me, peopleById } from '$lib/portal/store';
	import { can, pollOpen } from '$lib/portal/model';
	import { ago } from '$lib/portal/format';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Polls from './Polls.svelte';
	import Forecasts from './Forecasts.svelte';

	// Posts: articles members shared, to read and discuss. Polls: questions with a few answers to pick from.
	// Forecasts: yes-or-no questions people give a probability for, scored when they resolve.
	type Tab = 'posts' | 'polls' | 'forecasts';
	const asked = $page.url.searchParams.get('tab');
	let tab: Tab = asked === 'polls' || asked === 'forecasts' ? asked : 'posts';
	let askingPoll = false;
	let askingQuestion = false;
	const nowIso = new Date().toISOString();
	$: openPolls = $db.polls.filter(p => pollOpen(p, nowIso)).length;
	$: openQuestions = $db.questions.filter(q => q.outcome === undefined).length;
	// Members ask forecasting questions; anyone asks a poll.
	$: canAskQuestion = can($me?.role, 'jobs');
	const INTRO: Record<Tab, string> = {
		posts: 'Post any article you find interesting: paste its link and the post fills itself in. Everyone can comment, highlight passages and react to what others marked.',
		polls: 'Ask a question with a few answers to pick from, open to a role and up. Results show once you answer.',
		forecasts: 'Yes-or-no questions about AI and MAIA. Give each one a probability, which you can change until the question closes. When it resolves, your forecast is scored against everyone else’s.'
	};
	// The tab is kept in the address, so a link or a reload opens the same one.
	function pick(next: Tab) {
		tab = next;
		const url = new URL($page.url);
		if (next === 'posts') url.searchParams.delete('tab');
		else url.searchParams.set('tab', next);
		url.hash = '';
		history.replaceState(history.state, '', url);
	}

	let writing = false;
	let title = '';
	let url = '';
	let text = '';
	/** The day the article was published, for the link it was read from. */
	let published: { url: string; day?: string } | undefined;

	$: canPost = can($me?.role, 'post');
	$: posts = $db.posts.map(post => {
		const comments = $db.comments.filter(c => c.postId === post.id);
		return {
			post, comments: comments.length,
			marks: $db.annotations.filter(a => a.postId === post.id).length,
			latest: comments.reduce((latest, c) => (c.createdAt > latest ? c.createdAt : latest), post.createdAt)
		};
	}).sort((a, b) => b.latest.localeCompare(a.latest));

	// Pasting or typing a link fills in the title and the article's text; anything already
	// typed in the summary is kept above it.
	let reading = false;
	let readError = '';
	let lastRead = '';
	async function readArticle(link = url.trim()) {
		if (!/^https?:\/\/\S+\.\S+/.test(link) || link === lastRead) return;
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
			title = /^linkpost:/i.test(name) ? name : `Linkpost: ${name}`;
			const byline = [page.author, page.site].filter(Boolean).join(', ');
			const body = page.paragraphs.length ? page.paragraphs : page.description ? [page.description] : [];
			if (!body.length) throw new Error('Found the page, but no article text on it.');
			text = [text.trim(), byline ? `From ${byline}.` : '', ...body].filter(Boolean).join('\n\n');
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

	function publish() {
		const id = addPost(title, text, url.trim() || undefined, published?.url === url.trim() ? published.day : undefined);
		if (id) goto(`/portal/forum/${id}/`);
	}
</script>

<svelte:head><title>Forum | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Forum<PageHelp /></h1>
		</div>
	</div>

	<div class="bar">
		<div class="p-tabs" role="tablist">
			<button role="tab" title="Articles members shared, to read and discuss" aria-selected={tab === 'posts'} on:click={() => pick('posts')}>Posts ({posts.length})</button>
			<button role="tab" title="Polls: pick one answer" aria-selected={tab === 'polls'} on:click={() => pick('polls')}>Polls ({openPolls})</button>
			<button role="tab" title="Yes-or-no questions you give a probability for" aria-selected={tab === 'forecasts'} on:click={() => pick('forecasts')}>Forecasts ({openQuestions})</button>
		</div>
		{#if tab === 'posts' && canPost && !writing}<button title="Write a post for the forum" type="button" class="p-btn primary small" on:click={() => (writing = true)}>New post</button>{/if}
		{#if tab === 'polls' && !askingPoll}<button title="Ask a poll" type="button" class="p-btn primary small" on:click={() => (askingPoll = true)}>New poll</button>{/if}
		{#if tab === 'forecasts' && canAskQuestion && !askingQuestion}<button title="Ask a yes-or-no question for people to forecast" type="button" class="p-btn primary small" on:click={() => (askingQuestion = true)}>Ask a question</button>{/if}
	</div>

	{#if tab === 'polls'}
		<Polls bind:asking={askingPoll} />
	{:else if tab === 'forecasts'}
		<Forecasts bind:asking={askingQuestion} />
	{:else}
	{#if writing}
		<form class="p-card p-pad p-stack write" on:submit|preventDefault={publish}>
			<label class="p-field">
				<span>Link to the article</span>
				<span class="paste">
					<input class="p-input" type="url" placeholder="Paste a link and the title and text fill in" bind:value={url} on:paste={pasted} on:change={() => readArticle()} />
					<button title="Read the article at this link into the post" type="button" class="p-btn" disabled={reading || !url.trim()} on:click={() => ((lastRead = ''), readArticle())}>
						{#if reading}<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Reading{:else}<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Fill in{/if}
					</button>
				</span>
				{#if readError}<span class="p-error">{readError}</span>{/if}
			</label>
			<label class="p-field"><span>Title</span><input class="p-input" bind:value={title} required /></label>
			<label class="p-field">
				<span>Your take, then the article’s text</span>
				<textarea class="p-input" rows="8" bind:value={text} required></textarea>
			</label>
			<div>
				<button title="Post this to the forum" class="p-btn primary" type="submit" disabled={!title.trim() || !text.trim()}>Publish</button>
				<button title="Close without posting" class="p-btn quiet" type="button" on:click={() => (writing = false)}>Cancel</button>
			</div>
		</form>
	{/if}

	<ul class="p-card p-list posts">
		{#each posts as item (item.post.id)}
			{@const author = $peopleById.get(item.post.authorId)}
			<li>
				<a href="/portal/forum/{item.post.id}/">
					<span class="title">{item.post.title}</span>
					<span class="excerpt p-muted">{item.post.paragraphs[0]}</span>
				</a>
				<div class="meta p-small p-muted">
					{#if item.post.byline}{item.post.byline},{:else}<Avatar name={author?.name ?? '?'} small /> {author?.name},{/if}
					{item.comments} {item.comments === 1 ? 'comment' : 'comments'}, {item.marks} {item.marks === 1 ? 'highlight' : 'highlights'}, active {ago(item.latest)}
				</div>
			</li>
		{:else}
			<li class="p-muted">No posts yet.</li>
		{/each}
	</ul>
	{/if}
</div>

<style>
	.intro { max-width: 60ch; }
	.paste { display: flex; gap: 8px; }
	.paste .p-btn { height: auto; flex: none; }
	.posts { margin-top: 20px; }
	/* Posts read best in a column; the tab bar above spans the page for the forecasts' two columns. */
	.posts, .write { max-width: 760px; }
	.bar + .posts { margin-top: 0; }
	/* Tabs and the tab's one action share a line. */
	.bar { display: flex; align-items: center; gap: 16px; border-bottom: 1px solid var(--maia-border); margin-bottom: 20px; }
	.bar .p-tabs { flex: 1; min-width: 0; border-bottom: 0; margin-bottom: 0; }
	.bar > .p-btn { flex: none; }
	/* On a phone the three tabs need the whole row, so the action sits on its own line above them. */
	@media (max-width: 560px) {
		.bar { flex-wrap: wrap-reverse; justify-content: flex-end; row-gap: 8px; }
		.bar .p-tabs { flex-basis: 100%; }
	}
	.posts li { padding: 14px 16px; }
	.title { display: block; font-weight: 650; font-size: 16px; }
	a:hover .title { color: var(--maia-accent); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 2px; }
	.meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
</style>
