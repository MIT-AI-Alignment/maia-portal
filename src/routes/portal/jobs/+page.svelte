<script lang="ts">
	import { addJob, addJobUpdate, db, me, peopleById, setJobStatus, toggleHelp } from '$lib/portal/store';
	import { can, type Job } from '$lib/portal/model';
	import { ago, shortDay } from '$lib/portal/format';
	import Avatar from '$lib/portal/components/Avatar.svelte';

	const AREAS = ['Events', 'AISF', 'Programs', 'Operations', 'Outreach', 'Research'];

	let tab: Job['status'] = 'open';
	let expanded: Record<string, boolean> = {};
	let drafts: Record<string, string> = {};
	let creating = false;
	let form = blank();

	function blank() {
		return { title: '', description: '', area: AREAS[0], leadIds: [] as string[], contactId: '', wanted: '', due: '' };
	}

	$: person = $me!;
	$: allowed = can(person.role, 'jobs');
	$: canPost = can(person.role, 'postJob');
	$: organizers = $db.people.filter(p => can(p.role, 'postJob')).sort((a, b) => a.name.localeCompare(b.name));
	$: jobs = $db.jobs.filter(job => job.status === tab).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || b.createdAt.localeCompare(a.createdAt));
	$: counts = { open: $db.jobs.filter(job => job.status === 'open').length, closed: $db.jobs.filter(job => job.status === 'closed').length };
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';
	// The point of contact must be one of the leads.
	$: if (!form.leadIds.includes(form.contactId)) form.contactId = form.leadIds[0] ?? '';

	function start() {
		form = { ...blank(), leadIds: [person.id], contactId: person.id };
		creating = true;
	}
	function create() {
		addJob({
			title: form.title.trim(), description: form.description.trim(), area: form.area,
			leadIds: form.leadIds, contactId: form.contactId,
			wanted: Number(form.wanted) || undefined, due: form.due || undefined
		});
		creating = false;
		tab = 'open';
	}
	function post(id: string) {
		addJobUpdate(id, drafts[id] ?? '');
		drafts = { ...drafts, [id]: '' };
	}
</script>

