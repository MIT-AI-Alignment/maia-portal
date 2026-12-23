<script lang="ts">
	// The small control at the end of a card's heading that collapses or opens the card.
	export let open = true;
	/** What the card holds, for the tooltip: "to-dos", "project activity". */
	export let what = '';
	$: label = `${open ? 'Collapse' : 'Open'} ${what}`.trim();
</script>

<button type="button" class="fold" title={label} aria-label={label} aria-expanded={open} on:click><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>

<style>
	.fold { display: inline-grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: var(--p-radius); background: none; color: var(--maia-muted); cursor: pointer; }
	.fold:hover { color: var(--maia-ink); background: var(--p-mark); }
	.fold i { font-size: 12px; transition: transform 140ms ease; }
	.fold[aria-expanded='false'] i { transform: rotate(-90deg); }
</style>
