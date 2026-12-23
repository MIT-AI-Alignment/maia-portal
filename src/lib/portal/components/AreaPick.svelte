<script lang="ts">
	// Which area of a project an update or feedback is about (`areasOf` in projects.ts): one row of buttons, one of them on.
	import type { Area } from '../projects';

	export let areas: Area[];
	export let value: string | undefined;
	/** Tells apart the ones on the same page. */
	export let name: string;
</script>

<div class="areas" role="radiogroup" aria-label="What it is about">
	{#each areas as area (area.id)}<label class:on={value === area.id}><input type="radio" {name} value={area.id} bind:group={value} />{area.name}</label>{/each}
</div>

<style>
	.areas { display: inline-flex; max-width: 100%; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; background: var(--maia-canvas); }
	label { position: relative; flex: 1 1 auto; display: flex; align-items: center; justify-content: center; min-height: 32px; padding: 0 14px; font-size: 13px; font-weight: 600; white-space: nowrap; color: var(--maia-muted); cursor: pointer; transition: color 140ms ease, background-color 140ms ease; }
	label + label { border-left: 1px solid var(--maia-border); }
	label:hover, .on { color: var(--maia-ink); }
	.on { background: var(--p-mark); }
	input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
	label:has(:focus-visible) { outline: 2px solid var(--maia-accent); outline-offset: -2px; border-radius: 6px; }
	@media (max-width: 480px) { .areas { display: flex; } label { padding: 0 8px; } }
	@media (prefers-reduced-motion: reduce) { label { transition: none; } }
</style>
