<script lang="ts">
	// The handbook is four Google Docs in one public Drive folder. Old addresses, with or without a
	// #chapter, open that folder.
	import { onMount } from 'svelte';
	import { FOLDER_URL } from '$lib/portal/handbook';
	onMount(() => location.replace(FOLDER_URL));
</script>
