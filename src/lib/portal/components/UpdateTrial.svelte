<script lang="ts">
	// Localhost only: a bar for trying the update reminder out (updateTrial.ts): pretend one is due, and look as someone else.
	// Not shown once the portal runs on its database.
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, live, me, sessionId } from '../store';
	import { pulseNow } from '../pulse';
	import { owedBy } from '../updatePost';
	import { pretend, trying } from '../updateTrial';

	let open = true;
	const DUES: [number | null, string][] = [[3, 'In 3 days'], [0, 'Tonight'], [-2, 'Late'], [null, 'Real date']];
	const PEOPLE = [['tlindq', 'Lead'], ['praman', 'Member'], ['swhit', 'Fellow']];
	// Setup and the guides are marked done first, so switching opens the page and not the setup steps.
	const DONE = ['bio:confirmed', 'photo:unavailable', 'calendar:invites', 'calendar:public', 'calendar:organizers', 'guide:home', 'guide:project'];
	function view(id: string) {
		db.update(d => ({ ...d, people: d.people.map(p => (p.id === id ? { ...p, bio: p.bio || 'Example bio.', phone: p.phone || '6175550123', dismissed: [...new Set([...(p.dismissed ?? []), ...DONE])] } : p)) }));
		sessionId.set(id);
		if ($page.url.pathname.startsWith('/portal/setup')) goto('/portal/projects/');
	}

	$: person = $me;
	$: posted = !!person && !owedBy($db.projects, person, 0).length && $db.projects.some(p => p.leadIds.includes(person?.id ?? '') && pulseNow(p).written);
	/** Takes back the update posted while trying things out, so the reminder comes back. */
	const again = () => db.update(d => ({ ...d, projects: d.projects.map(p => (p.leadIds.includes(person?.id ?? '') ? { ...p, pulse: p.pulse?.filter(item => item.due !== pulseNow(p).due) } : p)) }));
</script>

{#if trying && !$live && person}
	<div class="bar" class:open>
		{#if open}
			{#if $page.url.pathname.startsWith('/portal/projects')}
				<div class="set"><span>Due</span>{#each DUES as [id, label]}<button type="button" aria-pressed={$pretend === id} on:click={() => ($pretend = id)}>{label}</button>{/each}</div>
			{/if}
			<div class="set"><span>View as</span>{#each PEOPLE as [id, label]}<button type="button" aria-pressed={person.id === id} on:click={() => view(id)}>{label}</button>{/each}</div>
			{#if posted}<button type="button" class="again" on:click={again}>Undo post and try again</button>{/if}
			<button type="button" class="hide" on:click={() => (open = false)}>Hide</button>
		{:else}
			<button type="button" on:click={() => (open = true)}>Try it out</button>
		{/if}
	</div>
{/if}

<style>
	.bar { position: fixed; z-index: 60; left: 50%; bottom: 14px; translate: -50% 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 16px; width: max-content; max-width: min(820px, calc(100vw - 170px)); padding: 8px 14px; border-radius: 12px; border: 1px dashed #d8b13c; font-size: 12.5px; color: #f3eefa; background: #17131f; box-shadow: 0 8px 28px rgb(0 0 0 / 0.4); }
	.set { display: inline-flex; align-items: center; gap: 3px; }
	.set span { margin-right: 4px; color: #a99fb8; }
	button { padding: 4px 9px; border-radius: 6px; color: inherit; }
	button:hover { background: rgb(255 255 255 / 0.1); }
	button[aria-pressed='true'] { background: #d8b13c; color: #17131f; font-weight: 600; }
	.again { background: rgb(255 255 255 / 0.12); }
	.hide { color: #a99fb8; }
	@media (min-width: 861px) { .bar { left: calc(50% + 130px); max-width: min(820px, calc(100vw - 460px)); } }
	@media (max-width: 860px) { .bar { bottom: 76px; max-width: calc(100vw - 24px); } }
</style>
