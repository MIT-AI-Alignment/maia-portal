<script lang="ts">
	// The portal design panel's palette and fonts on the public site, when "Preview on the main
	// site" is ticked there. Only on this machine (localhost) and only in this browser: it reads
	// the panel's saved state. A small tag in the corner says it is a preview and turns it off.
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { CURRENT, fontsOf, loadFont, siteCss, type Design } from '$lib/portal/design';

	const KEY = 'maia-portal:design-v2';
	let state: { on?: boolean; site?: boolean; d?: Design; preset?: string } | null = null;
	let style: HTMLStyleElement | null = null;
	let local = false;

	function read() {
		try {
			state = JSON.parse(localStorage.getItem(KEY) ?? 'null');
		} catch {
			state = null;
		}
	}
	onMount(() => {
		local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
		if (!local) return;
		read();
		style = document.createElement('style');
		style.id = 'p-site-preview';
		document.head.appendChild(style);
		// Changes made in the panel in another tab show here straight away.
		const sync = (event: StorageEvent) => event.key === KEY && read();
		addEventListener('storage', sync);
		return () => {
			removeEventListener('storage', sync);
			style?.remove();
		};
	});

	$: portal = $page.url.pathname.startsWith('/portal');
	$: design = state?.d ? { ...CURRENT, ...state.d, light: { ...CURRENT.light, ...state.d.light }, dark: { ...CURRENT.dark, ...state.d.dark } } : null;
	$: active = local && !portal && !!state?.on && !!state?.site && !!design;
	$: if (style) {
		style.textContent = active && design ? siteCss(design) : '';
		if (active && design) fontsOf(design).forEach(loadFont);
	}
	function stop() {
		if (!state) return;
		state = { ...state, site: false };
		localStorage.setItem(KEY, JSON.stringify(state));
	}
</script>

{#if active}
	<div class="tag" role="status">
		<i class="fa-solid fa-palette" aria-hidden="true"></i>
		<span>Design preview{state?.preset ? `: ${state.preset}` : ''}</span>
		<a href="/portal/">Edit</a>
		<button type="button" on:click={stop}>Turn off</button>
	</div>
{/if}

<style>
	.tag {
		position: fixed; z-index: 1000; left: 14px; bottom: 14px; display: flex; align-items: center; gap: 10px; padding: 7px 12px;
		font: 500 12.5px/1.3 system-ui, sans-serif; color: #eceaf4; background: rgba(18, 16, 26, 0.85); border: 1px solid rgba(255, 255, 255, 0.16);
		border-radius: 999px; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.6);
	}
	.tag i { color: #b69cff; }
	.tag a, .tag button { color: #c9b6ff; font: inherit; text-decoration: none; background: none; border: 0; cursor: pointer; padding: 0; }
	.tag a:hover, .tag button:hover { text-decoration: underline; }
</style>
