<script lang="ts">
	// Moved: Recent is a tab on the Projects page.
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	onMount(() => goto('/portal/projects/?view=recent', { replaceState: true }));
</script>
