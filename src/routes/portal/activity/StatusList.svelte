<script lang="ts">
	// Each project's latest update, with its heart. Late ones first: they are what someone has to do something about.
	import Heart from '$lib/portal/components/Heart.svelte';
	import { db, me } from '$lib/portal/store';
	import { shortDay } from '$lib/portal/format';
	import { listsProject } from '$lib/portal/projects';
	import { hasPulse, pulseNow, pulses } from '$lib/portal/pulse';

	$: beats = $db.projects.filter(p => hasPulse(p) && !!$me && listsProject(p, $me)).map(project => ({ project, now: pulseNow(project), latest: pulses(project)[0] }))
		.sort((a, b) => Number(b.now.late) - Number(a.now.late) || a.project.name.localeCompare(b.project.name));
	$: behind = beats.filter(beat => beat.now.late).length;
</script>

{#if beats.length}
	<section class="p-card beats" data-tour="status">
		<header><h2>Updates</h2>{#if behind}<span class="p-small p-warn">{behind} late</span>{/if}</header>
		<ul class="p-list">
			{#each beats as { project, now, latest } (project.id)}
				<li>
					<a class="name" href="/portal/projects/{project.id}/#status" title="Open the updates of {project.name}"><i class={project.icon} aria-hidden="true"></i><span class="p-cut">{project.name}</span></a>
					<span class="words" class:p-muted={!latest}>{#if latest}<span class="p-clamp">{latest.text}</span>{:else}Nothing written yet{/if}</span>
					<span>{#if latest}<Heart {project} item={latest} />{/if}</span>
					<span class="date p-small" class:p-warn={now.late} class:p-muted={!now.late}>{now.late ? `${shortDay(now.due)} late` : latest ? shortDay(latest.due) : now.due ? `Due ${shortDay(now.due)}` : ''}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.beats { margin-bottom: 20px; }
	.beats li { display: grid; grid-template-columns: minmax(0, 220px) minmax(0, 1fr) 3em auto; gap: 4px 20px; align-items: baseline; }
	.beats li + li { border-top: 1px solid var(--maia-border); }
	.name { display: flex; align-items: baseline; min-width: 0; font-weight: 600; font-size: 14px; }
	.name i { flex: none; color: var(--maia-accent); font-size: 12px; width: 16px; margin-right: 8px; text-align: center; }
	.name:hover { color: var(--maia-accent); }
	.words { min-width: 0; font-size: 14px; }
	.date { white-space: nowrap; }
	@media (max-width: 700px) {
		.beats li { grid-template-columns: minmax(0, 1fr) auto auto; }
		.words { grid-area: 2 / 1 / auto / -1; }
	}
</style>
