<script lang="ts">
	import PostButton from '$lib/portal/components/PostButton.svelte';
	import DateField from '$lib/portal/components/DateField.svelte';
	import { rsvpHost } from '$lib/portal/events';
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Who from '$lib/portal/components/Who.svelte';
	import EventRow from '$lib/portal/components/EventRow.svelte';
	import { editing as eventForm } from '$lib/portal/eventEdit';
	// One project. Opening it shows its Overview (description, Slack channel, Drive folder, links and notes)
	// at the top, where leads edit the name, description and links, then its people, a place to log activity and the
	// stream of it. Its other pages are listed under the project in the sidebar; ?page=<id> opens one.
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { ranIn, semesters } from '$lib/portal/history';
	import PageView from './PageView.svelte';
	import { page } from '$app/stores';
	import Select from '$lib/portal/components/Select.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import SlackLink from '$lib/portal/components/SlackLink.svelte';
	import {
		askToJoin, db, editLogEntry, leaveProject, logUpdate, me, peopleById, removeLogEntry,
		reviewJoin, setProjectActive, setProjectContact, setPartChannel, setProjectFacts, setProjectParts, setProjectRole, updatePage, updateProject
	} from '$lib/portal/store';
	import { pickPeople } from '$lib/portal/pickPeople';
	import { confirm } from '$lib/portal/confirm';
	import { runsAisf } from '$lib/portal/aisf';
	import { PROJECT_FACTS, can, runsOperations, slackId, slackUrl, type LogEntry } from '$lib/portal/model';
	import { SESSION_HOURS, activity } from '$lib/portal/activity';
	import { ICON_COLUMNS, MAIN_AREA, PROJECT_ICONS, MOVED, areasOf, automatic, canSeeProject, channelsOf, contactOf, editsEntry, heartOf, leadsProject, onProject, otherPages, overviewOf, pagesFor, placeLine } from '$lib/portal/projects';
	import { keepDraft, keptDraft } from '$lib/portal/drafts';
	import { dayKey, shortDay } from '$lib/portal/format';
	import Heart from '$lib/portal/components/Heart.svelte';
	import ProjectUpdates from '$lib/portal/components/ProjectUpdates.svelte';
	import ProjectStatus from '$lib/portal/components/ProjectStatus.svelte';
	import { hasPulse } from '$lib/portal/pulse';
	import { postsUpdates } from '$lib/portal/updates';
	import FeedbackBox from '$lib/portal/components/FeedbackBox.svelte';
	import { feedbackCount } from '$lib/portal/feedback';
	import FoodList from '$lib/portal/components/FoodList.svelte';
	import { fromHtml } from '$lib/portal/rich';

	const today = dayKey(new Date());

	$: person = $me!;
	$: said = feedbackCount($db, person, { projectId: project?.id ?? '' });
	$: project = $db.projects.find(p => p.id === $page.params.id);
	// A project folded into another opens there, on the same page of it.
	$: if (browser && !project && MOVED[$page.params.id ?? '']) goto(`/portal/projects/${MOVED[$page.params.id ?? '']}/${$page.url.search}${$page.url.hash}`, { replaceState: true });
	// Organizers and exec only (opening.ts).
	$: visible = !!project && canSeeProject(project, person);
	$: stepped = !!project?.inactiveIds.includes(person.id);
	// Under the name: only what is out of the ordinary, an archived or undecided project, or that you are inactive on it.
	$: headNote = project ? [project.status === 'closed' ? 'Archived' : project.status === 'active' ? '' : project.status === 'proposed' ? 'Proposed' : 'Declined', stepped ? (project.status === 'active' ? 'You are inactive' : 'you are inactive') : ''].filter(Boolean).join(', ') : '';
	$: mine = !!project && onProject(project, person.id);
	$: lead = !!project && leadsProject(project, person);
	// This project's events still to come, soonest first.
	$: sessions = project ? $db.events.filter(event => event.projectId === project!.id && (event.end ?? event.start) >= new Date().toISOString()).sort((a, b) => a.start.localeCompare(b.start)) : [];
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	$: asked = !!project?.requestIds.includes(person.id);
	// Logged entries plus the ones the portal counts itself (a facilitated session).
	$: entries = project ? activity($db, project) : [];
	$: byPerson = entries.reduce((sums, item) => sums.set(item.authorId, (sums.get(item.authorId) ?? 0) + item.hours), new Map<string, number>());
	// Leads, then contributors, then anyone else with hours on it; by name within each.
	$: members = project ? [
		...project.leadIds.map(id => ({ id, place: 'lead' })), ...project.contributorIds.map(id => ({ id, place: 'contributor' }))
	// Active people first, leads before contributors; inactive people at the bottom.
	].map(member => ({ ...member, inactive: project!.inactiveIds.includes(member.id) }))
		.sort((a, b) => Number(a.inactive) - Number(b.inactive) || PLACES.indexOf(a.place) - PLACES.indexOf(b.place) || name(a.id).localeCompare(name(b.id))) : [];
	const PLACES = ['lead', 'contributor'];
	let all = false;
	$: stream = all ? entries : entries.slice(0, 30);
	// A date from another year carries the year, and the date column widens to hold it.
	$: dates = stream.some(item => shortDay(item.date).includes(',')) ? '6.6em' : '3.8em';

	// Every page this person may see, Overview included (the leads' settings list them all);
	// the Overview is shown at the top of the project, the others open on their own.
	$: pages = project && visible ? pagesFor(project, person) : [];
	$: overview = project ? pages.find(item => item === overviewOf(project!)) : undefined;
	$: others = project && visible ? otherPages(project, person) : [];
	$: current = others.find(item => item.id === $page.url.searchParams.get('page'));
	// A program kept as a project (Doing Good in the Age of AGI) has an Operations tab with its food, for the Operations title and exec.
	$: operates = !!project && project.tool === 'activity' && runsOperations(person);
	$: feeding = operates && $page.url.searchParams.get('page') === 'operations';
	$: sittings = project && operates ? [{ id: project.id, name: 'Everyone taking part', when: '', people: members.filter(m => !m.inactive).flatMap(m => $peopleById.get(m.id) ?? []) }] : [];
	let showOverview = true;
	let writingOverview = false;
	$: candidates = pickPeople($db.people.filter(p => project && !onProject(project, p.id)).sort((a, b) => a.name.localeCompare(b.name)));

	// The hours box starts at a usual amount: a session's three hours for AISF facilitation, one elsewhere.
	$: usual = project && automatic(project) ? SESSION_HOURS : 1;
	let entry = { date: today, hours: 1, text: '' };
	let usualFor = '';
	$: if (project && usualFor !== project.id) {
		usualFor = project.id;
		entry = keptDraft(`log:${project.id}`, { date: today, hours: usual, text: '' });
		const left = keptDraft<typeof editing>(`log-edit:${project.id}`, null);
		editing = left && JSON.stringify(entryOf(entries.find(item => item.id === left.id))) === JSON.stringify(left.was) ? left : null;
	}
	// Activity not logged yet, and a change to an entry, are there again (drafts.ts).
	$: if (project && usualFor === project.id) keepDraft(`log:${project.id}`, entry.text.trim() ? entry : null);
	$: if (project && usualFor === project.id) keepDraft(`log-edit:${project.id}`, editing && JSON.stringify(entryOf(editing)) !== JSON.stringify(editing.was) ? editing : null);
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
	// A project with roles can have a channel for each as well.
	$: channels = project && visible ? channelsOf(project) : [];
	$: areas = project && visible ? areasOf(project) : [];
	$: folder = visible ? project?.facts?.drive : undefined;
	// Bumped when a change is cancelled, so the dropdown goes back to what is stored.
	let redo = 0;
	async function archive() {
		if (await confirm({ title: 'Archive this project for everyone?', text: `${project!.name} leaves everyone’s sidebar and its reminders stop. Its activity and pages are kept, and a lead or an exec can restore it.`, yes: 'Archive project', danger: true })) updateProject(project!.id, { status: 'closed' });
	}
	// Changing a logbook entry in place: yours, or anyone's if you lead the project or are exec.
	let editing: { id: string; date: string; hours: number; text: string; was?: ReturnType<typeof entryOf> } | null = null;
	function entryOf(item?: { date: string; hours: number; text: string }) {
		return item && { date: item.date, hours: item.hours, text: item.text };
	}
	const startEdit = (item: LogEntry) => (editing = { id: item.id, date: item.date, hours: item.hours, text: item.text, was: entryOf(item) });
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
	let picking = false;
	// The Overview's one Edit button: leads edit the name, description, notes, Slack channel, Drive folder and
	// symbol together and save them with one button; contributors edit the notes alone.
	let editingAbout = false;
	type Channels = Record<string, { name: string; link: string; drive: string }>;
	let about = { name: '', summary: '', notes: '', slack: '', slackId: '', drive: '', doc: '', plan: '', ran: '', parts: {} as Channels };
	let factsProblem = '';
	let aboutFor = '';
	$: stored = project ? { name: project.name, summary: project.summary, notes: overview?.body ?? '', slack: project.facts?.slack ?? '', slackId: project.facts?.slackId ? slackUrl(project.facts.slackId) : '', drive: project.facts?.drive ?? '', doc: project.facts?.doc ?? '', plan: project.facts?.plan ?? '', ran: project.facts?.ran ?? '', parts: Object.fromEntries((project.parts ?? []).map(part => [part.id, { name: part.slack?.name ?? '', link: part.slack?.id ? slackUrl(part.slack.id) : '', drive: part.drive ?? '' }])) as Channels } : { name: '', summary: '', notes: '', slack: '', slackId: '', drive: '', doc: '', plan: '', ran: '', parts: {} as Channels };
	// Pasting a channel's link fills in its name: from a channel the portal already knows
	// (a cohort's, another project's), otherwise from Slack. Only if neither knows it is the name asked for.
	$: channel = slackId(about.slackId);
	let named = '';
	let looking = false;
	$: known = [
		...$db.cohorts.flatMap(c => [c.channels?.cohort, c.channels?.facilitators]),
		...$db.projects.flatMap(channelsOf)
	].filter(item => !!item?.id && !!item.name) as { id: string; name: string }[];
	const nameOf = async (id: string): Promise<string> => known.find(item => item.id === id)?.name
		?? (await fetch(`/portal/api/slack-channel/?id=${id}`).then(r => (r.ok ? r.json() : { name: '' })).catch(() => ({ name: '' }))).name ?? '';
	async function lookUpPart(part: string) {
		const id = slackId(about.parts[part].link);
		const found = id ? await nameOf(id) : '';
		if (about.parts[part] && slackId(about.parts[part].link) === id) about.parts[part].name = found;
	}
	async function lookUp() {
		const id = slackId(about.slackId);
		if (!id) return void (named = '');
		if (id === slackId(stored.slackId) && stored.slack) return void ((about.slack = stored.slack), (named = id));
		looking = !known.some(item => item.id === id);
		const found = await nameOf(id);
		looking = false;
		if (slackId(about.slackId) !== id) return;
		about.slack = found ?? '';
		named = found ? id : '';
	}
	$: if (project && channel && !named && stored.slack && channel === slackId(stored.slackId)) named = channel;
	let aboutOf = '';
	$: if (project && aboutFor !== project.id + JSON.stringify(stored)) {
		aboutFor = project.id + JSON.stringify(stored);
		about = structuredClone(lead ? keptDraft(`overview:${project.id}`, stored, { was: stored }) : stored);
		// Details not saved yet are there again, with the form open (drafts.ts).
		if (aboutOf !== project.id) {
			aboutOf = project.id;
			editingAbout = JSON.stringify(about) !== JSON.stringify(stored);
			writingOverview = false;
		}
	}
	$: dirty = JSON.stringify(about) !== JSON.stringify(stored);
	$: if (project && lead) keepDraft(`overview:${project.id}`, editingAbout && dirty ? about : null, { was: stored });
	function saveAbout() {
		factsProblem = setProjectFacts(project!.id, { slack: channel || !about.slackId ? about.slack : '', slackId: about.slackId, drive: about.drive, doc: about.doc, plan: about.plan, ran: about.ran }) ?? '';
		for (const part of parts) {
			const { name, link, drive } = about.parts[part.id];
			if (!factsProblem && (name !== stored.parts[part.id].name || link !== stored.parts[part.id].link || drive !== stored.parts[part.id].drive)) factsProblem = setPartChannel(project!.id, part.id, { name, link, drive }) ?? '';
		}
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
		about = structuredClone(stored);
		factsProblem = '';
		picking = false;
		editingAbout = false;
	}
	// Whether the portal can reach Slack to add people as they join.
	$: links = ($page.data.portal?.connected ?? { slack: false }) as { slack: boolean };
	// The dropdown beside a person: their place on the project and, for a lead, making them the point of contact.
	function role(id: string, value: unknown) {
		if (value === 'contact') {
			setProjectContact(project!.id, id);
			redo += 1; // the dropdown goes back to showing Lead
		} else problem = setProjectRole(project!.id, id, value === 'remove' ? null : (value as 'lead' | 'contributor')) ?? '';
	}
	// On a project with roles, the dropdown ticks as many as someone holds. A lead does what every role does, so theirs says only Lead;
	// the roles they held before are kept for when they stop leading. The last entries act on the person instead.
	$: parts = project?.parts ?? [];
	$: inParts = (id: string) => parts.filter(part => part.personIds.includes(id)).map(part => part.id);
	$: held = (id: string) => (project!.leadIds.includes(id) ? ['lead'] : inParts(id));
	function setHeld(id: string, value: string[]) {
		if (value.includes('contact') || value.includes('remove')) role(id, value.includes('remove') ? 'remove' : 'contact');
		else setProjectParts(project!.id, id, project!.leadIds.includes(id) ? inParts(id) : value);
	}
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
				{#if headNote || semesters(project)}<p class="p-muted">{[semesters(project), headNote].filter(Boolean).join('. ')}</p>{/if}
			</div>
			<div class="buttons">
				{#if lead && project.status === 'active'}<button type="button" class="p-btn" title="Add a session to the calendar and send everyone on {project.name} an invite" on:click={() => eventForm.set({ session: project.id })}><i class="fa-solid fa-calendar-plus" aria-hidden="true"></i>Add session</button>{/if}
				{#if mine}
					<button type="button" class="p-btn" title={stepped ? 'You get reminders again' : 'You stay on the project but get no reminders'} on:click={() => setProjectActive(project.id, stepped)}>
						{stepped ? 'Mark myself active' : 'Mark myself inactive'}
					</button>
					<button title="Take yourself off this project. Your logged activity stays." type="button" class="p-btn danger" on:click={leave}><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>Leave project</button>
				{/if}
				{#if lead && project.status === 'closed'}
					<button title="Make the project active again. It returns to people’s sidebars." type="button" class="p-btn" on:click={() => updateProject(project.id, { status: 'active' })}>Restore project</button>
				{:else if lead && project.status === 'active'}
					<button title="Archive the project for everyone. Its activity is kept. You are asked to confirm." type="button" class="p-btn danger" on:click={archive}><i class="fa-solid fa-box-archive" aria-hidden="true"></i>Archive project</button>
				{/if}
				{#if !mine && project.status === 'active'}
					{#if asked}
						<button title="Take back your request to join" type="button" class="p-btn" aria-pressed="true" on:click={() => askToJoin(project.id)}>Withdraw request</button>
					{:else}
						<PostButton label="Ask to join" title="Ask the leads to add you to this project" on:click={() => askToJoin(project.id)} />
					{/if}
				{/if}
			</div>
		</div>
		{#if problem}<p class="p-error problem" role="alert">{problem}</p>{/if}

		{#if operates && !current}
			<div class="p-tabs" role="tablist">
				<button role="tab" aria-selected={!feeding} on:click={() => goto(`/portal/projects/${project.id}/`, { replaceState: true, noScroll: true, keepFocus: true })}>Overview</button>
				<button role="tab" aria-selected={feeding} on:click={() => goto(`/portal/projects/${project.id}/?page=operations`, { replaceState: true, noScroll: true, keepFocus: true })}>Operations</button>
			</div>
		{/if}
		{#if feeding}<FoodList {sittings} empty="" />
		{:else if current}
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
									<input class="p-input" bind:value={about.slackId} maxlength="300" placeholder="Paste the channel’s link" title="In Slack, open the channel and choose Copy link, then paste it here. {parts.length ? 'The project’s leads' : 'People added to the project'} are added to the channel." on:input={lookUp} />
								</label>
								{#if channel && named === channel && about.slack}
									<p class="p-small p-muted found">#{about.slack}</p>
								{:else if (channel && !looking) || (!channel && about.slack)}
									<label class="p-field"><span>Channel name</span><input class="p-input" bind:value={about.slack} maxlength="90" title="The channel’s name as Slack shows it, for example aisf-facilitators" /></label>
								{/if}
								{#each parts as part (part.id)}
									<label class="p-field"><span>{part.name} Slack channel</span>
										<input class="p-input" bind:value={about.parts[part.id].link} maxlength="300" placeholder="Paste the channel’s link" title="People given the {part.name} role, and the project’s leads, are added to this channel." on:input={() => lookUpPart(part.id)} />
									</label>
									{#if known.some(item => item.id === slackId(about.parts[part.id].link) && item.name === about.parts[part.id].name)}
										<p class="p-small p-muted found">#{about.parts[part.id].name}</p>
									{:else if slackId(about.parts[part.id].link)}
										<label class="p-field"><span>{part.name} channel name</span><input class="p-input" bind:value={about.parts[part.id].name} maxlength="90" title="The channel’s name as Slack shows it. Filled in from the link when the portal can read the channel." /></label>
									{/if}
								{/each}
								<label class="p-field"><span>Google Drive folder</span><input class="p-input" type="url" bind:value={about.drive} maxlength="300" placeholder="Paste the folder’s address" title="The address of the project’s Drive folder, linked from the Overview." /></label>
								{#each parts as part (part.id)}<label class="p-field"><span>{part.name} Drive folder</span><input class="p-input" type="url" bind:value={about.parts[part.id].drive} maxlength="300" placeholder="Paste the folder’s address" title="The subfolder for this role, linked from the Overview." /></label>{/each}
								<label class="p-field"><span>Briefs and Updates doc</span><input class="p-input" type="url" bind:value={about.doc} maxlength="300" placeholder="Paste the doc’s address" title="The Google Doc Atlas copies this project’s briefs and updates into. Share it with Atlas as an Editor." /></label>
								<label class="p-field"><span>Planning Doc</span><input class="p-input" type="url" bind:value={about.plan} maxlength="300" placeholder="Paste the doc’s address" title="The Google Doc the team plans in, linked from the Overview." /></label>
								<label class="p-field"><span>{project.status === 'closed' ? 'Semester it ran in' : 'Semesters'}</span><input class="p-input" bind:value={about.ran} maxlength="60" placeholder={(project.status === 'closed' && ranIn(project, activity($db, project))) || 'FA25, SP26'} title={project.status === 'closed' ? 'Shown beside the project under Archived. Left empty, it is worked out from the activity logged.' : 'Shown beside the project’s name. Leave it empty for a project that runs all year.'} /></label>
								<div class="auto" title="When someone is added to the project{parts.length ? ' or given a role' : ''} they are added to {parts.length ? 'the channels of their roles, and leads to all of them' : 'the Slack channel'}. Leaving the project does not take them out.">
									<span class="p-small p-muted">Added automatically</span>
									<span class="p-tag" class:on={links.slack}>Slack {links.slack ? 'connected' : 'not connected'}</span>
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
						{#if !editingAbout && (channels.length || folder || project.facts?.doc || project.facts?.plan || project.links.length)}
							<dl class="facts">
								{#each [{ name: 'Briefs and Updates', url: project.facts?.doc }, { name: 'Planning Doc', url: project.facts?.plan }] as { name, url }}{#if url}<div><dt>{name}</dt><dd><a class="p-link" href={url} target="_blank" rel="noopener" title="Open the {name} of {project.name} in Google Docs">Open doc</a></dd></div>{/if}{/each}
								<!-- On a project with areas, each has its channel and folder together. -->
								{#each areas as area (area.id)}{#if area.slack || area.drive}<div><dt>{area.name}</dt>{#if area.slack}<dd><SlackLink name={area.slack.name} id={area.slack.id} /></dd>{/if}{#if area.drive}<dd><a class="p-link" href={area.drive} target="_blank" rel="noopener">{area.id === MAIN_AREA ? 'Drive folder' : `${area.name} folder`}</a></dd>{/if}</div>{/if}{/each}
								{#if !areas.length && channels.length}<div><dt>{channels.length > 1 ? 'Slack channels' : PROJECT_FACTS.slack}</dt>{#each channels as channel (channel.name)}<dd><SlackLink name={channel.name} id={channel.id} /></dd>{/each}</div>{/if}
								{#if !areas.length && folder}<div><dt>{PROJECT_FACTS.drive}</dt><dd><a class="p-link" href={folder} target="_blank" rel="noopener">Open folder</a></dd></div>{/if}
								{#each project.links as link}<div><dt>{rsvpHost(link.url) || 'Link'}</dt><dd><a class="p-link" href={link.url} target="_blank" rel="noopener" title="Open {link.label} on {rsvpHost(link.url) || 'its site'}">{link.label}</a></dd></div>{/each}
							</dl>
						{/if}
					</div>
				{/if}
			</section>

			{#if project.status !== 'proposed' && project.status !== 'declined' && (hasPulse(project) || project.pulse?.length)}{#key project.id}<ProjectStatus {project} {person} />{/key}{/if}
			{#if postsUpdates(project, person) || project.updates?.length}{#key project.id}<ProjectUpdates {project} {person} />{/key}{/if}

			<div class="activity">
				<div class="p-stack">
				<section class="p-card">
					<header><h2>People</h2><span class="p-muted">{members.length}</span></header>
					<ul class="p-list plain">
						{#each members as member (member.id)}
							<li class="member" class:off={member.inactive} class:roles={parts.length > 0}>
								<Avatar peek id={member.id} name={name(member.id)} />
								<span class="grow">{#if member.id === contact}<span class="contact" title="Point of contact"><Who id={member.id} /></span>{:else}<Who id={member.id} />{/if}</span>
								<span class="state p-muted">{member.inactive ? 'Inactive' : ''}</span>
								<span class="p-num sum">{byPerson.get(member.id) ?? 0} h</span>
								{#if lead && parts.length}
									{#key redo}<Select small multiple joiner=" & " value={held(member.id)} placeholder="Contributor" options={[ROLES[0], ...(member.place === 'lead' ? [] : parts.map(part => ({ value: part.id, label: part.name }))), ...(member.place === 'lead' && member.id !== contact ? [CONTACT] : []), ROLES[2]]} label="Roles of {name(member.id)} on the project" on:change={event => setHeld(member.id, [event.detail].flat().map(String))} />{/key}
								{:else if lead}
									{#key redo}<Select small value={member.place} options={member.place === 'lead' && member.id !== contact ? [ROLES[0], CONTACT, ...ROLES.slice(1)] : ROLES} label="Place of {name(member.id)} on the project" on:change={event => role(member.id, event.detail)} />{/key}
								{:else}
									<span class="p-muted place">{placeLine(project, member.id)}</span>
								{/if}
							</li>
						{/each}
						{#each lead ? project.requestIds : [] as id (id)}
							<li class="member">
								<Avatar peek {id} name={name(id)} />
								<span class="grow"><Who {id} /><span class="p-muted">, asked to join</span></span>
								<button title="Add them to the project as a contributor" type="button" class="p-btn small primary" on:click={() => reviewJoin(project.id, id, true)}>Accept</button>
								<button title="Turn the request down. They are not added." type="button" class="p-btn small" on:click={() => reviewJoin(project.id, id, false)}>Decline</button>
							</li>
						{/each}
					</ul>
					{#if lead}
						<div class="p-pad add">
							<Select small searchable value="" placeholder="Add someone" label="Add someone to the project" options={candidates} on:change={event => role(String(event.detail), 'contributor')} />
						</div>
					{/if}
				</section>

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

				{#if project.status === 'active'}{#key project.id}<section class="p-card" id="feedback">
					<header><h2>Feedback and suggestions</h2>{#if said}<span class="p-muted">{said}</span>{/if}</header>
					<div class="p-pad"><FeedbackBox about={{ projectId: project.id }} {person} /></div>
				</section>{/key}{/if}
				</div>

				<div class="p-stack">
					<!-- Sessions coming up, only when there are some. Leads add them with Add session at the top. -->
					{#if sessions.length}
						<section class="p-card">
							<header><h2>Sessions</h2></header>
							<ul class="p-list">{#each sessions as event (event.id)}<li><EventRow {event} comments /></li>{/each}</ul>
						</section>
					{/if}
					{#if mine && project.status === 'active' && !automatic(project)}
						<form id="log" class="p-card log-form" on:submit|preventDefault={log}>
							<header><h2>Log activity</h2></header>
							<div class="p-pad p-stack">
								<label class="p-field"><span>Short description</span><input class="p-input" bind:value={entry.text} required maxlength="2000" /></label>
								<div class="logrow">
									<label class="p-field"><span>Hours</span><input class="p-input" type="number" min="0" max="100" step="0.25" bind:value={entry.hours} required /></label>
									<div class="p-field" data-must="done"><span>Date</span><DateField max={today} bind:value={entry.date} label="Date" /></div>
								</div>
								{#if project.tool === 'aisf'}<p class="p-small p-muted counted">Sessions you facilitate are counted for you, {SESSION_HOURS} hours each.</p>{/if}
								<button title="Add this to the project’s activity with the hours it took" type="submit" class="p-btn primary save" class:done={logged} disabled={logged}>
									{#if logged}<i class="fa-solid fa-check" aria-hidden="true"></i>Logged{:else}Log activity{/if}
								</button>
							</div>
						</form>
					{/if}

					<section class="p-card stream">
						<header><h2>Activity</h2></header>
						<ul style:--dates={dates}>
							{#each stream as item (item.id)}
								<li class:note={!!item.status}>
									<span class="when">{shortDay(item.date)}</span>
									{#if editing?.id === item.id}
										<form class="what p-stack edit" on:submit|preventDefault={saveEdit}>
											<label class="p-field"><span>Short description</span><input class="p-input" bind:value={editing.text} required maxlength="2000" /></label>
											<div class="logrow">
												<label class="p-field"><span>Hours</span><input class="p-input" type="number" min="0" max="100" step="0.25" bind:value={editing.hours} required /></label>
												<div class="p-field" data-must="done"><span>Date</span><DateField max={today} bind:value={editing.date} label="Date" /></div>
											</div>
											<div class="buttons">
												<button title="Keep the entry as it was" type="button" class="p-btn small" on:click={() => (editing = null)}>Cancel</button>
												<button title="Save the changes to this entry" type="submit" class="p-btn small primary">Save</button>
											</div>
										</form>
									{:else}
										<span class="what"><Who id={item.authorId} /> {#each words(item.text) as part}{#if part.cohort}<a class="p-link" href="/portal/aisf/?view=attendance&cohort={part.text}" title="This cohort’s attendance">{part.text}</a>{:else}{part.text}{/if}{/each}{#if editsEntry(project, person, item)}<span class="acts"><button title="Change this entry’s description, hours or date" type="button" class="p-link p-small undo" on:click={() => startEdit(item)}>Edit</button><button title="Delete this entry" type="button" class="p-link p-small undo" on:click={() => removeEntry(item)}>Delete</button></span>{/if}</span>
										{#if !item.status}<Heart on={heartOf(project, item)} />{/if}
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
	.counted { margin: 0; }
	.buttons { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
	@media (max-width: 860px) { .buttons { justify-content: flex-start; } }
	h1 a { color: inherit; }
	.mark { color: var(--maia-accent); font-size: 0.8em; margin-right: 10px; vertical-align: 0.06em; }
	.icons { display: grid; gap: 4px; }
	.icons button { width: 34px; height: 34px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); color: var(--maia-muted); transition: color 120ms ease, border-color 120ms ease, background-color 120ms ease; }
	.icons button:hover { background: var(--p-hover); color: var(--maia-ink); }
	.icons button.on { border-color: var(--maia-accent); color: var(--maia-accent); }
	.activity { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
	.member { display: flex; align-items: center; gap: 10px; }
	.grow { flex: 1; min-width: 0; }
	.place { width: 110px; }
	/* Columns take only the room they need, so a name wraps only when it truly does not fit. */
	.state { font-size: 13px; }
	.state:empty { display: none; }
	/* The same size as the photos on the project cards. */
	.member :global(.p-avatar) { width: 32px; height: 32px; font-size: 12px; }
	.member.off :global(.p-avatar) { opacity: 0.55; }
	.sum { min-width: 3em; text-align: right; white-space: nowrap; color: var(--maia-muted); }
	.logrow { display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 12px; }
	.save { height: 36px; }
	.save.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	/* A logbook set like a ledger: the date on the left in the sidebar's small label type,
	   what was done in the middle, and the hours in their own column down the right. */
	.stream ul { list-style: none; margin: 0; padding: 12px 16px 14px; font-size: 15px; line-height: 1.5; color: color-mix(in srgb, var(--maia-ink) 72%, transparent); display: flex; flex-direction: column; gap: 9px; }
	.stream li { display: flex; align-items: center; gap: 12px; }
	.stream .when { flex: none; width: var(--dates); font-size: 13px; font-weight: 600; color: var(--maia-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.stream .what { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.stream .hours { flex: none; min-width: 3em; text-align: right; font-variant-numeric: tabular-nums; color: var(--maia-ink); white-space: nowrap; }
	.stream .undo { margin-left: 10px; }
	.stream .edit { gap: 10px; }
	.stream .note .what { color: var(--maia-muted); }
	.stream .acts { white-space: nowrap; }
	.stream li.p-muted { display: block; }
	@media (max-width: 900px) {
		.activity { grid-template-columns: minmax(0, 1fr); }
		.place { display: none; }
	}
	/* On a phone a person's row keeps the name, state and hours on one line and lets the role picker drop below. */
	@media (max-width: 560px) {
		.member { flex-wrap: wrap; row-gap: 6px; }
		.sum { width: auto; }
		/* Several roles need the room, so the name keeps the first line. */
		.member.roles .grow { flex-basis: 50%; }
		.member :global(.p-select) { margin-left: 36px; }
	}
	.facts { display: flex; flex-wrap: wrap; gap: 4px 28px; margin: 8px 0 0; font-size: 14px; }
	.facts dt { font-size: 12px; color: var(--maia-muted); }
	.facts dd { margin: 0; }
	.facts dd + dd { margin-left: 12px; }
	.facts dd { display: inline-block; }
	/* The symbols open in place under the button, so nothing floats over the page. */
	.pick { gap: 10px; align-self: flex-start; }
	.pick .small { font-size: 10px; color: var(--maia-muted); }
	/* Six rows show at once; the rest scroll, with a scrollbar always shown so it is plain there are more. */
	/* The portal hides scrollbars everywhere (portal.css); this one is put back. Styling the bar itself makes Chrome
	   and Safari draw it even where scrollbars normally hide until scrolled. */
	.icons { max-height: 230px; overflow-y: scroll; padding: 6px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); align-self: flex-start; scrollbar-width: auto; }
	.icons::-webkit-scrollbar { display: block; width: 10px; }
	.icons::-webkit-scrollbar-track { background: var(--p-hover); border-radius: var(--p-radius); margin: 4px 0; }
	.icons::-webkit-scrollbar-thumb { background: var(--maia-muted); border-radius: var(--p-radius); border: 2px solid transparent; background-clip: padding-box; }
	@supports not selector(::-webkit-scrollbar) { .icons { scrollbar-width: thin; scrollbar-color: var(--maia-muted) var(--p-hover); } }
	.about .notes { min-height: 180px; line-height: 1.6; }
	.overview { margin-bottom: 20px; }
	/* A refusal sits between the title and the Overview with the same room above and below. */
	.problem { margin: -6px 0 16px; }
	.overview .facts { margin: 0; padding-top: 12px; }
	.overview header .edit { margin-left: auto; margin-right: 4px; }
	.overview header { display: flex; align-items: center; justify-content: space-between; }
	.found { margin: -6px 0 0; }
	.summary { margin: 0; font-size: 15px; white-space: pre-line; }
	.about .row { display: flex; gap: 8px; justify-content: flex-end; }
	/* The point of contact is set in heavy type. */
	.contact :global(.p-who) { font-weight: 800; }
	.pagerow { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
	/* People sit in a plain list, no rules between them. */
	ul.plain { padding: 6px 0; }
	ul.plain > li { border-bottom: 0; padding-top: 6px; padding-bottom: 6px; }
	/* Just an arrow: no box, no words. */
	.fold { width: 28px; height: 28px; display: inline-grid; place-items: center; border-radius: var(--p-radius); }
	.fold:hover { background: var(--p-hover); }
	.fold:hover .turn { color: var(--maia-ink); }
	.turn { font-size: 12px; color: var(--maia-muted); transition: transform 220ms ease, color 120ms ease; }
	.auto { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13px; color: var(--maia-muted); }
	.auto .on { color: var(--maia-accent); border-color: color-mix(in srgb, var(--maia-accent) 45%, transparent); }
	.turn.up { transform: rotate(180deg); }
</style>
