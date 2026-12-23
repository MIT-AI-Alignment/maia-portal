<script lang="ts">
	// One of a member meeting's topics, in its own colour. The text is mixed towards the
	// page's ink so every colour reads in both themes.
	import { TOPICS, type Topic } from '../topics';

	export let topic: Topic;
	/** Given in a form, where the pill is a button that is on or off. */
	export let on: boolean | undefined = undefined;
	$: ({ label, color, about } = TOPICS[topic]);
</script>

{#if on === undefined}
	<span class="pill on" style="--t: {color}" title={about}>{label}</span>
{:else}
	<button type="button" class="pill" class:on style="--t: {color}" title={about} aria-pressed={on} on:click>{label}</button>
{/if}

<style>
	.pill {
		display: inline-flex; align-items: center; padding: 1px 9px; border-radius: 999px; font-size: 12px; font-weight: 500; line-height: 1.6; white-space: nowrap;
		color: color-mix(in srgb, var(--t) 50%, var(--maia-ink)); border: 1px solid color-mix(in srgb, var(--t) 45%, transparent);
	}
	.pill.on { background: color-mix(in srgb, var(--t) 24%, transparent); }
	button.pill { padding: 3px 11px; font-size: 13px; transition: background-color 140ms ease, border-color 140ms ease; }
	button.pill:hover { background: color-mix(in srgb, var(--t) 14%, transparent); }
	button.pill.on { background: color-mix(in srgb, var(--t) 34%, transparent); border-color: var(--t); color: var(--maia-ink); }
</style>
