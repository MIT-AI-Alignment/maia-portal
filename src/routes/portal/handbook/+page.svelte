<script lang="ts">
	// The handbook is four Google Docs, linked from the Handbook tab of the Account page.
	// Old addresses, with or without a #chapter, land there.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	onMount(() => goto('/portal/account/?tab=handbook', { replaceState: true }));
</script>
