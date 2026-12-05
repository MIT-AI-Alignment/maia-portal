<script lang="ts">
	// Forecasts became a tab of the Forum. Old links land there, still pointing at the same question.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	onMount(() => goto(`/portal/forum/?tab=forecasts${location.hash}`, { replaceState: true }));
</script>
