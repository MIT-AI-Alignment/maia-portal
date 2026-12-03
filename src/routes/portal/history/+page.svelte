<script lang="ts">
	// History lives on the Profile page now, as its History tab.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	onMount(() => goto('/portal/account/?tab=history', { replaceState: true }));
</script>
