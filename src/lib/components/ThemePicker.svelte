<script lang="ts">
	// Dark, light, or follow the device. Dark is the default. A highlight slides to the one picked,
	// and the page fades between themes where the browser can.
	import { setThemeChoice, themeChoice, type ThemeChoice } from '$lib/stores/theme';

	/** With labels beside the icons, for the phone menu. */
	export let labels = false;

	const OPTIONS: { value: ThemeChoice; label: string; title: string }[] = [
		{ value: 'dark', label: 'Dark', title: 'Dark theme' },
		{ value: 'light', label: 'Light', title: 'Light theme' },
		{ value: 'system', label: 'Auto', title: 'Follow your device' }
	];
	$: index = Math.max(0, OPTIONS.findIndex(option => option.value === $themeChoice));

	function pick(value: ThemeChoice) {
		if (value === $themeChoice) return;
		const fade = (document as Document & { startViewTransition?: (change: () => void) => unknown }).startViewTransition;
		if (fade && !matchMedia('(prefers-reduced-motion: reduce)').matches) fade.call(document, () => setThemeChoice(value));
		else setThemeChoice(value);
	}
</script>

<div class="picker" class:labels role="radiogroup" aria-label="Theme" style="--at: {index}">
	<span class="slide" aria-hidden="true"></span>
	{#each OPTIONS as option (option.value)}
		<button type="button" role="radio" aria-checked={$themeChoice === option.value} title={option.title} on:click={() => pick(option.value)}>
			<svg viewBox="0 0 20 20" aria-hidden="true">
				{#if option.value === 'dark'}
					<path d="M14.5 12.6A6.2 6.2 0 0 1 7.4 5.5a6.2 6.2 0 1 0 7.1 7.1Z" />
					<circle cx="14.6" cy="4.6" r="0.9" class="dot" /><circle cx="16.8" cy="8" r="0.6" class="dot" />
				{:else if option.value === 'light'}
					<circle cx="10" cy="10" r="3.4" />
					<path d="M10 2.6v1.8M10 15.6v1.8M2.6 10h1.8M15.6 10h1.8M4.8 4.8l1.3 1.3M13.9 13.9l1.3 1.3M4.8 15.2l1.3-1.3M13.9 6.1l1.3-1.3" class="ray" />
				{:else}
					<rect x="3" y="4" width="14" height="9.5" rx="1.6" />
					<path d="M7.5 16.5h5M10 13.5v3" class="ray" />
					<path d="M10 5.6v6.3a3.15 3.15 0 0 1 0-6.3Z" class="fill" />
				{/if}
			</svg>
			{#if labels}<span>{option.label}</span>{:else}<span class="sr-only">{option.title}</span>{/if}
		</button>
	{/each}
</div>

<style>
	.picker {
		--w: 30px;
		position: relative; display: inline-grid; grid-auto-flow: column; grid-auto-columns: var(--w); align-items: center;
		height: 32px; padding: 2px; border: 1px solid var(--maia-border); border-radius: 8px;
		background: color-mix(in srgb, var(--maia-card) 70%, transparent);
	}
	.picker.labels { --w: 78px; height: 38px; }
	.slide {
		position: absolute; top: 2px; bottom: 2px; left: 2px; width: var(--w); border-radius: 6px;
		background: color-mix(in srgb, var(--maia-accent) 22%, transparent); border: 1px solid color-mix(in srgb, var(--maia-accent) 55%, transparent);
		transform: translateX(calc(var(--at) * var(--w)));
		transition: transform 260ms cubic-bezier(0.4, 0, 0.2, 1);
	}
	button {
		position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 100%;
		color: var(--maia-muted); font-size: 13px; font-weight: 600; border-radius: 6px; transition: color 160ms ease;
	}
	button:hover, button[aria-checked='true'] { color: var(--maia-ink); }
	button:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 1px; }
	svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
	svg .dot, svg .fill { fill: currentColor; stroke: none; }
	@media (prefers-reduced-motion: reduce) { .slide { transition: none; } }
</style>
