<script lang="ts">
	// Admin > Organizers, exec only: make someone an organizer or exec the official way. Each one is a new row in
	// MAIA People's Involvement table with its start date and the exec who added it (api/organizers); the
	// person's portal role follows once the row is saved. Community's Edit roles is separate and records nothing.
	import { onMount } from 'svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import DateField from '$lib/portal/components/DateField.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import { db, me, refresh } from '$lib/portal/store';
	import { confirm } from '$lib/portal/confirm';
	import { ROLES, isExample, standing, roleLabel, type Role } from '$lib/portal/model';
	import { dayKey } from '$lib/portal/format';
	import { involvementTerm, termLabel, type AddedRow } from '$lib/portal/involvement';

	const GIVES: Role[] = ['organizer', 'exec'];
	const today = dayKey(new Date());
	let personId = '';
	let role: Role = 'organizer';
	let started = today;
	let saving = false;
	let problem = '';
	let done = '';

	$: examples = isExample($me?.id ?? '');
	$: options = $db.people
		.filter(p => isExample(p.id) === examples && !p.name.includes('@'))
		.sort((a, b) => a.name.localeCompare(b.name))
		.map(p => ({ value: p.id, label: p.name, personId: p.id, detail: standing(p) === 'active' ? ROLES[p.role].label : roleLabel(p.role, standing(p)) }));
	$: person = $db.people.find(p => p.id === personId);
	$: term = termLabel(involvementTerm(started).term);
	$: verb = `Make ${ROLES[role].label.toLowerCase()}`;

	let rows: AddedRow[] | null = null;
	let readProblem = '';
	async function load() {
		const response = await fetch('/portal/api/organizers/').catch(() => null);
		if (response?.ok) ({ rows } = (await response.json()) as { rows: AddedRow[] });
		else readProblem = 'MAIA People could not be read just now. Reload the page to try again.';
	}
	onMount(load);

	const long = (key: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(key + 'T00:00:00Z'));

	async function add() {
		if (!person || saving) return;
		problem = done = '';
		const ok = await confirm({
			title: `Make ${person.name} ${role === 'exec' ? 'exec' : 'an organizer'}?`,
			text: `This adds an ${ROLES[role].label} row for ${term} to MAIA People, starting ${long(started)}, with your name on it. Old rows stay as they are. To undo it, delete the row in Airtable and change their role back in Community.`,
			yes: verb
		});
		if (!ok) return;
		saving = true;
		const response = await fetch('/portal/api/organizers/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personId, role, started }) }).catch(() => null);
		saving = false;
		if (!response?.ok) {
			problem = (await response?.json().catch(() => null))?.message ?? 'The portal could not be reached, so nothing changed.';
			return;
		}
		done = `${person.name} is ${role === 'exec' ? 'exec' : 'an organizer'} from ${long(started)}.`;
		personId = '';
		await Promise.all([refresh(), load()]);
	}
</script>

<section class="p-card">
	<header><h2>Make someone an organizer</h2></header>
	<div class="form">
		<label class="p-field who">
			<span>Person</span>
			<Select {options} bind:value={personId} label="Person" placeholder="Choose a person" searchable on:change={() => (problem = done = '')} />
		</label>
		<label class="p-field">
			<span>Role</span>
			<Select options={GIVES.map(key => ({ value: key, label: ROLES[key].label }))} bind:value={role} label="Role" on:change={() => (problem = done = '')} />
		</label>
		<label class="p-field">
			<span>Starts</span>
			<DateField bind:value={started} label="Starts" on:change={() => (problem = done = '')} />
		</label>
		<button type="button" class="p-btn primary go" disabled={!person || saving} title={person ? `Add an ${ROLES[role].label} row for ${person.name} to MAIA People for ${term}` : 'Choose a person first'} on:click={add}>{saving ? 'Saving…' : verb}</button>
	</div>
	{#if problem}<p class="p-pad p-error" role="alert">{problem}</p>{/if}
	{#if done}<p class="p-pad ok" role="status">{done}</p>{/if}
</section>

<section class="p-card added">
	<header><h2>Added here</h2>{#if rows}<span class="p-muted">{rows.length}</span>{/if}</header>
	<div class="p-table-wrap">
		<table class="p-table">
			<thead><tr><th>Person</th><th>Role</th><th>Term</th><th>Starts</th><th>Added by</th></tr></thead>
			<tbody>
				{#if readProblem}
					<tr><td colspan="5" class="p-error">{readProblem}</td></tr>
				{:else if !rows}
					<tr><td colspan="5" class="p-muted">Loading</td></tr>
				{:else}
					{#each rows as row (row.id)}
						<tr>
							<td>{#if row.personId}<Who id={row.personId} />{:else}{row.name}{/if}</td>
							<td>{row.role}</td>
							<td>{termLabel(row.term)}</td>
							<td>{row.started ? long(row.started) : ''}</td>
							<td>{#if row.byId}<Who id={row.byId} />{:else}{row.by}{/if}</td>
						</tr>
					{:else}
						<tr><td colspan="5" class="p-muted">Nobody has been added here yet.</td></tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>
</section>

<style>
	.form { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 12px; align-items: end; padding: 16px; }
	.form .p-field { display: flex; flex-direction: column; gap: 6px; margin: 0; min-width: 0; }
	.form :global(.p-select) { width: 100%; }
	.go { white-space: nowrap; }
	.ok { margin: 0; color: var(--maia-accent, inherit); }
	.p-error { margin: 0; }
	.added { margin-top: 20px; }
	.added :is(th, td) { text-align: left; }
	@media (max-width: 720px) {
		.form { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
		.form .who, .go { grid-column: 1 / -1; }
	}
</style>
