<script lang="ts">
	// Admin > Features: parts of the portal exec turn on or off for everyone (lib/portal/features.ts).
	import { db, setFeature } from '$lib/portal/store';
	import { FEATURES, featureOn } from '$lib/portal/features';
	import type { FeatureId } from '$lib/portal/model';

	const list = Object.entries(FEATURES) as [FeatureId, (typeof FEATURES)[FeatureId]][];
	let error = '';
</script>

<section class="p-card">
	<header><h2>Features</h2></header>
	<ul class="p-list">
		{#each list as [id, feature] (id)}
			{@const on = featureOn($db, id)}
			<li class="p-row">
				<div>
					<strong id="feature-{id}">{feature.name}</strong>
					<p class="p-small p-muted" id="about-{id}">{feature.about}</p>
				</div>
				<button type="button" role="switch" aria-checked={on} aria-labelledby="feature-{id}" aria-describedby="about-{id}" title={on ? 'Turn off for everyone' : 'Turn on for everyone'} on:click={() => (error = setFeature(id, !on) ?? '')}>
					<span class="word">{on ? 'On' : 'Off'}</span><span class="track" class:on aria-hidden="true"></span>
				</button>
			</li>
		{/each}
	</ul>
	{#if error}<p class="p-pad p-error" role="alert">{error}</p>{/if}
</section>

<style>
	li { gap: 24px; }
	p { margin: 2px 0 0; max-width: 62ch; }
	button { display: flex; align-items: center; gap: 10px; flex: none; min-height: 40px; padding: 0 2px; background: none; border: 0; color: inherit; font: inherit; cursor: pointer; }
	.word { min-width: 2.2em; text-align: right; }
	.track { position: relative; width: 42px; height: 24px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--maia-ink) 45%, var(--maia-card)); background: color-mix(in srgb, var(--maia-ink) 12%, var(--maia-card)); transition: background-color 160ms ease, border-color 160ms ease; }
	.track::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: color-mix(in srgb, var(--maia-ink) 70%, var(--maia-card)); transition: transform 160ms ease, background-color 160ms ease; }
	.track.on { background: var(--maia-accent); border-color: var(--maia-accent); }
	.track.on::after { transform: translateX(18px); background: var(--maia-card); }
	button:hover .track { border-color: var(--maia-accent); }
	@media (prefers-reduced-motion: reduce) { .track, .track::after { transition: none; } }
</style>
