<script lang="ts">
	import { db, me, setRole } from '$lib/portal/store';
	import { ROLES, can, type Role } from '$lib/portal/model';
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

	function change(id: string, event: Event) {
		setRole(id, (event.currentTarget as HTMLSelectElement).value as Role);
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
					<thead><tr><th>Name</th><th>Year</th><th>Course</th><th>Cohort</th><th>Role</th></tr></thead>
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
	.role { min-height: 30px; padding: 2px 8px; font-size: 13px; width: auto; }
</style>
