<script lang="ts">
	// Every written project update (pulse.ts) as a card, by the half of the month it is about, newest first, with each term's recaps
	// under the term's name. Beside a half that is late or due soon are the projects still to write theirs.
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Faces from '$lib/portal/components/Faces.svelte';
	import UpdateText from '$lib/portal/components/UpdateText.svelte';
	import Heart from '$lib/portal/components/Heart.svelte';
	import UpdatesDoc from '$lib/portal/components/UpdatesDoc.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { shortDay } from '$lib/portal/format';
	import type { Project, Pulse } from '$lib/portal/model';
	import { insider } from '$lib/portal/opening';
	import { listsProject, placeLine } from '$lib/portal/projects';
	import { PULSE_FROM, halfFor, hasPulse, pulseName, pulseNow } from '$lib/portal/pulse';
	import { db, me, peopleById } from '$lib/portal/store';

	const STEP = 4;
	/** The faces on a card, in the project cards' overlapping row: every lead, then the contributors active now. The number after them is
	 * everyone else on the project. */
	const FACES = 8;
	const byName = (ids: string[]) => [...ids].sort((a, b) => ($peopleById.get(a)?.name ?? '').localeCompare($peopleById.get(b)?.name ?? ''));
	const crew = (project: Project) => [...new Set([...byName(project.leadIds), ...byName(project.contributorIds)])];
	const faces = (project: Project) => crew(project).filter(id => project.leadIds.includes(id) || project.status === 'closed' || !project.inactiveIds.includes(id)).slice(0, FACES);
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

	type Half = { name: string; from: string; cards: { project: Project; item: Pulse }[]; waiting: { project: Project; due: string; late: boolean }[] };

	$: halves = group($db.projects.filter(p => (p.status === 'active' || p.status === 'closed') && !!$me && listsProject(p, $me)).sort((a, b) => a.name.localeCompare(b.name)));
	function group(projects: Project[]): Half[] {
		const all = new Map<string, Half>();
		// A recap is put by the day it was made for, after the halves it covers.
		const at = (item: { due: string; term?: string }) => {
			const name = pulseName(item);
			return all.get(name) ?? all.set(name, { name, from: item.term ? item.due : halfFor(item.due), cards: [], waiting: [] }).get(name)!;
		};
		for (const project of projects) {
			for (const item of project.pulse ?? []) at(item).cards.push({ project, item });
			const now = pulseNow(project);
			if (hasPulse(project) && now.open) at(now).waiting.push({ project, due: now.due, late: now.late });
		}
		return [...all.values()].sort((a, b) => b.from.localeCompare(a.from));
	}
</script>

<div data-tour="status">
	{#each halves.slice(0, shown) as { name, cards, waiting } (name)}
		<section>
			<header>
				<h2>{name}</h2>
				{#if waiting.length && insider($me)}
					<p class="p-small p-muted"><span class:p-warn={waiting[0].late}>{waiting[0].late ? 'Late' : `Due ${shortDay(waiting[0].due)}`}:</span>
						{#each waiting as { project }, i (project.id)}{i ? ', ' : ' '}<a href="/portal/projects/{project.id}/#status" title="Open the updates of {project.name}">{project.name}</a>{/each}</p>
				{/if}
			</header>
			{#if cards.length}
				<ul>
					{#each cards as { project, item } (project.id + item.due)}
						{@const key = project.id + item.due}
						{@const shownFaces = faces(project)}
						{@const rest = crew(project).filter(id => !shownFaces.includes(id))}
						<li class="p-card">
							<h3><i class={project.icon} aria-hidden="true"></i>{#if insider($me)}<a class="p-cut" href="/portal/projects/{project.id}/#status" title="Open the updates of {project.name}">{project.name}</a>{:else}<span class="p-cut">{project.name}</span>{/if}</h3>
							{#if crew(project).length}<div class="people"><Faces ids={shownFaces} peek label={(id, name) => `${name}, ${placeLine(project, id).toLowerCase()}`} />{#if rest.length}<span class="p-small p-muted" title={rest.map(id => $peopleById.get(id)?.name ?? 'Someone').join('\n')}>+{rest.length}</span>{/if}</div>{/if}
							<div class="words" class:cut={!open.has(key)} class:over={long.has(key)} use:measure={key}><UpdateText text={item.text} /></div>
							{#if long.has(key) && !open.has(key)}<button type="button" class="p-link p-small whole" title="Show the whole update" on:click={() => (open = new Set([...open, key]))}>Read more</button>{/if}
							<div class="foot">{#if item.by}{#if !shownFaces.includes(item.by)}<Avatar small id={item.by} name={$peopleById.get(item.by)?.name ?? ''} />{/if}<span class="who p-small"><Who id={item.by} /></span>{/if}{#if project.facts?.doc}<UpdatesDoc href={project.facts.doc} name={project.name} />{/if}<Heart {project} {item} /></div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{:else}
		<p class="p-card p-empty">No updates yet. The first are due {shortDay(PULSE_FROM)}.</p>
	{/each}
	{#if halves.length > shown}<button type="button" class="p-btn small" title="Show the updates from before {halves[shown - 1].name}" on:click={() => (shown += STEP)}>Show earlier</button>{/if}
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
	.people { display: flex; align-items: center; gap: 10px; min-width: 0; }
	h3 i { flex: none; width: 16px; font-size: 14px; text-align: center; color: var(--maia-accent); }
	h3 a { color: inherit; transition: color 140ms ease; }
	h3 a:hover { color: var(--maia-accent); }
	.words { font-size: 15px; }
	.cut { max-height: 420px; overflow: hidden; }
	.cut.over { mask-image: linear-gradient(#000 calc(100% - 48px), transparent); }
	.whole { align-self: flex-start; }
	.foot > :global(a) { margin-left: 8px; }
	.foot > :global(a:first-child) { margin-left: 0; }
	.foot { display: flex; align-items: center; gap: 8px; margin-top: auto; }
	.who { min-width: 0; }
	.foot > :global(:last-child) { margin-left: auto; }
</style>
