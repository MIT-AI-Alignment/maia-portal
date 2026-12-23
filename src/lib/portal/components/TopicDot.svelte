<script lang="ts">
	// One of a member meeting's topics beside its title: a dot in the topic's colour that says which on hover.
	// A touch screen has no hover, so there the name is written out.
	import { TOPICS, type Topic } from '../topics';

	export let topic: Topic;
	$: ({ label, color } = TOPICS[topic]);
</script>

<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
<span class="topic" style="--t: {color}" title={label} role="img" aria-label={label} tabindex="0"><span class="dot"></span><span class="name">{label}</span></span>

<style>
	.topic { display: inline-flex; align-items: center; gap: 5px; padding: 4px 3px; border-radius: 6px; font-size: 12px; font-weight: 500; line-height: 1; white-space: nowrap; }
	.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--t); transition: scale 140ms ease; }
	.topic:hover .dot { scale: 1.25; }
	.name { display: none; color: color-mix(in srgb, var(--t) 50%, var(--maia-ink)); }
	@media (hover: none) { .name { display: inline; } }
</style>
