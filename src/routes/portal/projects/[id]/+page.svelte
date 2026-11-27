<script lang="ts">
	import { rsvpHost } from '$lib/portal/events';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Who from '$lib/portal/components/Who.svelte';
	// One project. Opening it shows its people (leads first), a place to log activity, the
	// stream of it, and the leads' settings. Its pages, Overview first, are listed below
	// the people and under the project in the sidebar; ?page=<id> opens one.
	import { goto } from '$app/navigation';
	import PageView from './PageView.svelte';
	import { page } from '$app/stores';
	import Select from '$lib/portal/components/Select.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import {
		askToJoin, db, leaveProject, logUpdate, me, peopleById, removeLogEntry,
		reviewJoin, setProjectActive, setProjectContact, setProjectFacts, setProjectRole, updatePage, updateProject
	} from '$lib/portal/store';
	import { confirm } from '$lib/portal/confirm';
	import { runsAisf } from '$lib/portal/aisf';
	import { PROJECT_FACTS, VISIBILITY, can, slackUrl, type Visibility } from '$lib/portal/model';
	import { SESSION_HOURS, activity, isAuto } from '$lib/portal/activity';
	import { ICON_COLUMNS, PROJECT_ICONS, audience, canSeeProject, contactOf, leadsProject, listsProject, onProject, overdue, pagesFor } from '$lib/portal/projects';
	import { dayKey, shortDay } from '$lib/portal/format';

	const today = dayKey(new Date());

	$: person = $me!;
	$: project = $db.projects.find(p => p.id === $page.params.id);
	// Everyone with Projects sees the activity and who is on it; `inside` is the rest (pages, asking to help).
	$: visible = !!project && listsProject(project, person);
	$: inside = !!project && canSeeProject(project, person);
	$: stepped = !!project?.inactiveIds.includes(person.id);
	$: mine = !!project && onProject(project, person.id);
	$: lead = !!project && leadsProject(project, person);
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	$: asked = !!project?.requestIds.includes(person.id);
	// Logged entries plus the ones the portal counts itself (a facilitated session).
	$: entries = project ? activity($db, project) : [];
	$: late = project ? overdue(project, new Date(), entries) : [];
	$: byPerson = entries.reduce((sums, item) => sums.set(item.authorId, (sums.get(item.authorId) ?? 0) + item.hours), new Map<string, number>());
	// Leads, then contributors, then anyone else with hours on it; by name within each.
	$: members = project ? [
		...project.leadIds.map(id => ({ id, place: 'lead' })), ...project.contributorIds.map(id => ({ id, place: 'contributor' }))
	// Active people first, leads before contributors; inactive people at the bottom.
	].map(member => ({ ...member, inactive: project!.inactiveIds.includes(member.id) }))
		.sort((a, b) => Number(a.inactive) - Number(b.inactive) || PLACES.indexOf(a.place) - PLACES.indexOf(b.place) || name(a.id).localeCompare(name(b.id))) : [];
	const PLACES = ['lead', 'contributor'];
	const PLACE: Record<string, string> = { lead: 'Lead', contributor: 'Contributor' };
	let all = false;
	$: stream = all ? entries : entries.slice(0, 30);

	$: pages = project && inside ? pagesFor(project, person) : [];
	$: current = pages.find(item => item.id === $page.url.searchParams.get('page'));
	$: candidates = $db.people.filter(p => p.role !== 'fellow' && project && !onProject(project, p.id)).sort((a, b) => a.name.localeCompare(b.name));

	// The hours box starts at a usual amount: a session's three hours for AISF facilitation, one elsewhere.
	$: usual = project?.tool === 'aisf' ? SESSION_HOURS : 1;
	let entry = { date: today, hours: 1, text: '' };
	let usualFor = '';
	$: if (project && usualFor !== project.id) {
		usualFor = project.id;
		entry = { ...entry, hours: usual };
	}
	let logged = false;
	let timer: ReturnType<typeof setTimeout>;
	function log() {
		if (!project) return;
		logUpdate(project.id, entry);
		entry = { date: today, hours: usual, text: '' };
		logged = true;
		clearTimeout(timer);
		timer = setTimeout(() => (logged = false), 2000);
	}

	let problem = '';
	// Name and description, edited by leads under Settings.
	$: contact = project ? contactOf(project) : undefined;
	// The Slack channel (a link once its id is known) and the Drive folder, each shown only when a lead has filled it in.
	$: shownFacts = (Object.keys(PROJECT_FACTS) as (keyof typeof PROJECT_FACTS)[])
		.map(key => ({ label: PROJECT_FACTS[key], value: project?.facts?.[key] ? (key === 'slack' ? '#' + project.facts[key] : 'Open folder') : '', href: key === 'drive' ? project?.facts?.drive : project?.facts?.slackId ? slackUrl(project.facts.slackId) : undefined }))
		.filter(fact => fact.value);
	// Bumped when a change is cancelled, so the dropdown goes back to what is stored.
	let redo = 0;
	const SEEN_BY = [{ value: 'all', label: 'Everyone on the project' }, { value: 'leads', label: 'Leads and exec only' }];
	// Changing who can read a page takes effect for everyone at once, so it is confirmed first.
	async function seenBy(item: { id: string; title: string; leadsOnly?: boolean }, to: unknown) {
		const leadsOnly = to === 'leads';
		if (leadsOnly === !!item.leadsOnly) return;
		const ok = await confirm(leadsOnly
			? { title: `Limit “${item.title}” to leads and exec?`, text: 'Contributors and everyone else who can see the project will no longer be able to open this page.', yes: 'Limit page', danger: true }
			: { title: `Show “${item.title}” to everyone on the project?`, text: 'Everyone who can see the project will be able to open this page and read what is on it.', yes: 'Show page' });
		if (ok) updatePage(project!.id, item.id, { leadsOnly });
		else redo += 1;
	}
	async function archive() {
		if (await confirm({ title: 'Archive this project for everyone?', text: `${project!.name} leaves everyone’s sidebar and its reminders stop. Its activity and pages are kept, and a lead or an exec can restore it.`, yes: 'Archive project', danger: true })) updateProject(project!.id, { status: 'closed' });
	}
	async function leave() {
		if (await confirm({ title: 'Leave this project?', text: `You are removed from ${project!.name}. Your logged activity stays. To return, ask to join again.`, yes: 'Leave project', danger: true })) problem = leaveProject(project!.id) ?? '';
	}
	// An entry's words, with any cohort code picked out so it can link to that cohort.
	$: codes = new Set($db.cohorts.map(c => c.id));
	$: words = (text: string) => text.split(/\b([A-Z]\d{2})\b/).map(part => ({ text: part, cohort: follows && codes.has(part) }));
	$: follows = !!person && runsAisf($db, person);
	let settings = false;
	let picking = false;
	// Name, description, Slack channel and Drive folder are edited together and saved with one button.
	let about = { name: '', summary: '', slack: '', slackId: '', drive: '' };
	let factsProblem = '';
	let aboutFor = '';
	$: stored = project ? { name: project.name, summary: project.summary, slack: project.facts?.slack ?? '', slackId: project.facts?.slackId ?? '', drive: project.facts?.drive ?? '' } : { name: '', summary: '', slack: '', slackId: '', drive: '' };
	$: if (project && aboutFor !== project.id + JSON.stringify(stored)) {
		aboutFor = project.id + JSON.stringify(stored);
		about = { ...stored };
	}
	$: dirty = JSON.stringify(about) !== JSON.stringify(stored);
	function saveSettings() {
		factsProblem = setProjectFacts(project!.id, { slack: about.slack, slackId: about.slackId, drive: about.drive }) ?? '';
		if (!factsProblem) updateProject(project!.id, { name: about.name, summary: about.summary });
	}
	// Whether the portal can reach Slack and Drive to add people as they join.
	$: links = ($page.data.portal?.connected ?? { slack: false, drive: false }) as { slack: boolean; drive: boolean };
	// The dropdown beside a person: their place on the project and, for a lead, making them the point of contact.
	function role(id: string, value: unknown) {
		if (value === 'contact') {
			setProjectContact(project!.id, id);
			redo += 1; // the dropdown goes back to showing Lead
		} else problem = setProjectRole(project!.id, id, value === 'remove' ? null : (value as 'lead' | 'contributor')) ?? '';
	}
	const see = (value: unknown) => updateProject(project!.id, { visibility: value as Visibility });
	const ROLES = [{ value: 'lead', label: 'Lead' }, { value: 'contributor', label: 'Contributor' }, { value: 'remove', label: 'Remove from project' }];
	const CONTACT = { value: 'contact', label: 'Make point of contact' };
