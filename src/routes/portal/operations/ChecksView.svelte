<script lang="ts">
	// Whether everything the portal relies on is connected. Exec only; a tab of Operations.
	import { page } from '$app/stores';
	import { db } from '$lib/portal/store';
	import { checks } from '$lib/portal/checks';

	const LABEL = { bad: 'Needs fixing', unknown: 'Not checked', ok: 'Fine' } as const;
	const ORDER = ['bad', 'unknown', 'ok'] as const;
	$: channels = ($page.data.portal as import('../+layout.server').PortalServer | null)?.slack ?? null;
	$: all = checks($db, channels);
</script>

<p class="p-muted sum">{all.filter(item => item.state === 'bad').length} to fix, {all.filter(item => item.state === 'unknown').length} not checked, {all.filter(item => item.state === 'ok').length} fine</p>
<div class="p-stack">
	{#each ORDER as state}
		{@const rows = all.filter(item => item.state === state)}
		{#if rows.length}
			<section class="p-card">
				<header><h2>{LABEL[state]}</h2><span class="p-small p-muted">{rows.length}</span></header>
				<ul class="p-list">
					{#each rows as row}
						<li class={state}>
							<span class="what">{#if row.href}<a class="p-link" href={row.href}>{row.what}</a>{:else}{row.what}{/if}</span>
							<span class="p-small p-muted">{row.detail}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/each}
</div>

<style>
	.sum { margin: 0 0 12px; }
	li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px; border-left: 3px solid transparent; }
	li.bad { border-left-color: var(--p-bad); }
	li.unknown { border-left-color: var(--p-warn); }
	li.ok { border-left-color: var(--p-ok); }
	.what { font-weight: 550; }
</style>
