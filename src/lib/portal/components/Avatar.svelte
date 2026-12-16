<script lang="ts">
	// A person's photo when the roster has one for that name and it loads, their initials otherwise.
	// With `id`, the photo is that person's own, never that of someone with the same name.
	import { peopleById, photoByName } from '$lib/portal/store';
	export let name: string;
	export let id: string | undefined = undefined;
	export let small = false;
	$: initials = name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
	$: photo = id ? $peopleById.get(id)?.photo : $photoByName.get(name);
	// A photo that will not load (a file missing from the deployment, say) falls back to the initials too.
	let failed = false;
	$: photo, (failed = false);
	// It may already have failed before the page's scripts ran, when no error handler was there to hear it.
	const check = (img: HTMLImageElement) => { if (img.complete && !img.naturalWidth) failed = true; };
</script>

{#if photo && !failed}
	<img class="p-avatar" class:small src={photo} alt="" loading="lazy" on:error={() => (failed = true)} use:check />
{:else}
	<span class="p-avatar" class:small aria-hidden="true">{initials}</span>
{/if}
