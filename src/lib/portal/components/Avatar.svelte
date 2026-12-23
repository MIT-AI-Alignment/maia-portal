<script lang="ts">
	// A person's photo when the roster has one for that name and it loads, their initials otherwise.
	// With `id`, the photo is that person's own, never that of someone with the same name.
	import { peopleById, photoByName } from '$lib/portal/store';
	export let name: string;
	export let id: string | undefined = undefined;
	export let small = false;
	$: initials = name.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
	$: photo = id ? $peopleById.get(id)?.photo : $photoByName.get(name);
	// The initials are always there underneath, and the photo covers them only once it has loaded. A photo that
	// is still loading, never arrives or fails (a file missing from the deployment, say) leaves the initials showing
	// rather than an empty square.
	let loaded = false;
	let failed = false;
	$: photo, (loaded = false), (failed = false);
	// It may have loaded or failed before the page's scripts ran, when no handler was there to hear it.
	const check = (img: HTMLImageElement) => {
		if (img.complete) img.naturalWidth ? (loaded = true) : (failed = true);
	};
</script>

<span class="p-avatar" class:small aria-hidden="true">
	{initials}
	{#if photo && !failed}
		{#key photo}
			<img class:loaded src={photo} alt="" loading="lazy" on:load={() => (loaded = true)} on:error={() => (failed = true)} use:check />
		{/key}
	{/if}
</span>

<style>
	.p-avatar { position: relative; overflow: hidden; }
	img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; }
	img.loaded { opacity: 1; }
</style>
