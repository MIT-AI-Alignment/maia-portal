<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { asking } from '../confirm';
	import { overPage } from '../overPage';

	let cancel: HTMLButtonElement;
	// Start on the safe choice, so Enter does not carry out the risky one.
	$: if ($asking && cancel) cancel.focus();
</script>

<svelte:window on:keydown={event => $asking && event.key === 'Escape' && $asking.answer(false)} />

{#if $asking}
	<div class="veil" transition:fade={{ duration: 140 }} on:click={() => $asking?.answer(false)} aria-hidden="true"></div>
	<div class="modal" use:overPage role="alertdialog" aria-modal="true" aria-labelledby="p-confirm-title" aria-describedby="p-confirm-text" transition:scale={{ start: 0.96, duration: 180, easing: cubicOut }}>
		<h2 id="p-confirm-title">{$asking.title}</h2>
		<p id="p-confirm-text">{$asking.text}</p>
		<div class="go">
			<button type="button" class="p-btn" bind:this={cancel} on:click={() => $asking?.answer(false)}>Cancel</button>
			<button type="button" class="p-btn" class:danger={$asking.danger} class:primary={!$asking.danger} on:click={() => $asking?.answer(true)}>{$asking.yes}</button>
		</div>
	</div>
{/if}

<style>
	.veil { position: fixed; inset: 0; z-index: 90; background: rgba(10, 8, 16, 0.5); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
	.modal {
		position: fixed; z-index: 91; left: 50%; top: 50%; translate: -50% -50%; width: min(420px, calc(100vw - 32px)); padding: 20px 22px;
		border-radius: var(--p-radius); border: 1px solid color-mix(in srgb, var(--maia-ink) 14%, transparent);
		background: color-mix(in srgb, var(--maia-card) 82%, transparent); backdrop-filter: blur(18px) saturate(1.6); -webkit-backdrop-filter: blur(18px) saturate(1.6);
		box-shadow: inset 0 1px 0 color-mix(in srgb, #fff 18%, transparent), 0 8px 28px rgba(0, 0, 0, 0.28);
	}
	h2 { font-size: 17px; }
	p { margin: 6px 0 18px; font-size: 14px; line-height: 1.5; color: var(--maia-muted); }
	.go { display: flex; justify-content: flex-end; gap: 8px; }
	.danger { background: var(--p-bad); border-color: var(--p-bad); color: #fff; }
	.danger:hover { filter: brightness(0.93); background: var(--p-bad); }
</style>
