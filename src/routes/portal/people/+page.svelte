<script lang="ts">
	import { canMeet, db, me, setCard, setRole } from '$lib/portal/store';
	import { CARD, ROLES, can, type CardStatus, type Role } from '$lib/portal/model';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	let query = '';
	let filter: Role | 'all' = 'all';

	$: person = $me!;
	$: allowed = can(person.role, 'directory');
	$: canEdit = can(person.role, 'roles');
	$: rows = $db.people
		.filter(p => filter === 'all' || p.role === filter)
		.filter(p => !query.trim() || `${p.name} ${p.email} ${p.course}`.toLowerCase().includes(query.trim().toLowerCase()))
		.sort((a, b) => ROLES[b.role].rank - ROLES[a.role].rank || a.name.localeCompare(b.name));

	$: bookable = new Set(canMeet($db, person).map(p => p.id));
	const CARD_KEYS = Object.keys(CARD) as CardStatus[];
	const CARD_SHORT = { requested: 'Requested', approved: 'Approved', active: 'Active' } as const;

	const card = (id: string, event: Event) => setCard(id, (event.currentTarget as HTMLSelectElement).value as CardStatus);

	let problem = '';
	function change(id: string, event: Event) {
		const select = event.currentTarget as HTMLSelectElement;
		problem = setRole(id, select.value as Role) ?? '';
		// A refused change leaves the stored role as it was; put the control back.
		if (problem) select.value = $db.people.find(p => p.id === id)?.role ?? select.value;
	}
</script>

<svelte:head><title>People · MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>People</h1>
			<p class="p-muted">{ROLE_KEYS.map(key => `${$db.people.filter(p => p.role === key).length} ${ROLES[key].label.toLowerCase()}s`).join(' · ')}</p>
		</div>
	</div>

	{#if !allowed}
		<p class="p-card p-empty">The directory is open to members.</p>
	{:else}
		{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
		<section class="p-card">
			<header>
				<div class="tools">
					<input class="p-input" type="search" bind:value={query} placeholder="Search people" aria-label="Search people" />
					<select class="p-input" bind:value={filter} aria-label="Filter by role">
						<option value="all">All roles</option>
						{#each ROLE_KEYS as key}<option value={key}>{ROLES[key].label}</option>{/each}
					</select>
				</div>
			</header>
			<div class="p-table-wrap">
				<table class="p-table">
					<thead><tr><th>Name</th><th>Year</th><th>Course</th><th>Cohort</th><th>Role</th>{#if canEdit}<th>Card access</th>{/if}<th></th></tr></thead>
					<tbody>
						{#each rows as p (p.id)}
							<tr>
								<td>
									<span class="who"><Avatar name={p.name} small /> <span>{p.name}{p.id === person.id ? ' (you)' : ''}<span class="p-small p-muted email">{p.email}</span></span></span>
								</td>
								<td>{p.year}</td>
								<td>{p.course}</td>
								<td>{p.cohortId ?? ''}</td>
								<td>
									{#if canEdit && p.id !== person.id}
										<select class="p-input role" value={p.role} on:change={event => change(p.id, event)} aria-label="Role for {p.name}">
											{#each ROLE_KEYS as key}<option value={key}>{ROLES[key].label}</option>{/each}
										</select>
									{:else}
										<RoleTag role={p.role} />
									{/if}
								</td>
								{#if canEdit}
									<td>
										{#if can(p.role, 'card')}
											<select class="p-input role" value={p.card ?? ''} on:change={event => card(p.id, event)} aria-label="Card access for {p.name}">
												{#if !p.card}<option value="" disabled>Not requested</option>{/if}
												{#each CARD_KEYS as key}<option value={key}>{CARD_SHORT[key]}</option>{/each}
											</select>
										{/if}
									</td>
								{/if}
								<td>{#if bookable.has(p.id)}<a class="p-link p-small book" href="/portal/meet/?with={p.id}">Book 1:1</a>{/if}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}
</div>

<style>
	.tools { display: flex; gap: 8px; flex-wrap: wrap; }
	.tools input { width: 240px; }
	.tools select { width: auto; }
	.who { display: flex; align-items: center; gap: 8px; }
	.email { display: block; }
	.book { white-space: nowrap; }
	.p-error { margin: 0 0 12px; }
	.role { min-height: 30px; padding: 2px 8px; font-size: 13px; width: auto; }
</style>
