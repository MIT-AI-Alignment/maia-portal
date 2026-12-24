<script lang="ts">
	// Moved: this is the Updates tab on the Projects page.
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	onMount(() => goto('/portal/projects/?view=updates', { replaceState: true }));
</script>
