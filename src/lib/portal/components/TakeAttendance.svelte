<script lang="ts">
	// The top of an attendance sheet: how many are here, and one large button that opens the
	// camera to scan people's QR codes. Marking by hand stays on the list below it.
	import { createEventDispatcher } from 'svelte';

	/** How many are checked in. */
	export let here: number;
	/** How many are expected. Nothing expected shows the count alone. */
	export let of = 0;

	const dispatch = createEventDispatcher<{ scan: void }>();
	$: share = of ? Math.min(1, here / of) : 0;
</script>

<div class="take">
	<div class="count">
		<p><strong class="p-num">{here}</strong>{#if of}<span class="p-muted">of {of}</span>{/if}<span>here</span></p>
		{#if of}<span class="bar" role="progressbar" aria-label="Checked in" aria-valuemin="0" aria-valuemax={of} aria-valuenow={here}><span style="width: {share * 100}%"></span></span>{/if}
	</div>
	<button type="button" class="p-btn primary scan" title="Open the camera and scan the QR code on each person's Account page" on:click={() => dispatch('scan')}>
		<i class="fa-solid fa-qrcode" aria-hidden="true"></i>Scan QR codes
	</button>
</div>

<style>
	.take { display: flex; align-items: center; gap: 16px 24px; padding: 14px 16px; border-bottom: 1px solid var(--maia-border); background: color-mix(in srgb, var(--maia-action) 9%, transparent); }
	.count { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
	.count p { display: flex; align-items: center; gap: 5px; margin: 0; font-size: 15px; line-height: 20px; }
	.count strong { font-size: 28px; font-weight: 600; line-height: 28px; }
	.bar { display: block; height: 6px; max-width: 320px; border-radius: 3px; background: var(--maia-border); overflow: hidden; }
	.bar span { display: block; height: 100%; background: var(--p-ok); transition: width 240ms ease; }
	.scan { height: 44px; padding: 0 20px; font-size: 15px; gap: 10px; }
	.scan i { font-size: 18px; }
	@media (prefers-reduced-motion: reduce) { .bar span { transition: none; } }
	@media (max-width: 560px) {
		.take { flex-direction: column; align-items: stretch; }
		.scan { width: 100%; justify-content: center; }
	}
</style>
