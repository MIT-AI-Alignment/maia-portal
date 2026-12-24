<script lang="ts">
	// The button that posts a brief, opens the pop-up to write one, or asks to join a project.
	export let label = 'Write brief';
	export let title: string;
	export let type: 'button' | 'submit' = 'button';
	export let disabled = false;
</script>

<button {type} {title} {disabled} class="p-btn primary" on:click>{label}</button>
