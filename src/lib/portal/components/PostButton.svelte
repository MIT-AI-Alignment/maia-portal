<script lang="ts">
	// The round, filled button that posts an update, opens the pop-up to write one, or asks to join a project.
	export let label = 'Post update';
	export let title: string;
	export let type: 'button' | 'submit' = 'button';
	export let disabled = false;
	export let large = false;
	export let small = false;
	export let wide = false;
</script>

<button {type} {title} {disabled} class:large class:small class:wide on:click>{label}</button>

<style>
	button { flex: none; display: inline-flex; align-items: center; justify-content: center; height: 38px; padding: 0 20px; border-radius: 999px; font-size: 15px; font-weight: 700; white-space: nowrap; color: #fff; background: var(--maia-action); transition: filter 160ms ease, opacity 160ms ease, transform 120ms ease; }
	.large { height: 48px; padding: 0 28px; font-size: 16px; }
	.small { height: 30px; padding: 0 14px; font-size: 13px; }
	.wide { width: 100%; }
	button:hover:not(:disabled) { filter: brightness(1.12); }
	button:active:not(:disabled) { transform: scale(0.97); }
	button:disabled { opacity: 0.45; cursor: not-allowed; }
	button:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 3px; }
	@media (prefers-reduced-motion: reduce) { button { transition: none; } button:active:not(:disabled) { transform: none; } }
</style>
