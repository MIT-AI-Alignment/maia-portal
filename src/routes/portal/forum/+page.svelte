<script lang="ts">
	import { goto } from '$app/navigation';
	import { addPost, db, me, peopleById } from '$lib/portal/store';
	import { can } from '$lib/portal/model';
	import { ago } from '$lib/portal/format';
	import Avatar from '$lib/portal/components/Avatar.svelte';

	let writing = false;
	let title = '';
	let url = '';
	let text = '';

	$: canPost = can($me?.role, 'post');
	$: posts = $db.posts.map(post => {
		const comments = $db.comments.filter(c => c.postId === post.id);
		return {
			post, comments: comments.length,
			marks: $db.annotations.filter(a => a.postId === post.id).length,
			latest: comments.reduce((latest, c) => (c.createdAt > latest ? c.createdAt : latest), post.createdAt)
		};
	}).sort((a, b) => b.latest.localeCompare(a.latest));

	function publish() {
		const id = addPost(title, text, url.trim() || undefined);
		if (id) goto(`/portal/forum/${id}/`);
	}
</script>

<svelte:head><title>Forum · MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Forum</h1>
			<p class="p-muted">Developments worth discussing. {canPost ? '' : 'Members start posts; fellows can comment and react.'}</p>
		</div>
		{#if canPost && !writing}<button type="button" class="p-btn primary" on:click={() => (writing = true)}>New post</button>{/if}
	</div>

	{#if writing}
		<form class="p-card p-pad p-stack" on:submit|preventDefault={publish}>
			<label class="p-field"><span>Title</span><input class="p-input" bind:value={title} required /></label>
			<label class="p-field"><span>Link to the original (optional)</span><input class="p-input" type="url" bind:value={url} placeholder="https://" /></label>
			<label class="p-field">
				<span>Your summary or take</span>
				<textarea class="p-input" rows="8" bind:value={text} required placeholder="Blank lines separate paragraphs. Summarize in your own words and link the source."></textarea>
			</label>
			<div>
				<button class="p-btn primary" type="submit" disabled={!title.trim() || !text.trim()}>Publish</button>
				<button class="p-btn quiet" type="button" on:click={() => (writing = false)}>Cancel</button>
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
					<Avatar name={author?.name ?? '?'} small /> {author?.name}
					· {item.comments} comments · {item.marks} highlights · active {ago(item.latest)}
				</div>
			</li>
		{/each}
	</ul>
</div>

<style>
	.posts { margin-top: 20px; }
	.posts li { padding: 14px 16px; }
	.title { display: block; font-weight: 650; font-size: 16px; }
	a:hover .title { color: var(--maia-accent); }
	.excerpt { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 2px; }
	.meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
</style>
