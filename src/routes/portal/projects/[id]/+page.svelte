<script lang="ts">
	import DateField from '$lib/portal/components/DateField.svelte';
	import { rsvpHost } from '$lib/portal/events';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Who from '$lib/portal/components/Who.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import { editing as eventForm } from '$lib/portal/eventEdit';
	// One project. Opening it shows its Overview (description, Slack channel, Drive folder, links and notes)
	// at the top, where leads edit the name, description and links, then its people with the leads' settings beneath, a place to log activity and the
	// stream of it. Its other pages are listed under the project in the sidebar; ?page=<id> opens one.
	import { goto } from '$app/navigation';
	import PageView from './PageView.svelte';
	import { page } from '$app/stores';
	import Select from '$lib/portal/components/Select.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import {
		askToJoin, db, editLogEntry, leaveProject, logUpdate, me, peopleById, removeLogEntry, viewProject,
		reviewJoin, setProjectActive, setProjectContact, setProjectFacts, setProjectRole, updatePage, updateProject
	} from '$lib/portal/store';
	import { confirm } from '$lib/portal/confirm';
	import { runsAisf } from '$lib/portal/aisf';
	import { PROJECT_FACTS, VISIBILITY, slackId, slackUrl, type LogEntry, type Visibility } from '$lib/portal/model';
	import { SESSION_HOURS, activity } from '$lib/portal/activity';
	import { ICON_COLUMNS, PROJECT_ICONS, audience, automatic, canSeeProject, contactOf, editsEntry, leadsProject, listsProject, onProject, otherPages, overviewOf, pagesFor, takesViewers, viewersOf } from '$lib/portal/projects';
	import { dayKey, shortDay } from '$lib/portal/format';
	import { fromHtml } from '$lib/portal/rich';

	const today = dayKey(new Date());

	$: person = $me!;
	$: project = $db.projects.find(p => p.id === $page.params.id);
	// Everyone with Projects sees the activity and who is on it; `inside` is the rest (pages, asking to help).
	$: visible = !!project && listsProject(project, person);
	$: inside = !!project && canSeeProject(project, person);
	$: stepped = !!project?.inactiveIds.includes(person.id);
	$: mine = !!project && onProject(project, person.id);
	$: lead = !!project && leadsProject(project, person);
	// This project's events still to come, soonest first.
	$: sessions = project ? $db.events.filter(event => event.projectId === project!.id && (event.end ?? event.start) >= new Date().toISOString()).sort((a, b) => a.start.localeCompare(b.start)) : [];
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	$: asked = !!project?.requestIds.includes(person.id);
	$: viewing = !!project && viewersOf(project).includes(person.id);
	// Logged entries plus the ones the portal counts itself (a facilitated session).
	$: entries = project ? activity($db, project) : [];
	$: byPerson = entries.reduce((sums, item) => sums.set(item.authorId, (sums.get(item.authorId) ?? 0) + item.hours), new Map<string, number>());
	// Leads, then contributors, then anyone else with hours on it; by name within each.
	$: members = project ? [
		...project.leadIds.map(id => ({ id, place: 'lead' })), ...project.contributorIds.map(id => ({ id, place: 'contributor' })),
		...viewersOf(project).filter(id => !onProject(project!, id)).map(id => ({ id, place: 'viewer' }))
	// Active people first, leads before contributors, then viewers; inactive people at the bottom.
	].map(member => ({ ...member, inactive: project!.inactiveIds.includes(member.id) }))
		.sort((a, b) => Number(a.inactive) - Number(b.inactive) || PLACES.indexOf(a.place) - PLACES.indexOf(b.place) || name(a.id).localeCompare(name(b.id))) : [];
	const PLACES = ['lead', 'contributor', 'viewer'];
	const PLACE: Record<string, string> = { lead: 'Lead', contributor: 'Contributor', viewer: 'Viewer' };
	let all = false;
	$: stream = all ? entries : entries.slice(0, 30);

	// Every page this person may see, Overview included (the leads' settings list them all);
	// the Overview is shown at the top of the project, the others open on their own.
	$: pages = project && inside ? pagesFor(project, person) : [];
	$: overview = project ? pages.find(item => item === overviewOf(project!)) : undefined;
	$: others = project && inside ? otherPages(project, person) : [];
	$: current = others.find(item => item.id === $page.url.searchParams.get('page'));
	let showOverview = true;
	let writingOverview = false;
	$: candidates = $db.people.filter(p => p.role !== 'fellow' && project && !onProject(project, p.id)).sort((a, b) => a.name.localeCompare(b.name));

	// The hours box starts at a usual amount: a session's three hours for AISF facilitation, one elsewhere.
	$: usual = project && automatic(project) ? SESSION_HOURS : 1;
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
	// The point of contact, marked among the people.
	$: contact = project ? contactOf(project) : undefined;
	// The Slack channel (a link once its id is known) and the Drive folder, each shown only when a lead has filled it in.
	$: shownFacts = (Object.keys(PROJECT_FACTS) as (keyof typeof PROJECT_FACTS)[])
		.map(key => ({ label: PROJECT_FACTS[key], value: project?.facts?.[key] ? (key === 'slack' ? '#' + project.facts[key] : 'Open folder') : '', href: key === 'drive' ? project?.facts?.drive : project?.facts?.slackId ? slackUrl(project.facts.slackId) : undefined }))
		.filter(fact => fact.value);
	// Bumped when a change is cancelled, so the dropdown goes back to what is stored.
	let redo = 0;
	const SEEN_BY = [{ value: 'all', label: 'Everyone who can see the project' }, { value: 'leads', label: 'Leads and exec only' }];
	// Changing who can read a page takes effect for everyone at once, so it is confirmed first.
	async function seenBy(item: { id: string; title: string; leadsOnly?: boolean }, to: unknown) {
		const leadsOnly = to === 'leads';
		if (leadsOnly === !!item.leadsOnly) return;
		const ok = await confirm(leadsOnly
			? { title: `Limit “${item.title}” to leads and exec?`, text: 'Contributors and everyone else who can see the project will no longer be able to open this page.', yes: 'Limit page', danger: true }
			: { title: `Show “${item.title}” to everyone who can see the project?`, text: 'Everyone who can see the project will be able to open this page and read what is on it.', yes: 'Show page' });
		if (ok) updatePage(project!.id, item.id, { leadsOnly });
		else redo += 1;
	}
	async function archive() {
		if (await confirm({ title: 'Archive this project for everyone?', text: `${project!.name} leaves everyone’s sidebar and its reminders stop. Its activity and pages are kept, and a lead or an exec can restore it.`, yes: 'Archive project', danger: true })) updateProject(project!.id, { status: 'closed' });
	}
	// Changing a logbook entry in place: yours, or anyone's if you lead the project or are exec.
	let editing: { id: string; date: string; hours: number; text: string } | null = null;
	const startEdit = (item: LogEntry) => (editing = { id: item.id, date: item.date, hours: item.hours, text: item.text });
	function saveEdit() {
		if (!project || !editing) return;
		editLogEntry(project.id, editing.id, { date: editing.date, hours: editing.hours, text: editing.text });
		editing = null;
	}
	async function removeEntry(item: LogEntry) {
		if (!project) return;
		const theirs = item.authorId !== person.id;
		if (theirs && !(await confirm({ title: 'Delete this entry?', text: item.status ? `This note about ${name(item.authorId)} leaves the project’s activity.` : `${name(item.authorId)}’s entry and its ${item.hours} h leave the project’s activity.`, yes: 'Delete entry', danger: true }))) return;
		removeLogEntry(project.id, item.id);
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
	// The Overview's one Edit button: leads edit the name, description, notes, Slack channel, Drive folder and
	// symbol together and save them with one button; contributors edit the notes alone.
	let editingAbout = false;
	let about = { name: '', summary: '', notes: '', slack: '', slackId: '', drive: '' };
	let factsProblem = '';
	let aboutFor = '';
	$: stored = project ? { name: project.name, summary: project.summary, notes: overview?.body ?? '', slack: project.facts?.slack ?? '', slackId: project.facts?.slackId ? slackUrl(project.facts.slackId) : '', drive: project.facts?.drive ?? '' } : { name: '', summary: '', notes: '', slack: '', slackId: '', drive: '' };
	// Pasting a channel's link fills in its name: from a channel the portal already knows
	// (a cohort's, another project's), otherwise from Slack. Only if neither knows it is the name asked for.
	$: channel = slackId(about.slackId);
	let named = '';
	let looking = false;
	$: known = [
		...$db.cohorts.flatMap(c => [c.channels?.cohort, c.channels?.facilitators]),
		...$db.projects.map(p => (p.facts?.slackId && p.facts.slack ? { id: p.facts.slackId, name: p.facts.slack } : undefined))
	].filter(item => !!item?.id && !!item.name) as { id: string; name: string }[];
	async function lookUp() {
		const id = slackId(about.slackId);
		if (!id) return void (named = '');
		if (id === slackId(stored.slackId) && stored.slack) return void ((about.slack = stored.slack), (named = id));
		const local = known.find(item => item.id === id)?.name;
		looking = !local;
		const found = local ?? (await fetch(`/portal/api/slack-channel/?id=${id}`).then(r => (r.ok ? r.json() : { name: '' })).catch(() => ({ name: '' }))).name;
		looking = false;
		if (slackId(about.slackId) !== id) return;
		about.slack = found ?? '';
		named = found ? id : '';
	}
	$: if (project && channel && !named && stored.slack && channel === slackId(stored.slackId)) named = channel;
	$: if (project && aboutFor !== project.id + JSON.stringify(stored)) {
		aboutFor = project.id + JSON.stringify(stored);
		about = { ...stored };
	}
	$: dirty = JSON.stringify(about) !== JSON.stringify(stored);
	function saveAbout() {
		factsProblem = setProjectFacts(project!.id, { slack: channel || !about.slackId ? about.slack : '', slackId: about.slackId, drive: about.drive }) ?? '';
		if (factsProblem) return;
		updateProject(project!.id, { name: about.name, summary: about.summary });
		if (overview && about.notes !== (overview.body ?? '')) updatePage(project!.id, overview.id, { body: about.notes });
		editingAbout = false;
	}
	function startEditing() {
		showOverview = true;
		if (lead) editingAbout = true;
		else writingOverview = true;
	}
	// Formatted text pasted into the notes from a document or a table keeps its links, lists and bold.
	function pasteNotes(event: ClipboardEvent) {
		const html = event.clipboardData?.getData('text/html');
		const text = html && fromHtml(html);
		if (!text) return;
		event.preventDefault();
		const box = event.currentTarget as HTMLTextAreaElement;
		box.setRangeText(text, box.selectionStart, box.selectionEnd, 'end');
		about.notes = box.value;
	}
	function cancelAbout() {
		about = { ...stored };
		factsProblem = '';
		picking = false;
		editingAbout = false;
	}
	// Whether the portal can reach Slack and Drive to add people as they join.
	$: links = ($page.data.portal?.connected ?? { slack: false, drive: false }) as { slack: boolean; drive: boolean };
	// The dropdown beside a person: their place on the project and, for a lead, making them the point of contact.
	function role(id: string, value: unknown) {
		if (value === 'contact') {
			setProjectContact(project!.id, id);
			redo += 1; // the dropdown goes back to showing Lead
		} else if (value !== 'viewer') problem = setProjectRole(project!.id, id, value === 'remove' ? null : (value as 'lead' | 'contributor')) ?? '';
	}
	const see = (value: unknown) => updateProject(project!.id, { visibility: value as Visibility });
	const ROLES = [{ value: 'lead', label: 'Lead' }, { value: 'contributor', label: 'Contributor' }, { value: 'remove', label: 'Remove from project' }];
	const CONTACT = { value: 'contact', label: 'Make point of contact' };
	const VIEWER = { value: 'viewer', label: 'Viewer' };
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
			</div>
			<div class="buttons">
				{#if lead && project.status === 'active'}<button type="button" class="p-btn" title="Add a session to the calendar and send everyone on {project.name} an invite" on:click={() => eventForm.set({ session: project.id })}><i class="fa-solid fa-calendar-plus" aria-hidden="true"></i>Add session</button>{/if}
				{#if mine}
					<button type="button" class="p-btn" title={stepped ? 'You get reminders again' : 'You stay on the project but get no reminders'} on:click={() => setProjectActive(project.id, stepped)}>
						{stepped ? 'Mark myself active' : 'Mark myself inactive'}
					</button>
					<button title="Take yourself off this project. Your logged activity stays." type="button" class="p-btn danger" on:click={leave}><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>Leave project</button>
				{:else if inside && project.status === 'active' && (viewing || takesViewers(project))}
					<button type="button" class="p-btn" aria-pressed={viewing} title={viewing ? 'Take yourself off the project’s people list' : 'You are listed on the project as a viewer, added to its Slack channel and can comment in its Drive folder'} on:click={() => viewProject(project.id)}>
						{viewing ? 'Stop viewing' : 'Add myself as viewer'}
					</button>
				{/if}
				{#if !mine && inside && project.status === 'active' && project.open}
					{#if asked}
						<button title="Take back your request to join" type="button" class="p-btn" aria-pressed="true" on:click={() => askToJoin(project.id)}>Withdraw request</button>
					{:else}
						<button title="Ask the leads to add you to this project" type="button" class="p-btn primary" on:click={() => askToJoin(project.id)}>Ask to join</button>
					{/if}
				{/if}
			</div>
		</div>
		{#if problem}<p class="p-error problem" role="alert">{problem}</p>{/if}

		<!-- The project's pages as tabs, where the sidebar is not there to list them: on a phone, or folded to icons. -->
		{#if others.length}
			<nav class="p-tabs p-views" aria-label="{project.name} pages">
				<a href="/portal/projects/{project.id}/" aria-selected={!current} aria-current={current ? undefined : 'page'}>Overview</a>
				{#each others as item (item.id)}
					<a href="/portal/projects/{project.id}/?page={item.id}" aria-selected={current?.id === item.id} aria-current={current?.id === item.id ? 'page' : undefined}>{item.title}</a>
				{/each}
			</nav>
		{/if}

		{#if current}
			{#key current.id}<PageView {project} page={current} edit={mine || lead} {lead} onRemoved={() => goto(`/portal/projects/${project.id}/`)} />{/key}
		{:else}
			<!-- The Overview: what the project is, where it talks and keeps its files, and its notes. Open to start with. -->
			<section class="p-card overview">
				<header>
					<h2>Overview</h2>
					{#if (lead || (mine && overview)) && !editingAbout && !writingOverview}<button title={lead ? 'Change the name, description, notes, Slack channel, Drive folder and symbol' : 'Write or paste into the overview notes'} type="button" class="p-btn small edit" on:click={startEditing}>Edit</button>{/if}
					<button type="button" class="fold" aria-expanded={showOverview} aria-label={showOverview ? 'Hide the overview' : 'Show the overview'} title={showOverview ? 'Hide the overview' : 'Show the overview'} on:click={() => (showOverview = !showOverview)}>
						<i class="fa-solid fa-chevron-down turn" class:up={showOverview} aria-hidden="true"></i>
					</button>
				</header>
				{#if showOverview}
					<div class="p-pad p-stack" transition:slide={{ duration: 260, easing: cubicOut }}>
						{#if editingAbout}
							<!-- The leads' details: name, description, symbol, and where the project talks and keeps its files. -->
							<form class="p-stack about" on:submit|preventDefault={saveAbout}>
								<label class="p-field"><span>Name</span><input class="p-input" bind:value={about.name} required maxlength="80" /></label>
								<label class="p-field"><span>Description</span><textarea class="p-input" bind:value={about.summary} required></textarea></label>
								{#if overview}<label class="p-field"><span>Notes</span><textarea class="p-input notes" bind:value={about.notes} on:paste={pasteNotes} title="Shown under the description. Formatting pasted from a document is kept."></textarea></label>{/if}
								<label class="p-field"><span>Slack channel</span>
									<input class="p-input" bind:value={about.slackId} maxlength="300" placeholder="Paste the channel’s link" title="In Slack, open the channel and choose Copy link, then paste it here. People added to the project are added to the channel." on:input={lookUp} />
								</label>
								{#if channel && named === channel && about.slack}
									<p class="p-small p-muted found">#{about.slack}</p>
								{:else if (channel && !looking) || (!channel && about.slack)}
									<label class="p-field"><span>Channel name</span><input class="p-input" bind:value={about.slack} maxlength="90" title="The channel’s name as Slack shows it, for example aisf-facilitators" /></label>
								{/if}
								<label class="p-field"><span>Google Drive folder</span><input class="p-input" type="url" bind:value={about.drive} maxlength="300" placeholder="Paste the folder’s address" title="The address of the project’s Drive folder. People added to the project are given access to it." /></label>
								<div class="auto" title="When someone is added to the project they are added to the Slack channel and given the Drive folder. Leaving the project does not take either away.">
									<span class="p-small p-muted">Added automatically</span>
									<span class="p-tag" class:on={links.slack}>Slack {links.slack ? 'connected' : 'not connected'}</span>
									<span class="p-tag" class:on={links.drive}>Drive {links.drive ? 'connected' : 'not connected'}</span>
								</div>
								<div class="p-field"><span>Symbol</span>
									<button type="button" class="p-btn pick" aria-expanded={picking} title="Choose the symbol shown beside the project’s name" on:click={() => (picking = !picking)}>
										<i class={project.icon} aria-hidden="true"></i><span>Change symbol</span><i class="fa-solid fa-chevron-down small turn" class:up={picking} aria-hidden="true"></i>
									</button>
									{#if picking}
										<div class="icons" role="radiogroup" aria-label="Symbol" style:grid-template-columns="repeat({ICON_COLUMNS}, 34px)" transition:slide={{ duration: 200, easing: cubicOut }}>
											{#each PROJECT_ICONS as icon}
												<button type="button" role="radio" aria-checked={project.icon === icon} class:on={project.icon === icon} title="Use this symbol for the project" on:click={() => { updateProject(project.id, { icon }); picking = false; }}><i class={icon} aria-hidden="true"></i></button>
											{/each}
										</div>
									{/if}
								</div>
								{#if factsProblem}<p class="p-error" role="alert">{factsProblem}</p>{/if}
								<div class="row">
									<button title="Keep the details as they were" type="button" class="p-btn" on:click={cancelAbout}>Cancel</button>
									<button title="Save the overview" type="submit" class="p-btn primary" disabled={!dirty}>Save</button>
								</div>
							</form>
						{:else if project.summary && !overview?.body?.includes(project.summary.trim())}
							<p class="summary">{project.summary}</p>
						{/if}
						{#if overview && !editingAbout}
							{#key overview.id}<PageView bare bind:writing={writingOverview} {project} page={overview} edit={mine || lead} {lead} onRemoved={() => undefined} />{/key}
						{/if}
						<!-- Where the project talks and keeps its files, and its own links, under the text. -->
						{#if !editingAbout && (shownFacts.length || project.links.length)}
							<dl class="facts">
								{#each shownFacts as fact}<div><dt>{fact.label}</dt><dd>{#if fact.href}<a class="p-link" href={fact.href} target="_blank" rel="noopener">{fact.value}</a>{:else}{fact.value}{/if}</dd></div>{/each}
								{#each project.links as link}<div><dt>{rsvpHost(link.url) || 'Link'}</dt><dd><a class="p-link" href={link.url} target="_blank" rel="noopener" title="Open {link.label} on {rsvpHost(link.url) || 'its site'}">{link.label}</a></dd></div>{/each}
							</dl>
						{/if}
					</div>
				{/if}
			</section>

			<div class="activity">
				<div class="p-stack">
				<section class="p-card">
					<header><h2>People</h2><span class="p-muted">{members.length}</span></header>
					<ul class="p-list plain">
						{#each members as member (member.id)}
							<li class="member" class:off={member.inactive}>
								<Avatar name={name(member.id)} small />
								<span class="grow">{#if member.id === contact}<span class="contact" title="Point of contact"><Who id={member.id} /></span>{:else}<Who id={member.id} />{/if}</span>
								<span class="state p-muted">{member.inactive ? 'Inactive' : ''}</span>
								<span class="p-num sum">{member.place === 'viewer' ? '' : `${byPerson.get(member.id) ?? 0} h`}</span>
								{#if lead}
									{#key redo}<Select small value={member.place} options={member.place === 'viewer' ? [VIEWER, ...ROLES] : member.place === 'lead' && member.id !== contact ? [ROLES[0], CONTACT, ...ROLES.slice(1)] : ROLES} label="Place of {name(member.id)} on the project" on:change={event => role(member.id, event.detail)} />{/key}
								{:else}
									<span class="p-muted place">{PLACE[member.place]}</span>
								{/if}
							</li>
						{/each}
						{#each lead ? project.requestIds : [] as id (id)}
							<li class="member">
								<Avatar name={name(id)} small />
								<span class="grow"><Who {id} /><span class="p-muted">, asked to join</span></span>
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

				{#if lead}
					<!-- The leads' settings, folded away to start with. -->
					<section class="p-card settings">
						<header>
							<h2><i class="fa-solid fa-gear" aria-hidden="true"></i>Settings</h2>
							<button type="button" class="fold" aria-expanded={settings} aria-label={settings ? 'Hide settings' : 'Show settings'} title={settings ? 'Hide the settings' : 'Show the settings'} on:click={() => (settings = !settings)}>
								<i class="fa-solid fa-chevron-down turn" class:up={settings} aria-hidden="true"></i>
							</button>
						</header>
						{#if settings}
							<div class="p-pad p-stack" transition:slide={{ duration: 260, easing: cubicOut }}>
								<div class="p-field"><span>Visibility</span>
									<Select value={project.visibility} label="Visibility" options={Object.entries(VISIBILITY).map(([value, label]) => ({ value, label }))} on:change={event => see(event.detail)} />
								</div>
								<div class="p-field"><span>Joining</span>
									<Select value={project.open ? 'open' : 'closed'} label="Joining" options={[{ value: 'open', label: 'Anyone who can see it can ask to join' }, { value: 'closed', label: 'Only leads add people' }]} on:change={event => updateProject(project.id, { open: event.detail === 'open' })} />
								</div>
								<label class="tick" title="Anyone who can see the project can add themselves as a viewer: listed on it, added to its Slack channel, and able to comment in its Drive folder"><input type="checkbox" checked={takesViewers(project)} on:change={event => updateProject(project.id, { viewers: event.currentTarget.checked })} /> Allow viewers</label>
								<!-- Who can open each page. Pages are not added here. -->
								<div class="p-field"><span>Page access</span>
									<ul class="pagelist">
										{#each pages as item (item.id)}
											<li class="pagerow">
												{#if item === overview}<span>{item.title}</span>{:else}<a class="p-link" href="?page={item.id}">{item.title}</a>{/if}
												{#key `${item.leadsOnly}${redo}`}<Select small value={item.leadsOnly ? 'leads' : 'all'} label="Who can see {item.title}" options={SEEN_BY} on:change={event => seenBy(item, event.detail)} />{/key}
											</li>
										{/each}
									</ul>
								</div>
								<div class="ends">
									{#if project.status === 'closed'}
										<button title="Make the project active again. It returns to people’s sidebars." type="button" class="p-btn" on:click={() => updateProject(project.id, { status: 'active' })}>Restore project</button>
									{:else}
										<button title="Archive the project for everyone. Its activity and pages are kept. You are asked to confirm." type="button" class="p-btn danger" on:click={archive}><i class="fa-solid fa-box-archive" aria-hidden="true"></i>Archive project</button>
									{/if}
								</div>
							</div>
						{/if}
					</section>
				{/if}
				{#if others.length}
					<section class="p-card">
						<header><h2>Pages</h2></header>
						<ul class="p-list">
							{#each others as item (item.id)}
								<li class="pagerow">
									<a class="p-link" href="?page={item.id}">{item.title}</a>
									{#if item.leadsOnly}<span class="p-small p-muted">Leads and exec</span>{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				</div>

				<div class="p-stack">
					<!-- Sessions coming up, only when there are some. Leads add them with Add session at the top. -->
					{#if sessions.length}
						<section class="p-card">
							<header><h2>Sessions</h2></header>
							<ul class="p-list">{#each sessions as event (event.id)}<li><EventRow {event} /></li>{/each}</ul>
						</section>
					{/if}
					{#if mine && project.status === 'active' && !automatic(project)}
						<form class="p-card" on:submit|preventDefault={log}>
							<header><h2>Log activity</h2></header>
							<div class="p-pad p-stack">
								<label class="p-field"><span>Short description</span><input class="p-input" bind:value={entry.text} required maxlength="2000" /></label>
								<div class="logrow">
									<label class="p-field"><span>Hours</span><input class="p-input" type="number" min="0" max="100" step="0.25" bind:value={entry.hours} required /></label>
									<div class="p-field"><span>Date</span><DateField max={today} bind:value={entry.date} label="Date" /></div>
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
									{#if editing?.id === item.id}
										<form class="what p-stack edit" on:submit|preventDefault={saveEdit}>
											<label class="p-field"><span>Short description</span><input class="p-input" bind:value={editing.text} required maxlength="2000" /></label>
											<div class="logrow">
												<label class="p-field"><span>Hours</span><input class="p-input" type="number" min="0" max="100" step="0.25" bind:value={editing.hours} required /></label>
												<div class="p-field"><span>Date</span><DateField max={today} bind:value={editing.date} label="Date" /></div>
											</div>
											<div class="buttons">
												<button title="Keep the entry as it was" type="button" class="p-btn small" on:click={() => (editing = null)}>Cancel</button>
												<button title="Save the changes to this entry" type="submit" class="p-btn small primary" disabled={!editing.text.trim()}>Save</button>
											</div>
										</form>
									{:else}
										<span class="what"><Who id={item.authorId} /> {#each words(item.text) as part}{#if part.cohort}<a class="p-link" href="/portal/aisf/?view=attendance&cohort={part.text}" title="This cohort’s attendance">{part.text}</a>{:else}{part.text}{/if}{/each}{#if editsEntry(project, person, item)}<span class="acts"><button title="Change this entry’s description, hours or date" type="button" class="p-link p-small undo" on:click={() => startEdit(item)}>Edit</button><button title="Delete this entry" type="button" class="p-link p-small undo" on:click={() => removeEntry(item)}>Delete</button></span>{/if}</span>
										<span class="hours" title="Hours logged">{item.status ? '' : `${item.hours} h`}</span>
									{/if}
								</li>
							{:else}
								<li class="p-muted">No activity logged yet.</li>
							{/each}
						</ul>
						{#if entries.length > stream.length}<div class="p-pad more"><button title="Show every entry. Only the latest 30 are listed now." type="button" class="p-btn small" on:click={() => (all = true)}>Show all {entries.length}</button></div>{/if}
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
	.member { display: flex; align-items: center; gap: 10px; }
	.grow { flex: 1; min-width: 0; }
	.place { width: 110px; }
	/* Columns take only the room they need, so a name wraps only when it truly does not fit. */
	.state { font-size: 13px; }
	.state:empty { display: none; }
	.member.off :global(.p-avatar) { opacity: 0.55; }
	.sum { min-width: 3em; text-align: right; white-space: nowrap; color: var(--maia-muted); }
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
	.stream .edit { gap: 10px; }
	.stream .note .what { color: var(--maia-muted); }
	.stream .acts { white-space: nowrap; }
	.tick { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; }
	.tick input { accent-color: var(--maia-accent); width: 16px; height: 16px; }
	.stream li.p-muted { display: block; }
	@media (max-width: 900px) {
		.activity { grid-template-columns: minmax(0, 1fr); }
		.place { display: none; }
	}
	/* On a phone a person's row keeps the name, state and hours on one line and lets the role picker drop below. */
	@media (max-width: 560px) {
		.member { flex-wrap: wrap; row-gap: 6px; }
		.sum { width: auto; }
		.member :global(.p-select) { margin-left: 36px; }
	}
	.facts { display: flex; flex-wrap: wrap; gap: 4px 28px; margin: 8px 0 0; font-size: 14px; }
	.facts dt { font-size: 12px; color: var(--maia-muted); }
	.facts dd { margin: 0; }
	/* The symbols open in place under the button, so nothing floats over the page. */
	.pick { gap: 10px; align-self: flex-start; }
	.pick .small { font-size: 10px; color: var(--maia-muted); }
	/* Six rows show at once; the rest scroll, with a scrollbar always shown so it is plain there are more. */
	/* The portal hides scrollbars everywhere (portal.css); this one is put back. Styling the bar itself makes Chrome
	   and Safari draw it even where scrollbars normally hide until scrolled. */
	.icons { max-height: 230px; overflow-y: scroll; padding: 6px; border: 1px solid var(--maia-border); border-radius: 8px; align-self: flex-start; scrollbar-width: auto; }
	.icons::-webkit-scrollbar { display: block; width: 10px; }
	.icons::-webkit-scrollbar-track { background: var(--p-hover); border-radius: 5px; margin: 4px 0; }
	.icons::-webkit-scrollbar-thumb { background: var(--maia-muted); border-radius: 5px; border: 2px solid transparent; background-clip: padding-box; }
	@supports not selector(::-webkit-scrollbar) { .icons { scrollbar-width: thin; scrollbar-color: var(--maia-muted) var(--p-hover); } }
	.about .notes { min-height: 180px; line-height: 1.6; }
	.overview { margin-bottom: 20px; }
	/* A refusal sits between the title and the Overview with the same room above and below. */
	.problem { margin: -6px 0 16px; }
	.overview .facts { margin: 0; padding-top: 12px; }
	.overview header .edit { margin-left: auto; margin-right: 4px; }
	.overview header, .settings header { display: flex; align-items: center; justify-content: space-between; }
	.found { margin: -6px 0 0; }
	.summary { margin: 0; font-size: 15px; white-space: pre-line; }
	.about .row { display: flex; gap: 8px; justify-content: flex-end; }
	/* The point of contact is set in heavy type. */
	.contact :global(.p-who) { font-weight: 800; }
	.pagelist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
	.pagerow { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	/* People sit in a plain list, no rules between them. */
	ul.plain { padding: 6px 0; }
	ul.plain > li { border-bottom: 0; padding-top: 6px; padding-bottom: 6px; }
	/* Settings sit under People and fold away. */
	.settings h2 { display: flex; align-items: center; gap: 8px; }
	.settings h2 i { font-size: 14px; color: var(--maia-muted); }
	/* Just an arrow: no box, no words. */
	.fold { width: 28px; height: 28px; display: inline-grid; place-items: center; border-radius: 6px; }
	.fold:hover { background: var(--p-hover); }
	.fold:hover .turn { color: var(--maia-ink); }
	.turn { font-size: 12px; color: var(--maia-muted); transition: transform 220ms ease, color 120ms ease; }
	.auto { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13px; color: var(--maia-muted); }
	.auto .on { color: var(--maia-accent); border-color: color-mix(in srgb, var(--maia-accent) 45%, transparent); }
	.ends { display: flex; justify-content: flex-end; padding-top: 12px; }
	.turn.up { transform: rotate(180deg); }
</style>
