<script lang="ts">
	// Your personal check-in QR code (qr.ts). Small in the corner of your account page; tap it to
	// show it large for whoever is checking people in. It changes every two minutes.
	import { overPage } from '$lib/portal/overPage';
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/stores';
	import { live, me } from '$lib/portal/store';
	import { DEMO_SECRET, STEP_MS, codeFor, personKey } from '$lib/portal/qr';

	/** Set to show a button with these words in place of the small code. */
	export let button = '';

	let svg = '';
	let big = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	$: key = $live ? ($page.data.portal?.qrKey as string | null | undefined) ?? null : 'demo';

	async function draw() {
		if (!$me || !key) return;
		const { toString } = await import('qrcode');
		const secretKey = key === 'demo' ? await personKey(DEMO_SECRET, $me.id) : key;
		svg = await toString(await codeFor(secretKey, $me.id), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
		// Redraw just after the next two-minute step begins.
		timer = setTimeout(draw, STEP_MS - (Date.now() % STEP_MS) + 50);
	}
	onMount(draw);
	onDestroy(() => clearTimeout(timer));
	const close = (event: KeyboardEvent) => event.key === 'Escape' && (big = false);
</script>

<svelte:window on:keydown={close} />

{#if key && svg}
	{#if button}
		<button type="button" class="p-btn primary" title="Show your check-in code to whoever is checking people in" on:click={() => (big = true)}><i class="fa-solid fa-qrcode" aria-hidden="true"></i>{button}</button>
	{:else}
	<button type="button" class="small" title="Your check-in code. Show it at an AISF session or member meeting to be checked in." aria-label="Show your check-in code" on:click={() => (big = true)}>
		{@html svg}
	</button>
	{/if}
	{#if big}
		<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
		<div class="sheet" use:overPage on:click={() => (big = false)}>
			<div class="card" role="dialog" aria-modal="true" aria-label="Your check-in code">
				<div class="code">{@html svg}</div>
				<strong>{$me?.name}</strong>
				<span class="p-small p-muted">Show this to whoever is checking people in. It changes every two minutes.</span>
				<button type="button" class="p-btn" on:click={() => (big = false)}>Close</button>
			</div>
		</div>
	{/if}
{/if}

<style>
	.small { width: 64px; height: 64px; padding: 4px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); background: #fff; cursor: pointer; flex: none; }
	.small :global(svg), .code :global(svg) { display: block; width: 100%; height: 100%; }
	.sheet { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 16px; background: rgba(10, 8, 16, 0.5); }
	.card { display: flex; flex-direction: column; align-items: center; gap: 10px; width: min(360px, 100%); padding: 20px; border-radius: var(--p-radius); background: var(--maia-card); border: 1px solid var(--maia-border); text-align: center; }
	.code { width: 100%; aspect-ratio: 1; padding: 10px; border-radius: var(--p-radius); background: #fff; }
	strong { font-weight: 600; font-size: 1.05rem; }
</style>
