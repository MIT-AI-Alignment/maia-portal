<script lang="ts">
	// A topic to pick, in its own colour. The text is mixed towards the
	// page's ink so every colour reads in both themes.
	import { TOPICS, type Topic } from '../topics';

	export let topic: Topic;
	export let on: boolean;
	$: ({ label, color, about } = TOPICS[topic]);
</script>

<button type="button" class="pill" class:on style="--t: {color}" title={about} aria-pressed={on} on:click>{label}</button>

<style>
	.pill {
		display: inline-flex; align-items: center; padding: 3px 11px; border-radius: 999px; font-size: 13px; font-weight: 500; line-height: 1.6; white-space: nowrap;
		color: color-mix(in srgb, var(--t) 50%, var(--maia-ink)); border: 1px solid color-mix(in srgb, var(--t) 45%, transparent);
		transition: background-color 140ms ease, border-color 140ms ease;
	}
	.pill:hover { background: color-mix(in srgb, var(--t) 14%, transparent); }
	.pill.on { background: color-mix(in srgb, var(--t) 34%, transparent); border-color: var(--t); color: var(--maia-ink); }
</style>
