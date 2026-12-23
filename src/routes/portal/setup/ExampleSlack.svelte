<script lang="ts">
	// A stand-in for the example new member's Slack profile, to put a photo on and watch the setup page sync it. Real people never have it.
	import { onMount } from 'svelte';
	export let name: string;

	const API = '/portal/api/example-slack/';
	let photo = '';
	let busy = false;
	let error = '';
	let picker: HTMLInputElement;
	onMount(async () => {
		const response = await fetch('/portal/api/photo-check/?look', { method: 'POST' }).catch(() => null);
		if (response?.ok) photo = (await response.json()).slack ?? '';
	});

	/** The middle of the picture as a small square, as Slack makes it. */
	async function square(file: File): Promise<Blob> {
		const image = await createImageBitmap(file);
		const side = Math.min(image.width, image.height);
		const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
		const paper = canvas.getContext('2d')!;
		paper.fillStyle = '#fff';
		paper.fillRect(0, 0, 256, 256);
		paper.imageSmoothingQuality = 'high';
		paper.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
		return new Promise((done, fail) => canvas.toBlob(blob => (blob ? done(blob) : fail(new Error())), 'image/jpeg', 0.86));
	}
	async function send(method: 'POST' | 'DELETE', body?: Blob) {
		const response = await fetch(API, { method, body, headers: body ? { 'content-type': 'image/jpeg' } : {} }).catch(() => null);
		if (response?.ok) photo = (await response.json()).slack;
		else error = 'That wasn’t saved. Try again.';
	}
	async function pick() {
		const file = picker.files?.[0];
		if (!file) return;
		busy = true;
		error = '';
		const blob = await square(file).catch(() => null);
		if (blob) await send('POST', blob);
		else error = 'That file isn’t a picture this browser can open.';
		busy = false;
		picker.value = '';
	}
	async function remove() {
		busy = true;
		error = '';
		await send('DELETE');
		busy = false;
	}
</script>

<section class="slack" aria-label="Example Slack profile">
	<header><i class="fa-brands fa-slack" aria-hidden="true"></i><strong>Slack profile</strong><span class="p-small p-muted">Only in this example</span></header>
	<div class="body">
		<span class="pic">{#if photo}<img src={photo} alt="{name} on Slack" />{:else}<i class="fa-solid fa-user" aria-hidden="true"></i>{/if}</span>
		<div>
			<strong class="name">{name}</strong>
			<div class="acts">
				<button type="button" class="p-btn small" disabled={busy} on:click={() => picker.click()}>{busy ? 'Saving…' : photo ? 'Change photo' : 'Upload photo'}</button>
				{#if photo}<button type="button" class="p-btn small" disabled={busy} on:click={remove}>Remove photo</button>{/if}
			</div>
			{#if error}<p class="p-small p-error" role="alert">{error}</p>{/if}
		</div>
	</div>
	<input type="file" accept="image/*" hidden bind:this={picker} on:change={pick} />
</section>

<style>
	.slack { flex: 1 0 100%; min-width: 0; border: 1px solid var(--maia-border); border-radius: 8px; background: var(--maia-canvas); overflow: hidden; }
	header { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--maia-border); }
	header span { margin-left: auto; }
	.body { display: flex; align-items: center; gap: 16px; padding: 14px; }
	/* Slack's own photos are squares with soft corners. */
	.pic { flex: none; display: grid; place-items: center; width: 88px; height: 88px; border-radius: 12px; overflow: hidden; background: color-mix(in srgb, var(--maia-ink) 12%, var(--maia-canvas)); color: var(--maia-muted); font-size: 34px; }
	.pic img { width: 100%; height: 100%; object-fit: cover; }
	.name { font-size: 17px; }
	.acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
	p { margin: 8px 0 0; }
</style>
