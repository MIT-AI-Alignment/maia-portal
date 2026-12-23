<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { addPost, db, me, peopleById } from '$lib/portal/store';
	import { can, pollOpen } from '$lib/portal/model';
	import { ago } from '$lib/portal/format';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import PostForm from './PostForm.svelte';
	import Polls from './Polls.svelte';
	import { wholeForum } from '$lib/portal/opening';
	import { settled } from '$lib/portal/rounds';
	import Forecasts from './Forecasts.svelte';

	// Posts: articles members shared, to read and discuss. Polls: questions with a few answers to pick from.
	// Forecasts: yes-or-no questions people give a probability for, scored when they resolve.
	type Tab = 'posts' | 'polls' | 'forecasts';
	const asked = $page.url.searchParams.get('tab');
	let tab: Tab = asked === 'polls' || asked === 'forecasts' ? asked : 'posts';
	// Posts, polls and members' questions are closed for now (opening.ts), which leaves the forecasting rounds.
	$: whole = wholeForum($me?.role);
	$: if (!whole) tab = 'forecasts';
	let askingPoll = false;
	let askingQuestion = false;
	const nowIso = new Date().toISOString();
	$: openPolls = $db.polls.filter(p => pollOpen(p, nowIso)).length;
	$: openQuestions = $db.questions.filter(q => !settled(q)).length;
	// Members ask forecasting questions; anyone asks a poll.
	$: canAskQuestion = can($me?.role, 'jobs');
	const INTRO: Record<Tab, string> = {
		posts: 'Post any article you find interesting: paste its link and the post fills itself in. Everyone can comment, highlight passages and react to what others marked.',
		polls: 'Ask a question with a few answers to pick from, for everyone, fellows or organizers. Results show once you answer.',
		forecasts: 'Questions about AI and MAIA. Give each one a probability, which you can change until the question closes. When it resolves, your forecast is scored against everyone else’s.'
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
	</div>

	<div class="bar">
		<div class="p-tabs" role="tablist">
			<button role="tab" title={whole ? 'Articles members shared, to read and discuss' : 'Posts aren’t open yet'} disabled={!whole} aria-selected={tab === 'posts'} on:click={() => pick('posts')}>Posts{whole ? ` (${posts.length})` : ''}</button>
			<button role="tab" title={whole ? 'Polls: pick one answer' : 'Polls aren’t open yet'} disabled={!whole} aria-selected={tab === 'polls'} on:click={() => pick('polls')}>Polls{whole ? ` (${openPolls})` : ''}</button>
			<button role="tab" title="Questions about what will happen, scored on a leaderboard" aria-selected={tab === 'forecasts'} on:click={() => pick('forecasts')}>Forecasts{whole ? ` (${openQuestions})` : ''}</button>
		</div>
		{#if tab === 'posts' && canPost && !writing}<button title="Write a post for the forum" type="button" class="p-btn primary small" on:click={() => (writing = true)}>New post</button>{/if}
		{#if tab === 'polls' && !askingPoll}<button title="Ask a poll" type="button" class="p-btn primary small" on:click={() => (askingPoll = true)}>New poll</button>{/if}
		{#if whole && tab === 'forecasts' && canAskQuestion && !askingQuestion}<button title="Ask a yes-or-no question for people to forecast" type="button" class="p-btn primary small" on:click={() => (askingQuestion = true)}>Ask a question</button>{/if}
	</div>

	{#if tab === 'polls'}
		<Polls bind:asking={askingPoll} />
	{:else if tab === 'forecasts'}
		<Forecasts bind:asking={askingQuestion} roundsOnly={!whole} />
	{:else}
	{#if writing}
		<PostForm on:save={publish} on:cancel={() => (writing = false)} />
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
	.posts { margin-top: 20px; }
	/* Posts read best in a column; the tab bar above spans the page for the forecasts' two columns. */
	.posts { max-width: 760px; }
	.bar + .posts { margin-top: 0; }
	/* Tabs and the tab's one action share a line. */
	.bar { display: flex; align-items: center; gap: 16px; border-bottom: 1px solid var(--maia-border); margin-bottom: 20px; }
	.bar .p-tabs { flex: 1; min-width: 0; border-bottom: 0; margin-bottom: 0; }
	.bar > .p-btn { flex: none; }
	.bar button:disabled { opacity: 0.4; cursor: not-allowed; }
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
