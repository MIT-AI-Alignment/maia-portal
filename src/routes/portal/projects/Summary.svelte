<script lang="ts">
	// Every written project update (pulse.ts) as a card, by the half of the month it is about, newest first. Beside a half that is
	// late or due within a week are the projects still to write theirs.
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { shortDay } from '$lib/portal/format';
	import type { Project, Pulse } from '$lib/portal/model';
	import { listsProject } from '$lib/portal/projects';
	import { PULSE_FROM, halfFor, halfName, hasPulse, pulseNow } from '$lib/portal/pulse';
	import { db, me, peopleById } from '$lib/portal/store';

	const STEP = 4;
	let shown = STEP;
	/** Updates longer than their card, cut with a button that opens them, and the ones opened. */
	let long = new Set<string>();
	let open = new Set<string>();
	function measure(node: HTMLElement, key: string) {
		const watch = new ResizeObserver(() => {
			const over = !open.has(key) && node.scrollHeight > node.clientHeight + 2;
			if (over === long.has(key)) return;
			long = new Set(over ? [...long, key] : [...long].filter(item => item !== key));
		});
		watch.observe(node);
		return { destroy: () => watch.disconnect() };
	}

	type Half = { half: string; cards: { project: Project; item: Pulse }[]; waiting: { project: Project; due: string; late: boolean }[] };

	$: halves = group($db.projects.filter(p => (p.status === 'active' || p.status === 'closed') && !!$me && listsProject(p, $me)).sort((a, b) => a.name.localeCompare(b.name)));
	function group(projects: Project[]): Half[] {
		const all = new Map<string, Half>();
		const at = (due: string) => {
			const half = halfFor(due);
			return all.get(half) ?? all.set(half, { half, cards: [], waiting: [] }).get(half)!;
		};
		for (const project of projects) {
			for (const item of project.pulse ?? []) at(item.due).cards.push({ project, item });
			const now = pulseNow(project);
			if (hasPulse(project) && now.open) at(now.due).waiting.push({ project, due: now.due, late: now.late });
		}
		return [...all.values()].sort((a, b) => b.half.localeCompare(a.half));
	}
</script>

<div data-tour="status">
	{#each halves.slice(0, shown) as { half, cards, waiting } (half)}
		<section>
			<header>
				<h2>{halfName(half)}</h2>
				{#if waiting.length}
					<p class="p-small p-muted"><span class:p-warn={waiting[0].late}>{waiting[0].late ? 'Late' : `Due ${shortDay(waiting[0].due)}`}:</span>
						{#each waiting as { project }, i (project.id)}{i ? ', ' : ' '}<a href="/portal/projects/{project.id}/#status" title="Open the updates of {project.name}">{project.name}</a>{/each}</p>
				{/if}
			</header>
			{#if cards.length}
				<ul>
					{#each cards as { project, item } (project.id + item.due)}
						{@const key = project.id + item.due}
						<li class="p-card">
							<h3><i class={project.icon} aria-hidden="true"></i><a class="p-cut" href="/portal/projects/{project.id}/#status" title="Open the updates of {project.name}">{project.name}</a></h3>
							<p class="words" class:cut={!open.has(key)} use:measure={key}>{open.has(key) ? item.text : item.text.replace(/\n\s*\n/g, '\n')}</p>
							{#if long.has(key) && !open.has(key)}<button type="button" class="p-link p-small whole" title="Show the whole update" on:click={() => (open = new Set([...open, key]))}>Read more</button>{/if}
							<div class="foot"><Avatar small id={item.by} name={$peopleById.get(item.by)?.name ?? ''} /><span class="who p-small"><Who id={item.by} /></span><Heart {project} {item} /></div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{:else}
		<p class="p-card p-empty">No updates yet. The first are due {shortDay(PULSE_FROM)}.</p>
	{/each}
	{#if halves.length > shown}<button type="button" class="p-btn small" title="Show the updates from before {halfName(halves[shown - 1].half)}" on:click={() => (shown += STEP)}>Show earlier</button>{/if}
</div>

<style>
	section { margin-bottom: 32px; }
	header { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 16px; margin-bottom: 12px; }
	h2 { margin: 0; font-size: 18px; }
	header p { margin: 0; }
	header a:hover { color: var(--maia-accent); }
	header .p-warn { font-weight: 600; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 12px; }
	li { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding: 16px; }
	/* Set like a project's name on its card. */
	h3 { display: flex; align-items: center; gap: 10px; min-width: 0; margin: 0; font-family: inherit; font-size: 15px; font-weight: 600; letter-spacing: normal; text-transform: none; }
	h3 i { flex: none; width: 16px; font-size: 14px; text-align: center; color: var(--maia-accent); }
	h3 a { color: inherit; transition: color 140ms ease; }
	h3 a:hover { color: var(--maia-accent); }
	.words { margin: 0; font-size: 15px; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; }
	.cut { display: -webkit-box; -webkit-line-clamp: 8; line-clamp: 8; -webkit-box-orient: vertical; overflow: hidden; }
	.whole { align-self: flex-start; }
	.foot { display: flex; align-items: center; gap: 8px; margin-top: auto; }
	.who { flex: 1; min-width: 0; }
</style>
