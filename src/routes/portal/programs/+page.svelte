<script lang="ts">
	// Every program MAIA runs that people take part in, whether or not this person is in it:
	// the AISF fellowship, member meetings, and programs kept as projects with tool 'activity'
	// (leads facilitate, contributors take part). Projects are on their own page.
	import { db, me } from '$lib/portal/store';
	import { listsProject } from '$lib/portal/projects';
	import { runsAisf } from '$lib/portal/aisf';
	import { MEETINGS_PER_MONTH, seesMeetings } from '$lib/portal/meetings';
	import { meetingsOpen } from '$lib/portal/opening';

	import { runsOperations } from '$lib/portal/model';
	import { SITE } from '$lib/portal/site';

	$: person = $me!;
	$: cohort = $db.cohorts.find(c => c.id === person.cohortId);
	$: runs = runsAisf($db, person);
	$: programs = [
		{
			id: 'aisf', label: 'AISF', icon: 'fa-solid fa-graduation-cap',
			about: 'The AI Safety Fundamentals fellowship: eight weeks of weekly cohort sessions on the curriculum, each led by a facilitator.',
			yours: cohort ? `You are in cohort ${cohort.id}.` : runs ? 'You run sessions.' : '',
			href: cohort ? '/portal/aisf/' : runs ? '/portal/aisf/?view=attendance' : `${SITE}/aisf/`,
			go: cohort ? 'Open your cohort' : runs ? 'Open attendance' : 'Read about AISF'
		},
		...(meetingsOpen(person) ? [{
			id: 'meetings', label: 'Member Meetings', icon: 'fa-solid fa-calendar-check',
			about: `Meetings for active members, ${MEETINGS_PER_MONTH} a month, in the office or a room on campus.`,
			yours: seesMeetings(person) ? 'You are an active member.' : '',
			href: seesMeetings(person) || runsOperations(person) ? '/portal/meetings/' : '',
			go: 'Open member meetings'
		}] : []),
		...$db.projects.filter(p => p.tool === 'activity' && p.status === 'active' && listsProject(p, person)).map(project => {
			const role = project.leadIds.includes(person.id) ? 'You facilitate.' : project.contributorIds.includes(person.id) ? 'You take part.' : '';
			return { id: project.id, label: project.name, icon: project.icon, about: project.summary, yours: role, href: `/portal/projects/${project.id}/`, go: role ? 'Open' : 'Read more' };
		})
	];
</script>

<svelte:head><title>Programs | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<h1>Programs</h1>
	</div>

	<ul class="list">
		{#each programs as item (item.id)}
			<li class="p-card">
				<i class="{item.icon} icon" aria-hidden="true"></i>
				<div class="body">
					<h2>{item.label}</h2>
					<p>{item.about}</p>
					{#if item.yours}<p class="p-small p-muted">{item.yours}</p>{/if}
				</div>
				{#if item.href}<a class="p-btn small" href={item.href} target={item.href.startsWith('/portal/') ? undefined : '_blank'} rel="noopener">{item.go}</a>{/if}
			</li>
		{/each}
	</ul>
</div>

<style>
	.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
	.list li { display: flex; align-items: center; gap: 14px; padding: 16px; }
	.icon { width: 20px; text-align: center; color: var(--maia-muted); }
	.body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
	.body h2 { font-size: 15px; }
	.body p { margin: 0; }
	@media (max-width: 560px) { .list li { flex-wrap: wrap; } .body { flex: 1 1 calc(100% - 40px); } .list .p-btn { margin-left: 34px; } }
</style>
