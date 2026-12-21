<script lang="ts">
	// Pull down from the top of any page in the phone app to fetch the latest from the portal, as in a phone's own
	// apps. It refreshes the data in place (store.refresh), which is quicker than reloading the page.
	import { onMount } from 'svelte';
	import { refresh } from '$lib/portal/store';
	import { tick } from '$lib/portal/native';

	const READY = 64; // How far to pull, after the drag is damped, before letting go refreshes.
	const MOST = 110;
	let pull = 0;
	let armed = false;
	let busy = false;
	let dragging = false;

	onMount(() => {
		let start: number | null = null;
		const down = (event: TouchEvent) => {
			// Only from the very top, with one finger, and not while a dialog or the menu is open.
			if (busy || event.touches.length !== 1 || window.scrollY > 0 || document.querySelector('.portal [role="dialog"], .portal .p-nav.more')) return;
			start = event.touches[0].clientY;
		};
		const move = (event: TouchEvent) => {
			if (start === null) return;
			const dy = event.touches[0].clientY - start;
			// The page has scrolled off the top: not a pull. Pushed back up: nothing yet.
			if (window.scrollY > 0) {
				start = null;
				return reset();
			}
			if (dy <= 0) return reset();
			dragging = true;
			pull = Math.min(MOST, dy * 0.5);
			if (pull >= READY !== armed) {
				armed = pull >= READY;
				if (armed) tick();
			}
		};
		const up = async () => {
			start = null;
			if (!dragging) return;
			dragging = false;
			if (!armed) return reset();
			busy = true;
			pull = READY;
			// Long enough to see it turn, even when the portal answers at once.
			await Promise.all([refresh(), new Promise(resolve => setTimeout(resolve, 650))]);
			busy = false;
			reset();
		};
		const reset = () => {
			pull = 0;
			armed = false;
			dragging = false;
		};
		window.addEventListener('touchstart', down, { passive: true });
		window.addEventListener('touchmove', move, { passive: true });
		window.addEventListener('touchend', up);
		window.addEventListener('touchcancel', up);
		return () => {
			window.removeEventListener('touchstart', down);
			window.removeEventListener('touchmove', move);
			window.removeEventListener('touchend', up);
			window.removeEventListener('touchcancel', up);
		};
	});
</script>

<div
	class="p-pull"
	class:busy
	class:armed
	class:dragging
	style:--pull="{pull}px"
	style:--turn="{(pull / READY) * 300}deg"
	style:opacity={Math.min(1, pull / 40)}
	role="status"
	aria-live="polite"
>
	<i class="fa-solid fa-arrow-rotate-right" aria-hidden="true"></i>
	<span class="p-sr">{busy ? 'Refreshing' : ''}</span>
</div>

<style>
	.p-pull {
		position: fixed; z-index: 25; left: 50%; top: calc(52px + env(safe-area-inset-top));
		width: 36px; height: 36px; margin-left: -18px; border-radius: 50%;
		display: grid; place-items: center; pointer-events: none;
		background: var(--maia-card); color: var(--maia-muted); border: 1px solid var(--maia-border);
		box-shadow: 0 6px 16px -8px rgb(0 0 0 / 0.45);
		transform: translateY(calc(var(--pull) - 40px)) scale(calc(0.6 + min(var(--pull), 64px) / 160px));
		transition: transform 260ms cubic-bezier(0.2, 0.9, 0.3, 1.2), opacity 200ms ease, color 120ms ease;
	}
	.p-pull.dragging { transition: color 120ms ease; }
	.p-pull i { font-size: 15px; transform: rotate(var(--turn)); }
	.p-pull.armed, .p-pull.busy { color: var(--maia-accent); }
	.p-pull.busy i { animation: p-pull-spin 700ms linear infinite; }
	@keyframes p-pull-spin { to { transform: rotate(360deg); } }
	.p-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
