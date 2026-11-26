<script lang="ts">
	// Moved: a person's record is their History page.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	onMount(() => goto(`/portal/history/${$page.url.search}`, { replaceState: true }));
</script>