<svelte:head><title>Jobs · MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Job board</h1>
			<p class="p-muted">Work organizers need hands for. Sign up to help, or ask the point of contact first.</p>
		</div>
		{#if canPost && !creating}<button type="button" class="p-btn primary" on:click={start}>New listing</button>{/if}
	</div>

	{#if !allowed}
		<p class="p-card p-empty">The job board is open to members and organizers.</p>
	{:else}
		{#if creating}
			<form class="p-card new" on:submit|preventDefault={create}>
				<header><h2>New listing</h2></header>
				<div class="p-pad p-stack">
					<label class="p-field"><span>Title</span><input class="p-input" bind:value={form.title} required placeholder="What needs doing" /></label>
					<label class="p-field"><span>Details</span><textarea class="p-input" bind:value={form.description} required placeholder="What, when, how much time, and what helpers would do"></textarea></label>
					<div class="cols">
						<label class="p-field"><span>Area</span>
							<select class="p-input" bind:value={form.area}>{#each AREAS as area}<option>{area}</option>{/each}</select>
						</label>
						<label class="p-field"><span>Helpers wanted</span><input class="p-input" type="number" min="1" max="50" bind:value={form.wanted} placeholder="Any" /></label>
						<label class="p-field"><span>Needed by</span><input class="p-input" type="date" bind:value={form.due} /></label>
					</div>
					<fieldset class="p-field">
						<legend>Leads</legend>
						<div class="leads">
							{#each organizers as organizer (organizer.id)}
								<label><input type="checkbox" bind:group={form.leadIds} value={organizer.id} /> {organizer.name}</label>
							{/each}
						</div>
					</fieldset>
					<label class="p-field contact"><span>Point of contact</span>
						<select class="p-input" bind:value={form.contactId} required>
							{#each form.leadIds as id}<option value={id}>{name(id)}</option>{/each}
						</select>
					</label>
					<div class="actions">
						<button type="button" class="p-btn" on:click={() => (creating = false)}>Cancel</button>
						<button type="submit" class="p-btn primary" disabled={!form.leadIds.length}>Post listing</button>
					</div>
				</div>
			</form>
		{/if}

		<div class="p-tabs" role="tablist">
			<button role="tab" aria-selected={tab === 'open'} on:click={() => (tab = 'open')}>Open ({counts.open})</button>
			<button role="tab" aria-selected={tab === 'closed'} on:click={() => (tab = 'closed')}>Closed ({counts.closed})</button>
		</div>

		<div class="p-stack">
			{#each jobs as job (job.id)}
				{@const leads = job.leadIds.includes(person.id) || can(person.role, 'roles')}
				{@const helping = job.helperIds.includes(person.id)}
				{@const contact = $peopleById.get(job.contactId)}
				{@const updates = expanded[job.id] ? [...job.updates].reverse() : job.updates.slice(-1)}
				<article class="p-card" id={job.id}>
					<div class="p-pad">
						<div class="p-row top">
							<h2>{job.title}</h2>
							<span class="p-small p-muted side">{job.area}{#if job.due} · by {shortDay(job.due)}{/if}</span>
						</div>
						<p class="description">{job.description}</p>

						<dl>
							<dt>{job.leadIds.length > 1 ? 'Leads' : 'Lead'}</dt>
							<dd>
								{#each job.leadIds as id (id)}
									<span class="who"><Avatar name={name(id)} small />{name(id)}</span>
								{/each}
							</dd>
							<dt>Contact</dt>
							<dd>{contact?.name} · <a class="p-link" href="mailto:{contact?.email}">{contact?.email}</a></dd>
							<dt>Helping</dt>
							<dd>
								{#if job.helperIds.length}{job.helperIds.map(name).join(', ')}{:else}<span class="p-muted">Nobody yet</span>{/if}
								{#if job.wanted}<span class="p-muted"> · {job.helperIds.length} of {job.wanted} wanted</span>{/if}
							</dd>
						</dl>
					</div>

					{#if job.updates.length}
						<ul class="p-list updates">
							{#each updates as update (update.id)}
								<li>
									<div class="p-small p-muted"><strong>{name(update.authorId)}</strong> · {ago(update.at)}</div>
									<div>{update.body}</div>
								</li>
							{/each}
						</ul>
					{/if}

					{#if leads && job.status === 'open'}
						<form class="post" on:submit|preventDefault={() => post(job.id)}>
							<input class="p-input" bind:value={drafts[job.id]} placeholder="Post an update for helpers" aria-label="Update for {job.title}" />
							<button type="submit" class="p-btn" disabled={!drafts[job.id]?.trim()}>Post</button>
						</form>
					{/if}

					<footer>
						<span>
							{#if job.updates.length > 1}
								<button type="button" class="p-link p-small" on:click={() => (expanded = { ...expanded, [job.id]: !expanded[job.id] })}>
									{expanded[job.id] ? 'Latest update only' : `All ${job.updates.length} updates`}
								</button>
							{:else if !job.updates.length}
								<span class="p-small p-muted">No updates yet</span>
							{/if}
						</span>
						<span class="buttons">
							{#if leads}
								<button type="button" class="p-btn small quiet" on:click={() => setJobStatus(job.id, job.status === 'open' ? 'closed' : 'open')}>
									{job.status === 'open' ? 'Close listing' : 'Reopen'}
								</button>
							{/if}
							{#if job.status === 'open'}
								{#if job.leadIds.includes(person.id)}
									<span class="p-small p-muted">You lead this</span>
								{:else}
									<button type="button" class="p-btn small" class:on={helping} class:primary={!helping} aria-pressed={helping} on:click={() => toggleHelp(job.id)}>
										{#if helping}<i class="fa-solid fa-check" aria-hidden="true"></i>Helping{:else}I can help{/if}
									</button>
								{/if}
							{/if}
						</span>
					</footer>
				</article>
			{:else}
				<p class="p-card p-empty">{tab === 'open' ? 'No open listings.' : 'No closed listings.'}</p>
			{/each}
		</div>
	{/if}
</div>

<style>
	.new { margin-bottom: 24px; }
	.cols { display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 12px; }
	fieldset { border: 0; padding: 0; margin: 0; }
	legend { font-size: 13px; font-weight: 600; margin-bottom: 6px; padding: 0; }
	.leads { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 14px; }
	.leads label { display: inline-flex; align-items: center; gap: 6px; }
	.contact { max-width: 280px; }
	.actions { display: flex; justify-content: flex-end; gap: 8px; }
	article { scroll-margin-top: 72px; }
	.top { align-items: flex-start; }
	.top h2 { font-size: 16px; line-height: 1.35; }
	.side { white-space: nowrap; padding-top: 2px; }
	.description { margin: 6px 0 14px; }
	dl { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 6px 12px; margin: 0; font-size: 14px; }
	dt { color: var(--maia-muted); font-size: 13px; padding-top: 1px; }
	dd { margin: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: center; }
	dd:not(:first-of-type) { display: block; }
	.who { display: inline-flex; align-items: center; gap: 6px; }
	.updates { border-top: 1px solid var(--maia-border); font-size: 14px; }
	.updates strong { color: var(--maia-ink); font-weight: 600; }
	.post { display: flex; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--maia-border); }
	footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 16px; border-top: 1px solid var(--maia-border); }
	.buttons { display: inline-flex; align-items: center; gap: 8px; }
	@media (max-width: 520px) { .cols { grid-template-columns: 1fr 1fr; } .cols > :first-child { grid-column: 1 / -1; } }
</style>
