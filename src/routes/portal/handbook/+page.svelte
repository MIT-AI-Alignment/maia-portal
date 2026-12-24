<script lang="ts">
	// The handbook is four Google Docs in one public Drive folder. Old addresses, with or without a
	// #chapter, open that folder, or home for someone who isn't shown the handbook yet.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { FOLDER_URL } from '$lib/portal/handbook';
	import { handbookOpen } from '$lib/portal/opening';
	import { me } from '$lib/portal/store';
	let mounted = false;
	onMount(() => { mounted = true; });
	$: if (mounted && $me) handbookOpen($me) ? location.replace(FOLDER_URL) : goto('/portal/', { replaceState: true });
</script>
