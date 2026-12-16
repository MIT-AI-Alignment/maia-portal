<script lang="ts">
	// Projects were called Teams for an hour; links from then land on the same page here. This is done in the
	// browser because one that followed the redirect the other way remembers it, and the two would loop.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	onMount(() => goto(`/portal/projects/${$page.params.path ? `${$page.params.path.replace(/\/$/, '')}/` : ''}${$page.url.search}`, { replaceState: true }));
</script>
