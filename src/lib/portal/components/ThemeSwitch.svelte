<script lang="ts">
	// Light and dark as a small sliding switch in the portal's own colours: a disc with
	// two clouds for day, which slides across and becomes a crescent among three stars.
	// The page fades from one theme to the other rather than snapping.
	import { theme, toggleTheme } from '$lib/stores/theme';
	$: dark = $theme === 'dark';

	function flip() {
		const fade = (document as Document & { startViewTransition?: (change: () => void) => unknown }).startViewTransition;
		if (fade && !matchMedia('(prefers-reduced-motion: reduce)').matches) fade.call(document, toggleTheme);
		else toggleTheme();
	}
</script>

<button type="button" class="p-theme" class:dark role="switch" aria-checked={dark} aria-label="Dark mode" title={dark ? 'Switch to the light theme' : 'Switch to the dark theme'} on:click={flip}>
	<span class="sky" aria-hidden="true"><i></i><i></i><i></i></span>
	<span class="knob" aria-hidden="true"></span>
</button>

<style>
	.p-theme {
		/* Drawn at 42 by 18 and shown a little larger, so every part inside keeps its place: the same width as before, less tall. */
		zoom: 1.15;
		position: relative; flex: none; width: 42px; height: 18px; border-radius: 9px; overflow: hidden;
		background: color-mix(in srgb, var(--maia-accent) 12%, var(--maia-card)); border: 1px solid var(--maia-border);
		transition: background-color 400ms ease, border-color 400ms ease;
	}
	.p-theme:hover { border-color: color-mix(in srgb, var(--maia-accent) 50%, var(--maia-border)); }
	.knob {
		position: absolute; top: 2px; left: 2px; transform: translateX(24px); width: 12px; height: 12px; border-radius: 50%;
		background: var(--maia-accent); box-shadow: inset 0 0 0 0 transparent;
		transition: transform 460ms cubic-bezier(0.4, 0, 0.2, 1), background-color 460ms ease, box-shadow 460ms ease;
	}
	/* The crescent is the same disc with a shadow cut into it. */
	.dark .knob { transform: none; background: transparent; box-shadow: inset 4px 0 0 0 var(--maia-ink); }
	/* By day two of the marks are small clouds, a flat base with a puff on top, and the
	   third hides; by night all three shrink into stars. */
	.sky i { position: absolute; background: color-mix(in srgb, var(--maia-accent) 42%, var(--maia-card)); border-radius: 2px 2px 3px 3px; transition: all 460ms cubic-bezier(0.4, 0, 0.2, 1); }
	.sky i::before, .sky i::after { content: ''; position: absolute; bottom: 60%; background: inherit; border-radius: 50%; transition: all 460ms cubic-bezier(0.4, 0, 0.2, 1); }
	.sky i:nth-child(1) { left: 3px; top: 6px; width: 10px; height: 3px; }
	.sky i:nth-child(1)::before { left: 1px; width: 4px; height: 4px; }
	.sky i:nth-child(1)::after { left: 4px; width: 5px; height: 5px; }
	.sky i:nth-child(2) { left: 9px; top: 12px; width: 7px; height: 2.5px; }
	.sky i:nth-child(2)::before { left: 1px; width: 3px; height: 3px; }
	.sky i:nth-child(2)::after { left: 3px; width: 3.5px; height: 3.5px; }
	.sky i:nth-child(3) { left: 12px; top: 5px; width: 2px; height: 2px; opacity: 0; }
	.dark .sky i { background: var(--maia-ink); border-radius: 50%; opacity: 0.9; }
	.dark .sky i::before, .dark .sky i::after { width: 0; height: 0; opacity: 0; }
	.dark .sky i:nth-child(1) { left: 19px; top: 4px; width: 2px; height: 2px; }
	.dark .sky i:nth-child(2) { left: 24px; top: 10px; width: 2px; height: 2px; }
	.dark .sky i:nth-child(3) { left: 29px; top: 5px; width: 1.5px; height: 1.5px; }
	@media (prefers-reduced-motion: reduce) { .knob, .p-theme, .sky i, .sky i::before, .sky i::after { transition: none; } }
</style>
