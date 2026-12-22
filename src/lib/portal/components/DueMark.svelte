<script lang="ts">
	// A red triangle with an exclamation mark: something is due.
	export let size = 22;
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
	<path d="M10.3 3.6a2 2 0 0 1 3.4 0l8.5 14.6a2 2 0 0 1-1.7 3H3.5a2 2 0 0 1-1.7-3z" fill="#e5383b" />
	<path d="M12 8.6v5.4" stroke="#fff" stroke-width="2.3" stroke-linecap="round" />
	<circle cx="12" cy="17.6" r="1.35" fill="#fff" />
</svg>

<style>
	svg { display: block; flex: none; }
</style>
