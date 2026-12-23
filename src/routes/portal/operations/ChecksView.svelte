<script lang="ts">
	// Whether everything the portal relies on is connected. Exec only; a tab of Operations.
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { db } from '$lib/portal/store';
	import { attendanceChecks, checks } from '$lib/portal/checks';

	const LABEL = { bad: 'Needs fixing', unknown: 'Not checked', ok: 'Fine' } as const;
	const ORDER = ['bad', 'unknown', 'ok'] as const;
	$: channels = ($page.data.portal as import('../+layout.server').PortalServer | null)?.slack ?? null;
	let attendance: Parameters<typeof attendanceChecks>[0];
	onMount(async () => {
		const answer = await fetch('/portal/api/attendance-sync').catch(() => null);
		attendance = answer?.ok ? await answer.json() : null;
	});
	$: all = [...checks($db, channels), ...(attendance === undefined ? [] : attendanceChecks(attendance))];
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
						<li>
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
	li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px; }
	.what { font-weight: 550; }
</style>
