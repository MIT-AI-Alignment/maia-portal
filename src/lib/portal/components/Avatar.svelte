<script lang="ts">
	// A person's photo when the roster has one for that name, their initials otherwise.
	import { photoByName } from '$lib/portal/store';
	export let name: string;
	export let small = false;
	$: initials = name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
	$: photo = $photoByName.get(name);
</script>

{#if photo}
	<img class="p-avatar" class:small src={photo} alt="" loading="lazy" />
{:else}
	<span class="p-avatar" class:small aria-hidden="true">{initials}</span>
{/if}
