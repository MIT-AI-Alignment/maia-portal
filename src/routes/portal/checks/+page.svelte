<script lang="ts">
	// Checks are a tab of Operations now; old links land there.
	import { goto } from '$app/navigation';
	goto('/portal/operations/?tab=checks', { replaceState: true });
</script>
