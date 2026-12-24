<script lang="ts">
	// A column that stays beside a longer one. When it is taller than the window it moves with the page until its end shows,
	// then stays there, and does the same towards its top on the way back up. It never scrolls by itself.
	import { onMount } from 'svelte';
	export let gap = 24;
	let wrap: HTMLElement;
	let spacer: HTMLElement;
	let column: HTMLElement;

	onMount(() => {
		let last = window.scrollY;
		let down = true;
		let at = 0;
		const offset = () => column.getBoundingClientRect().top - wrap.getBoundingClientRect().top;
		// The place it rests at, which the page carries along until one of its ends reaches the window's.
		const rest = (to: number) => {
			spacer.style.height = '0';
			spacer.style.height = `${Math.max(0, Math.min(to, wrap.clientHeight - column.offsetHeight))}px`;
		};
		const fit = () => {
			rest(at);
			const spare = window.innerHeight - gap - column.offsetHeight;
			column.style.top = `${Math.min(gap, spare)}px`;
			column.style.bottom = `${spare}px`;
			at = offset();
		};
		const scrolled = () => {
			const y = window.scrollY;
			if (y !== last && y > last !== down) {
				down = !down;
				rest(offset());
			}
			last = y;
			at = offset();
		};
		const sizes = new ResizeObserver(fit);
		sizes.observe(column);
		window.addEventListener('scroll', scrolled, { passive: true });
		window.addEventListener('resize', fit);
		return () => {
			sizes.disconnect();
			window.removeEventListener('scroll', scrolled);
			window.removeEventListener('resize', fit);
		};
	});
</script>

<div class="beside" bind:this={wrap}><div class="spacer" bind:this={spacer}></div><div class="column p-stack" bind:this={column}><slot /></div></div>

<style>
	.beside { align-self: stretch; min-width: 0; }
	.column { position: sticky; }
	@media (max-width: 900px) { .beside { grid-row: 1; } .spacer { display: none; } .column { position: static; } }
</style>
