<script lang="ts">
	// Which area of a project an update or feedback is about (`areasOf` in projects.ts): one row of buttons, one of them on.
	import type { Area } from '../projects';

	export let areas: Area[];
	export let value: string | undefined;
	/** Tells apart the ones on the same page. */
	export let name: string;
</script>

<div class="p-seg" role="radiogroup" aria-label="What it is about">
	{#each areas as area (area.id)}<label class:on={value === area.id}><input type="radio" {name} value={area.id} bind:group={value} />{area.name}</label>{/each}
</div>
