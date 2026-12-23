<script lang="ts">
	// What is waiting on this person (notices.ts), at the top of Home. Each one they have not checked has the sidebar's bubble; opening
	// it, or pressing the bubble, checks it, and it stays listed until it is done.
	import { checkNotice, dismissNotice, me } from '../store';
	import { checkedKey, unchecked, type Notice } from '../notices';
	import { shortDay } from '../format';

	export let items: Notice[];
</script>

<section class="waiting" aria-labelledby="waiting-title">
	<h2 id="waiting-title">Notifications</h2>
	<ul class="p-card">
		{#each items as item (checkedKey(item))}
			{@const fresh = !!$me && unchecked($me, item)}
			{@const note = [item.note, item.until ? `By ${shortDay(item.until)}` : ''].filter(Boolean).join(', ')}
			<li class:fresh>
				<span class="mark">{#if fresh}<button type="button" title="Mark as checked. It stays here until it is done." aria-label="Mark as checked: {item.text}" on:click={() => checkNotice(checkedKey(item))}><span class="p-count">1</span></button>{/if}</span>
				<span class="text">{item.text}{#if note}<span class="p-small p-muted">{note}</span>{/if}</span>
				<a class="p-btn small" href={item.href} title="{item.action}: {item.text}" on:click={() => checkNotice(checkedKey(item))}>{item.action}</a>
				{#if item.dismiss}<button type="button" class="x" title="Stop showing this. Nothing else changes." aria-label="Dismiss {item.text}" on:click={() => dismissNotice(item.dismiss ?? '')}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>{/if}
			</li>
		{/each}
	</ul>
</section>

<style>
	h2 { margin: 0 0 12px; }
	ul { margin: 0; padding: 0; list-style: none; }
	li { display: flex; align-items: center; gap: 10px; padding: 8px 16px 8px 10px; }
	li + li { border-top: 1px solid var(--maia-border); }
	.mark { flex: none; display: grid; place-items: center; width: 28px; height: 28px; }
	.mark button { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; }
	.mark button:hover { background: var(--p-hover); }
	.mark .p-count { margin: 0; }
	.text { flex: 1; min-width: 0; display: flex; flex-direction: column; color: var(--maia-muted); overflow-wrap: anywhere; }
	.fresh .text { font-weight: 600; color: var(--maia-ink); }
	.text .p-small { font-weight: 400; }
	.p-btn { flex: none; }
	.x { flex: none; width: 26px; height: 26px; border-radius: 6px; color: var(--maia-muted); font-size: 12px; }
	.x:hover { background: var(--p-hover); color: var(--maia-ink); }
</style>
