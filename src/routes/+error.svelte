<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { CURRENT, css as designCss } from '$lib/portal/design';
	import '$lib/portal/portal.css';

	// Built from pieces so the Svelte parser doesn't read it as this component's own style tag.
	const TAG = 'sty' + 'le';
	const designSheet = `<${TAG}>${designCss(CURRENT)}</${TAG}>`;
	$: missing = $page.status === 404;
	$: title = missing ? 'Page not found' : 'Something went wrong';
	// The loading bar (app.html) waits for the portal's layout, which an error page never draws.
	onMount(() => document.documentElement.classList.remove('p-booting'));
</script>

<svelte:head>
	{@html designSheet}
	<title>{title} | MAIA portal</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="portal">
	<main>
		<h1>{title}</h1>
		{#if !missing}<p>Try again in a moment.</p>{/if}
		<a class="p-btn primary" href="/portal/">Go to the portal</a>
	</main>
</div>

<style>
	main { min-height: 100vh; padding: 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; text-align: center; }
	h1 { margin: 0; font-size: 24px; }
	p { margin: 0; }
</style>
