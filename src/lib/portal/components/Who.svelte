<script lang="ts">
	// A person's name. Clicking it opens their profile in the side panel (ProfileCard, in the portal layout).
	import { peopleById } from '../store';
	import { profile } from '../profile';
	export let id: string | undefined;
	export let fallback = 'Someone';
	$: person = id ? $peopleById.get(id) : undefined;
	function open(event: MouseEvent) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		profile.set({ id: person!.id, x: box.left, y: box.bottom });
	}
</script>

{#if person}<button type="button" class="p-who" data-peek-person={person.id} aria-haspopup="dialog" on:click|stopPropagation={open}>{person.name}</button>{:else}{fallback}{/if}
