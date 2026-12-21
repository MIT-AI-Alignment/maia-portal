<script lang="ts">
	// The id of a calendar Google won't add from a link, with a copy button and the one step that uses it.
	export let id: string;

	let copied = false;
	let field: HTMLInputElement;

	async function copy() {
		try {
			await navigator.clipboard.writeText(id);
		} catch {
			field.select();
			return;
		}
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}
</script>

<div class="calid">
	<div class="row">
		<input class="p-input" readonly value={id} aria-label="Calendar id" bind:this={field} on:focus={() => field.select()} />
		<button type="button" class="p-btn small" on:click={copy}>{copied ? 'Copied' : 'Copy'}</button>
	</div>
	<p class="p-small p-muted">In Google Calendar, go to Settings, Add calendar, Subscribe to calendar, and paste this id.</p>
</div>

<style>
	.calid { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
	.row { display: flex; gap: 6px; min-width: 0; }
	.row .p-input { flex: 1; min-width: 0; height: 30px; font-size: 12px; text-overflow: ellipsis; color: var(--maia-muted); }
	.row .p-btn { flex-shrink: 0; min-width: 64px; }
	p { margin: 0; }
</style>
