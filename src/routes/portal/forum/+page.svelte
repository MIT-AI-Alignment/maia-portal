<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { addPost, db, me, peopleById } from '$lib/portal/store';
	import { can } from '$lib/portal/model';
	import { keptDraft } from '$lib/portal/drafts';
	import { ago } from '$lib/portal/format';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import PostForm from './PostForm.svelte';
	import Polls from './Polls.svelte';
	import { OPENS_SOON, MEMBER_QUESTIONS, postsOpen } from '$lib/portal/opening';
	import Forecasts from './Forecasts.svelte';

	// Posts: articles members shared, to read and discuss. Polls: questions with a few answers to pick from.
	// Forecasts: yes-or-no questions people give a probability for, scored when they resolve.
	type Tab = 'posts' | 'polls' | 'forecasts';
	// Posts and polls are open to exec alone for now (opening.ts), which leaves everyone else the forecasts.
	$: whole = postsOpen($me);
	$: asked = $page.url.searchParams.get('tab');
	let tab: Tab;
	$: tab = !whole || asked === 'forecasts' ? 'forecasts' : asked === 'polls' ? 'polls' : 'posts';
	let askingPoll = false;
	let askingQuestion = false;
	// Members ask forecasting questions; anyone asks a poll.
	$: canAskQuestion = can($me?.role, 'jobs');
	// The tab is kept in the address, so a link or a reload opens the same one.
	const pick = (next: Tab) => goto(next === 'posts' ? '/portal/forum/' : `/portal/forum/?tab=${next}`, { noScroll: true, keepFocus: true });

	// A post begun and not sent opens again (drafts.ts).
	let writing = !!keptDraft<object | null>('post', null, { was: { title: '', url: '', text: '' } });
	$: canPost = can($me?.role, 'post');
	$: posts = $db.posts.map(post => {
		const comments = $db.comments.filter(c => c.postId === post.id);
		return {
			post, comments: comments.length,
			marks: $db.annotations.filter(a => a.postId === post.id).length,
			latest: comments.reduce((latest, c) => (c.createdAt > latest ? c.createdAt : latest), post.createdAt)
		};
	}).sort((a, b) => b.latest.localeCompare(a.latest));

	function publish(event: CustomEvent<{ title: string; text: string; url?: string; published?: string }>) {
		const { title, text, url, published } = event.detail;
		const id = addPost(title, text, url, published);
		if (id) goto(`/portal/forum/${id}/`);
	}
</script>

<svelte:head><title>Forum | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>Forum<PageHelp /></h1>
		</div>
		{#if tab === 'posts' && canPost && !writing}<button title="Write a post for the forum" type="button" class="p-btn primary" on:click={() => (writing = true)}>New post</button>{/if}
		{#if tab === 'polls' && !askingPoll}<button title="Ask a poll" type="button" class="p-btn primary" on:click={() => (askingPoll = true)}>New poll</button>{/if}
		{#if MEMBER_QUESTIONS && tab === 'forecasts' && canAskQuestion && !askingQuestion}<button title="Ask a yes-or-no question for people to forecast" type="button" class="p-btn primary" on:click={() => (askingQuestion = true)}>Ask a question</button>{/if}
	</div>

	<div class="p-tabs" role="tablist">
		<button role="tab" title={whole ? 'Articles members shared, to read and discuss' : OPENS_SOON} disabled={!whole} aria-selected={tab === 'posts'} on:click={() => pick('posts')}>Posts</button>
		<button role="tab" title={whole ? 'Polls: pick one answer' : OPENS_SOON} disabled={!whole} aria-selected={tab === 'polls'} on:click={() => pick('polls')}>Polls</button>
		<button role="tab" title="Questions about what will happen, scored on a leaderboard" aria-selected={tab === 'forecasts'} on:click={() => pick('forecasts')}>Forecasts</button>
	</div>

	{#if tab === 'polls'}
		<Polls bind:asking={askingPoll} />
	{:else if tab === 'forecasts'}
		<Forecasts bind:asking={askingQuestion} />
	{:else}
	{#if writing}
		<PostForm on:save={publish} on:cancel={() => (writing = false)} />
	{/if}

	<ul class="p-card p-list posts">
		{#each posts as item (item.post.id)}
			{@const author = $peopleById.get(item.post.authorId)}
			<li>
				<!-- Whoever posted it, also when someone else wrote the article they shared. -->
				<Avatar peek id={author?.id} name={author?.name ?? '?'} />
				<div class="post">
					<a href="/portal/forum/{item.post.id}/">
						<span class="title">{item.post.title}</span>
						<span class="excerpt p-muted">{item.post.paragraphs[0]}</span>
					</a>
					<div class="meta p-small p-muted">
						<span>{#if item.post.byline}{item.post.byline}, shared by {/if}<Who id={author?.id} />,</span>
						{item.comments} {item.comments === 1 ? 'comment' : 'comments'}, {item.marks} {item.marks === 1 ? 'highlight' : 'highlights'}, active {ago(item.latest)}
						<!-- The same hearts as on the post in Home's feed. -->
						<Heart on="post:{item.post.id}" />
					</div>
				</div>
			</li>
		{:else}
			<li class="p-muted">No posts yet.</li>
		{/each}
	</ul>
	{/if}
</div>

<style>
	.p-tabs button:disabled { opacity: 0.4; cursor: not-allowed; }
	.posts li { display: flex; align-items: flex-start; gap: 12px; padding: 14px 16px; }
	.posts :global(.p-avatar) { width: 36px; height: 36px; font-size: 13px; }
	.post { flex: 1; min-width: 0; }
	.title { display: block; font-weight: 650; font-size: 16px; }
	a:hover .title { color: var(--maia-accent); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 2px; }
	.meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
</style>
