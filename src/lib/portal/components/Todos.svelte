<script lang="ts">
	// What is waiting on this person (notices.ts), one row each, under the bell and beside the feed on Home. A new one has a
	// bubble, which goes once it is pressed or the thing is opened; the row stays until it is done.
	import { createEventDispatcher } from 'svelte';
	import { shortDay } from '../format';
	import { checkedKey, unchecked } from '../notices';
	import type { Notice } from '../notices';
	import { checkNotice, dismissNotice, me } from '../store';

	/** One without a `kind` is a deadline that has no notice, such as a poll that closes soon, so it has no bubble. */
	export let items: (Partial<Notice> & Pick<Notice, 'text' | 'href' | 'action'>)[];

	const dispatch = createEventDispatcher<{ go: void }>();
	$: rows = items.map(item => ({ ...item, key: checkedKey(item), fresh: !!item.kind && !!$me && unchecked($me, item as Notice), under: [item.note, item.until ? `By ${shortDay(item.until)}` : ''].filter(Boolean).join(', ') }));
	$: marks = rows.some(item => item.fresh);

	function go(item: { kind?: string; key: string }) {
		if (item.kind) checkNotice(item.key);
		dispatch('go');
	}
</script>

<ul>
	{#each rows as item (item.key)}
		<li>
			{#if marks}<span class="mark">{#if item.fresh}<button type="button" title="Mark as checked. It stays here until it is done." aria-label="Mark as checked: {item.text}" on:click|stopPropagation={() => checkNotice(item.key)}><span class="p-count">1</span></button>{/if}</span>{/if}
			<span class="text" class:seen={item.kind && !item.fresh}>{item.text}{#if item.under}<span class="when">{item.under}</span>{/if}</span>
			<span class="acts">
				<a class="p-btn small" href={item.href} on:click={() => go(item)}>{item.action}</a>
				{#if item.dismiss}<button type="button" class="x" title="Stop showing this. Nothing else changes." aria-label="Dismiss {item.text}" on:click|stopPropagation={() => dismissNotice(item.dismiss ?? '')}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>{/if}
			</span>
		</li>
	{/each}
</ul>

<style>
	ul { list-style: none; margin: 0; padding: 0; }
	li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 0; }
	li + li { border-top: 1px solid var(--maia-border); }
	.mark { flex: none; display: grid; place-items: center; width: 24px; height: 24px; margin: 0 -4px 0 -3px; }
	.mark button { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; }
	.mark button:hover { background: var(--p-hover); }
	.mark .p-count { margin: 0; }
	.text { flex: 1; display: flex; flex-direction: column; min-width: 0; font-size: 14px; line-height: 1.35; color: var(--maia-ink); overflow-wrap: anywhere; }
	.seen { color: var(--maia-muted); }
	.when { font-size: 12.5px; color: var(--maia-muted); }
	.acts { flex: none; display: flex; align-items: center; gap: 4px; }
	.x { width: 26px; height: 26px; border-radius: var(--p-radius); color: var(--maia-muted); font-size: 12px; }
	.x:hover { background: color-mix(in srgb, var(--maia-ink) 8%, transparent); color: var(--maia-ink); }
</style>
