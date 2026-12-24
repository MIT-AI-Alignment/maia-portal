<script lang="ts">
	// A person's photo when the roster has one for that name and it loads, their initials otherwise.
	// With `id`, the photo is that person's own, never that of someone with the same name.
	import { openProfile } from '$lib/portal/profile';
	import { peopleById, photoByName } from '$lib/portal/store';
	export let name: string;
	export let id: string | undefined = undefined;
	export let small = false;
	/** Beside that person's name (Who): pressing the photo opens their profile too. The name is the one read out and reached with Tab. */
	export let peek = false;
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

{#if peek && id && $peopleById.has(id)}
	<button type="button" class="peek" tabindex="-1" aria-hidden="true" data-peek-person={id} on:click|stopPropagation={event => id && openProfile(event, id)}><svelte:self {name} {id} {small} /></button>
{:else}
<span class="p-avatar" class:small aria-hidden="true">
	{initials}
	{#if photo && !failed}
		{#key photo}
			<img class:loaded src={photo} alt="" loading="lazy" on:load={() => (loaded = true)} on:error={() => (failed = true)} use:check />
		{/key}
	{/if}
</span>
{/if}

<style>
	.p-avatar { position: relative; overflow: hidden; }
	.peek { flex: none; display: inline-flex; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; }
	img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; }
	img.loaded { opacity: 1; }
</style>
