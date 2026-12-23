<script lang="ts">
	// A facilitator ranks their own fellows before giving feedback on any: for each quality, a grid of everyone, from
	// which they pick the top half, then the top 25% of those, then the top 10% (ranking.ts). Each quality is
	// saved when its last group is picked. Once all are ranked this is one line, and any can be ranked again.
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import { db, me, rankFellows } from '$lib/portal/store';
	import { CONTEXT_AXES, PERCENTILES, type ContextAxis } from '$lib/portal/model';
	import { RANKED, ownFellows, places, rankingOf, standings, steps, toRank, type Level } from '$lib/portal/ranking';

	$: fellows = ownFellows($db, $me!.id);
	$: ids = fellows.map(p => p.id);
	$: ranking = rankingOf($db, $me!.id);
	$: left = toRank($db, $me!.id);
	$: size = places(ids.length);
	$: levels = steps(ids.length);

	/** The quality being ranked again once everything is ranked. */
	let again: ContextAxis | undefined;
	let level = 0;
	let picked: Partial<Record<Level, string[]>> = {};
	let problem = '';
	$: axis = left[0] ?? again;
	$: begin(axis);

	// Someone ranked before starts from what they said, without anyone who no longer counts.
	function begin(next: ContextAxis | undefined) {
		level = 0;
		const before = next && ranking?.ranks[next];
		picked = before ? Object.fromEntries(([50, 25, 10] as const).map(top => [top, ids.filter(id => before[id] <= top)])) : {};
	}
	$: current = levels[level];
	// Each group is picked from the one before it.
	$: from = level ? fellows.filter(p => picked[levels[level - 1]]?.includes(p.id)) : fellows;
	$: chosen = (picked[current] ?? []).filter(id => from.some(p => p.id === id));
	$: full = chosen.length >= size[current];
	const pick = (id: string) => {
		if (chosen.includes(id)) picked = { ...picked, [current]: chosen.filter(other => other !== id) };
		else if (!full) picked = { ...picked, [current]: [...chosen, id] };
	};
	function next() {
		// Someone taken out of a wider group is out of the narrower ones too.
		const kept = chosen;
		picked = Object.fromEntries(Object.entries(picked).map(([top, list]) => [top, Number(top) < current ? list.filter(id => kept.includes(id)) : Number(top) === current ? kept : list]));
		if (level < levels.length - 1) return void (level += 1);
		const ranked = axis!;
		problem = rankFellows(ranked, standings(ids, picked)) ?? '';
		if (!problem && again) again = undefined;
	}
	const groupName = (top: 50 | 25 | 10) => PERCENTILES[top].toLowerCase();
</script>

{#if fellows.length}
	<section class="p-card rank" id="rank-fellows" aria-label="Rank your fellows">
		{#if axis}
			<div class="head">
				<div>
					<h2>{CONTEXT_AXES[axis]}</h2>
					<p>Pick your {groupName(current)}: <strong>{size[current]}</strong> of {level ? `the ${from.length} you just picked` : `your ${from.length} ${from.length === 1 ? 'fellow' : 'fellows'} who came to at least one session`}.</p>
				</div>
				<span class="p-small p-muted">{left.length ? `Quality ${RANKED.indexOf(axis) + 1} of ${RANKED.length}, step` : 'Step'} {level + 1} of {levels.length}</span>
			</div>
			<ul class="grid">
				{#each from as p (p.id)}
					{@const on = chosen.includes(p.id)}
					<li><button type="button" class="fellow" class:on aria-pressed={on} disabled={!on && full} on:click={() => pick(p.id)}><Avatar id={p.id} name={p.name} /><span class="name">{p.name}</span><i class="fa-solid fa-check" aria-hidden="true"></i></button></li>
				{/each}
			</ul>
			{#if problem}<p class="p-small p-bad" role="alert">{problem}.</p>{/if}
			<div class="foot">
				<button type="button" class="p-btn primary" disabled={chosen.length !== size[current]} on:click={next}>{level < levels.length - 1 ? 'Next' : left.length > 1 ? 'Save and go on' : 'Save'}</button>
				{#if level}<button type="button" class="p-btn" on:click={() => (level -= 1)}>Back</button>{/if}
				{#if again && !left.length}<button type="button" class="p-btn quiet" on:click={() => (again = undefined)}>Cancel</button>{/if}
				<span class="p-small p-muted" aria-live="polite">{chosen.length} of {size[current]} picked</span>
			</div>
		{:else}
			<div class="done">
				<span class="p-small"><i class="fa-solid fa-check p-ok" aria-hidden="true"></i> You ranked your {fellows.length} {fellows.length === 1 ? 'fellow' : 'fellows'}.</span>
				<span class="p-small p-muted">Change:</span>
				{#each RANKED as item}<button type="button" class="p-btn small" on:click={() => (again = item)}>{CONTEXT_AXES[item]}</button>{/each}
			</div>
		{/if}
	</section>
{/if}

<style>
	.rank { padding: 16px; margin-bottom: 12px; scroll-margin-top: 16px; }
	.head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 16px; margin-bottom: 12px; }
	h2 { margin: 0 0 2px; font-size: 16px; }
	p { margin: 0; }
	strong { font-weight: 600; }
	.grid { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; margin: 0; padding: 0; }
	.fellow { display: grid; grid-template-columns: auto minmax(0, 1fr) 14px; align-items: center; gap: 10px; width: 100%; height: 100%; padding: 8px 10px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); text-align: left; transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease; }
	.fellow:hover:not(:disabled) { border-color: var(--maia-accent); }
	.fellow:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 2px; }
	.fellow.on { border-color: var(--maia-accent); background: color-mix(in srgb, var(--maia-accent) 16%, transparent); }
	.fellow:disabled { opacity: 0.45; cursor: not-allowed; }
	.fellow i { font-size: 12px; color: var(--maia-accent); visibility: hidden; }
	.fellow.on i { visibility: visible; }
	.name { font-size: 14px; line-height: 1.3; overflow-wrap: anywhere; }
	.foot, .done { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.foot { margin-top: 14px; }
	.foot .p-small { margin-left: 4px; }
	@media (max-width: 560px) {
		.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.fellow { gap: 8px; padding: 8px; }
	}
</style>