</script>

<svelte:head><title>{project?.name ?? 'Project'} | MAIA portal</title></svelte:head>

<div class="p-page">
	{#if !project || !visible}
		<p class="p-card p-empty">This project does not exist, or you cannot see it. <a class="p-link" href="/portal/projects/">All projects</a></p>
	{:else}
		<div class="p-head">
			<div>
				<h1><i class="{project.icon} mark" aria-hidden="true"></i>{#if current}<a href="/portal/projects/{project.id}/" title="Open the project’s people and activity">{project.name}</a>{:else}{project.name}{/if}<PageHelp /></h1>
				<p class="p-muted">
					{audience(project)}{project.open ? ', open to join' : ''}{project.status !== 'active' ? `, ${project.status === 'closed' ? 'archived' : project.status}` : ''}{stepped ? ', you are inactive' : ''}
				</p>
				{#if shownFacts.length || project.links.length}
					<dl class="facts">
						{#each shownFacts as fact}<div><dt>{fact.label}</dt><dd>{#if fact.href}<a class="p-link" href={fact.href} target="_blank" rel="noopener">{fact.value}</a>{:else}{fact.value}{/if}</dd></div>{/each}
						<!-- The project's own links, such as its Partiful or Luma page, named for where they go. -->
						{#each project.links as link}<div><dt>{rsvpHost(link.url) || 'Link'}</dt><dd><a class="p-link" href={link.url} target="_blank" rel="noopener" title="Open {link.label} on {rsvpHost(link.url) || 'its site'}">{link.label}</a></dd></div>{/each}
					</dl>
				{/if}
			</div>
			<div class="buttons">
				{#if mine}
					<button type="button" class="p-btn" title={stepped ? 'You get reminders again' : 'You stay on the project but get no reminders'} on:click={() => setProjectActive(project.id, stepped)}>
						{stepped ? 'Mark myself active' : 'Mark myself inactive'}
					</button>
					<button title="Take yourself off this project. Your logged activity stays." type="button" class="p-btn danger" on:click={leave}><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>Leave project</button>
				{:else if inside && project.status === 'active' && project.open}
					{#if asked}
						<button title="Take back your request to join" type="button" class="p-btn" aria-pressed="true" on:click={() => askToJoin(project.id)}>Withdraw request</button>
					{:else}
						<button title="Ask the leads to add you as inactive. You can log time and get no reminders." type="button" class="p-btn" on:click={() => askToJoin(project.id, true)}>Join as inactive</button>
						<button title="Ask the leads to add you to this project as an active contributor" type="button" class="p-btn primary" on:click={() => askToJoin(project.id)}>Ask to join</button>
					{/if}
				{/if}
			</div>
		</div>
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}

		{#if current}
			{#key current.id}<PageView {project} page={current} edit={mine || lead} {lead} onRemoved={() => goto(`/portal/projects/${project.id}/`)} />{/key}
		{:else}
			{#if lead}
				<section class="p-card settings">
					<header>
						<h2><i class="fa-solid fa-gear" aria-hidden="true"></i>Settings</h2>
						<button type="button" class="fold" aria-expanded={settings} aria-label={settings ? 'Hide settings' : 'Show settings'} title={settings ? 'Hide the settings' : 'Show the settings'} on:click={() => (settings = !settings)}>
							<i class="fa-solid fa-chevron-down turn" class:up={settings} aria-hidden="true"></i>
						</button>
					</header>
					{#if settings}
						<div class="two" transition:slide={{ duration: 260, easing: cubicOut }}>
							<div class="p-stack">
						<form id="project-settings" class="p-stack" on:submit|preventDefault={saveSettings}>
							<label class="p-field"><span>Name</span><input class="p-input" bind:value={about.name} required maxlength="80" /></label>
							<label class="p-field"><span>Description</span><textarea class="p-input" bind:value={about.summary} required></textarea></label>
							<label class="p-field"><span>Slack channel</span><input class="p-input" bind:value={about.slack} maxlength="90" title="The channel this project talks in, for example aisf-facilitators. People added to the project are added to it." /></label>
							<label class="p-field"><span>Slack channel link</span><input class="p-input" bind:value={about.slackId} maxlength="300" title="In Slack, open the channel and choose Copy link, then paste it here. It makes the channel’s name open the channel." /></label>
							<label class="p-field"><span>Google Drive folder</span><input class="p-input" type="url" bind:value={about.drive} maxlength="300" title="The address of the project’s Drive folder. People added to the project are given access to it." /></label>
							<div class="auto" title="When someone is added to the project they are added to the Slack channel and given the Drive folder. Leaving the project does not take either away.">
								<span>Added automatically</span>
								<span class="p-tag" class:on={links.slack}>Slack {links.slack ? 'connected' : 'not connected'}</span>
								<span class="p-tag" class:on={links.drive}>Drive {links.drive ? 'connected' : 'not connected'}</span>
							</div>
							{#if factsProblem}<p class="p-error" role="alert">{factsProblem}</p>{/if}
						</form>
							</div>
							<div class="p-stack">
						<div class="p-field"><span>Symbol</span>
							<div class="symbol">
								<button type="button" class="p-btn" aria-haspopup="true" aria-expanded={picking} title="Choose the symbol shown beside the project’s name" on:click={() => (picking = !picking)}>
									<i class={project.icon} aria-hidden="true"></i><span>Change symbol</span><i class="fa-solid fa-chevron-down small" aria-hidden="true"></i>
								</button>
								{#if picking}
									<div class="p-card menu">
										<div class="icons" role="radiogroup" aria-label="Symbol" style:grid-template-columns="repeat({ICON_COLUMNS}, 34px)">
											{#each PROJECT_ICONS as icon}
												<button type="button" role="radio" aria-checked={project.icon === icon} class:on={project.icon === icon} title="Use this symbol for the project" on:click={() => { updateProject(project.id, { icon }); picking = false; }}><i class={icon} aria-hidden="true"></i></button>
											{/each}
										</div>
									</div>
								{/if}
							</div>
						</div>
						<div class="p-field"><span>Visibility</span>
							<Select value={project.visibility} label="Visibility" options={Object.entries(VISIBILITY).map(([value, label]) => ({ value, label }))} on:change={event => see(event.detail)} />
						</div>
						<div class="p-field"><span>Joining</span>
							<Select value={project.open ? 'open' : 'closed'} label="Joining" options={[{ value: 'open', label: 'Anyone who can see it can ask to join' }, { value: 'closed', label: 'Only leads add people' }]} on:change={event => updateProject(project.id, { open: event.detail === 'open' })} />
						</div>
						<div class="ends">
							<button title="Save the name, description, Slack channel and Drive folder" type="submit" form="project-settings" class="p-btn primary" disabled={!dirty}>Save changes</button>
							{#if project.status === 'closed'}
								<button title="Make the project active again. It returns to people’s sidebars." type="button" class="p-btn" on:click={() => updateProject(project.id, { status: 'active' })}>Restore project</button>
							{:else}
								<button title="Archive the project for everyone. Its activity and pages are kept. You are asked to confirm." type="button" class="p-btn danger" on:click={archive}><i class="fa-solid fa-box-archive" aria-hidden="true"></i>Archive project</button>
							{/if}
						</div>
							</div>
						</div>
					{/if}
				</section>
			{/if}
			<div class="activity">
				<div class="p-stack">
				<section class="p-card">
					<header><h2>People</h2><span class="p-muted">{project.leadIds.length + project.contributorIds.length}</span></header>
					<ul class="p-list plain">
						{#each members as member (member.id)}
							{@const quiet = late.find(row => row.personId === member.id)}
							<li class="member" class:off={member.inactive}>
								<Avatar name={name(member.id)} small />
								<span class="grow">{#if member.id === contact}<span class="contact" title="Point of contact"><Who id={member.id} /></span>{:else}<Who id={member.id} />{/if}{#if lead && quiet && !member.inactive}<span class="p-muted">, last entry {quiet.days} days ago</span>{/if}</span>
								<span class="state p-muted">{member.inactive ? 'Inactive' : ''}</span>
								<span class="p-num sum">{byPerson.get(member.id) ?? 0} h</span>
								{#if lead}
									{#key redo}<Select small value={member.place} options={member.place === 'lead' && member.id !== contact ? [ROLES[0], CONTACT, ...ROLES.slice(1)] : ROLES} label="Place of {name(member.id)} on the project" on:change={event => role(member.id, event.detail)} />{/key}
								{:else}
									<span class="p-muted place">{PLACE[member.place]}</span>
								{/if}
							</li>
						{/each}
						{#each lead ? project.requestIds : [] as id (id)}
							<li class="member">
								<Avatar name={name(id)} small />
								<span class="grow"><Who {id} /><span class="p-muted">, asked to join{project.inactiveIds.includes(id) ? ' as inactive' : ''}</span></span>
								<button title="Add them to the project as a contributor" type="button" class="p-btn small primary" on:click={() => reviewJoin(project.id, id, true)}>Accept</button>
								<button title="Turn the request down. They are not added." type="button" class="p-btn small" on:click={() => reviewJoin(project.id, id, false)}>Decline</button>
							</li>
						{/each}
					</ul>
					{#if lead}
						<div class="p-pad add">
							<Select small searchable value="" placeholder="Add someone" label="Add someone to the project" options={candidates.map(p => ({ value: p.id, label: p.name }))} on:change={event => role(String(event.detail), 'contributor')} />
						</div>
					{/if}
				</section>

				{#if pages.length}
					<section class="p-card">
						<header><h2>Pages</h2></header>
						<ul class="p-list">
							{#each pages as item (item.id)}
								<li class="pagerow">
									<a class="p-link" href="?page={item.id}">{item.title}</a>
									{#if lead}
										{#key `${item.leadsOnly}${redo}`}<Select small value={item.leadsOnly ? 'leads' : 'all'} label="Who can see {item.title}" options={SEEN_BY} on:change={event => seenBy(item, event.detail)} />{/key}
									{:else if item.leadsOnly}<span class="p-small p-muted">Leads and exec</span>{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				</div>

				<div class="p-stack">
					{#if mine && project.status === 'active'}
						<form class="p-card" on:submit|preventDefault={log}>
							<header><h2>Log activity</h2></header>
							<div class="p-pad p-stack">
								<label class="p-field"><span>Short description</span><input class="p-input" bind:value={entry.text} required maxlength="2000" /></label>
								<div class="logrow">
									<label class="p-field"><span>Hours</span><input class="p-input" type="number" min="0" max="100" step="0.25" bind:value={entry.hours} required /></label>
									<label class="p-field"><span>Date</span><input class="p-input" type="date" max={today} bind:value={entry.date} required /></label>
								</div>
								<button title="Add this to the project’s activity with the hours it took" type="submit" class="p-btn primary save" class:done={logged} disabled={logged || !entry.text.trim()}>
									{#if logged}<i class="fa-solid fa-check" aria-hidden="true"></i>Logged{:else}Log activity{/if}
								</button>
							</div>
						</form>
					{/if}

					<section class="p-card stream">
						<header><h2>Activity</h2></header>
						<ul>
							{#each stream as item (item.id)}
								<li class:note={!!item.status}>
									<span class="when">{shortDay(item.date)}</span>
									<span class="what"><Who id={item.authorId} /> {#each words(item.text) as part}{#if part.cohort}<a class="p-link" href="/portal/aisf/?view=cohorts&cohort={part.text}" title="Follow this cohort through the term">{part.text}</a>{:else}{part.text}{/if}{/each}{#if !isAuto(item) && !item.status && item.authorId === person.id}<button title="Delete this entry of yours" type="button" class="p-link p-small undo" on:click={() => removeLogEntry(project.id, item.id)}>Delete</button>{/if}</span>
									<span class="hours" title="Hours logged">{item.status ? '' : `${item.hours} h`}</span>
								</li>
							{:else}
								<li class="p-muted">No activity logged yet.</li>
							{/each}
						</ul>
						{#if entries.length > stream.length}<div class="p-pad more"><button title="Show every entry, not just the latest 30" type="button" class="p-btn small" on:click={() => (all = true)}>Show all {entries.length}</button></div>{/if}
					</section>
				</div>
			</div>
		{/if}
	{/if}
</div>

<style>
	.buttons { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
	h1 a { color: inherit; }
	.mark { color: var(--maia-accent); font-size: 0.8em; margin-right: 10px; }
	.icons { display: grid; gap: 4px; }
	.icons button { width: 34px; height: 34px; border: 1px solid var(--maia-border); border-radius: 6px; color: var(--maia-muted); transition: color 120ms ease, border-color 120ms ease, background-color 120ms ease; }
	.icons button:hover { background: var(--p-hover); color: var(--maia-ink); }
	.icons button.on { border-color: var(--maia-accent); color: var(--maia-accent); }
	.activity { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
	.member { display: flex; align-items: center; gap: 12px; }
	.grow { flex: 1; min-width: 0; }
	.place { width: 110px; }
	.state { width: 58px; font-size: 13px; }
	.member.off :global(.p-avatar) { opacity: 0.55; }
	.sum { width: 56px; text-align: right; color: var(--maia-muted); }
	.add { border-top: 1px solid var(--maia-border); }
	.logrow { display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 12px; }
	.save { height: 36px; }
	.save.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	/* A logbook set like a ledger: the date on the left in the sidebar's small label type,
	   what was done in the middle, and the hours in their own column down the right. */
	.stream ul { list-style: none; margin: 0; padding: 12px 16px 14px; font-size: 15px; line-height: 1.5; color: color-mix(in srgb, var(--maia-ink) 72%, transparent); display: flex; flex-direction: column; gap: 9px; }
	.stream li { display: flex; align-items: baseline; gap: 12px; }
	.stream .when { flex: none; width: 3.8em; font-size: 13px; font-weight: 600; color: var(--maia-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.stream .what { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.stream .hours { flex: none; min-width: 3em; text-align: right; font-variant-numeric: tabular-nums; color: var(--maia-ink); white-space: nowrap; }
	.stream .undo { margin-left: 10px; }
	.stream .note .what { color: var(--maia-muted); }
	.stream li.p-muted { display: block; }
	.more { border-top: 1px solid var(--maia-border); }
	@media (max-width: 900px) {
		.activity { grid-template-columns: minmax(0, 1fr); }
		.place { display: none; }
	}
	/* On a phone a person's row keeps the name, state and hours on one line and lets the role picker drop below. */
	@media (max-width: 560px) {
		.member { flex-wrap: wrap; row-gap: 6px; }
		.state:empty { display: none; }
		.sum { width: auto; }
		.member :global(.p-select) { margin-left: 36px; }
	}
	.facts { display: flex; flex-wrap: wrap; gap: 4px 28px; margin: 8px 0 0; font-size: 14px; }
	.facts dt { font-size: 12px; color: var(--maia-muted); }
	.facts dd { margin: 0; }
	.symbol { position: relative; }
	.symbol > .p-btn { gap: 10px; }
	.symbol .small { font-size: 10px; color: var(--maia-muted); }
	.menu { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; padding: 10px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14); max-height: 320px; overflow-y: auto; }
	/* The point of contact is set in heavy type. */
	.contact :global(.p-who) { font-weight: 800; }
	.pagerow { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	/* People sit in a plain list, no rules between them. */
	ul.plain { padding: 6px 0; }
	ul.plain > li { border-bottom: 0; padding-top: 6px; padding-bottom: 6px; }
	/* Settings fold away at the top; open, they lay out in two columns: what the project is called, and how it behaves. */
	.settings { margin-bottom: 20px; }
	.settings h2 { display: flex; align-items: center; gap: 8px; }
	.settings h2 i { font-size: 14px; color: var(--maia-muted); }
	/* Just an arrow: no box, no words. */
	.fold { width: 28px; height: 28px; display: inline-grid; place-items: center; border-radius: 6px; }
	.fold:hover { background: var(--p-hover); }
	.fold:hover .turn { color: var(--maia-ink); }
	.turn { font-size: 12px; color: var(--maia-muted); transition: transform 220ms ease, color 120ms ease; }
	/* Each save button sits right under the field it saves. */
	.auto { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13px; color: var(--maia-muted); }
	.auto .on { color: var(--maia-accent); border-color: color-mix(in srgb, var(--maia-accent) 45%, transparent); }
	.ends { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; justify-content: space-between; flex-direction: row-reverse; margin-top: auto; }
	.two > .p-stack { height: 100%; }
	.turn.up { transform: rotate(180deg); }
	.two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px 32px; padding: 16px; border-top: 1px solid var(--maia-border); }
	@media (max-width: 800px) { .two { grid-template-columns: minmax(0, 1fr); } }
</style>
