<script lang="ts">
	// A person's name. Clicking it opens their profile in the side panel (ProfileCard, in the portal layout).
	import { peopleById } from '../store';
	import { openProfile } from '../profile';
	export let id: string | undefined;
	export let fallback = 'Someone';
	$: person = id ? $peopleById.get(id) : undefined;
</script>

{#if person}<button type="button" class="p-who" data-peek-person={person.id} aria-haspopup="dialog" on:click|stopPropagation={event => person && openProfile(event, person.id)}>{person.name}</button>{:else}{fallback}{/if}
