<script lang="ts">
	// Renamed: Activities are Programs now; old links land there.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	onMount(() => goto('/portal/programs/', { replaceState: true }));
</script>
