<script lang="ts">
	import { goto } from '$app/navigation';
	import { applyForMembership, db, me, signOut, updateProfile } from '$lib/portal/store';
	import { ROLES, type Role } from '$lib/portal/model';
	import { shortDay } from '$lib/portal/format';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	$: person = $me!;
	let profile = { name: '', year: '', course: '' };
	let loaded = '';
	$: if (loaded !== person.id) {
		loaded = person.id;
		profile = { name: person.name, year: person.year, course: person.course };
	}
	let saved = false;
	function save() {
		updateProfile({ name: profile.name.trim() || person.name, year: profile.year.trim(), course: profile.course.trim() });
		saved = true;
	}

	let why = '';
	$: application = $db.membership.find(m => m.personId === person.id);
	$: facilitates = $db.cohorts.filter(c => c.facilitatorIds.includes(person.id)).map(c => c.id);
</script>

<svelte:head><title>Account · MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Your account</h1>
			<p class="p-muted">{person.email} · joined {shortDay(person.joined)}</p>
		</div>
		<button type="button" class="p-btn" on:click={() => { signOut(); goto('/portal/login/'); }}>Sign out</button>
	</div>

	<div class="p-stack">
		<section class="p-card">
			<header><h2>Your role</h2><RoleTag role={person.role} /></header>
			<div class="p-pad">
				<p>{ROLES[person.role].summary}
					{#if person.cohortId} You are in AISF cohort {person.cohortId}.{/if}
					{#if facilitates.length} You facilitate {facilitates.join(' and ')}.{/if}
				</p>
			</div>
			<div class="p-table-wrap">
				<table class="p-table">
					<thead><tr><th>Role</th><th>What it adds</th><th></th></tr></thead>
					<tbody>
						{#each ROLE_KEYS as key}
							{@const has = ROLES[key].rank <= ROLES[person.role].rank}
							<tr class:locked={!has}>
								<td><RoleTag role={key} /></td>
								<td><ul>{#each ROLES[key].grants as grant}<li>{grant}</li>{/each}</ul></td>
								<td class="p-small" class:p-ok={has} class:p-muted={!has}>{has ? 'You have this' : 'Not yet'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>

		{#if person.role === 'fellow'}
			<section class="p-card">
				<header><h2>Apply for MAIA membership</h2></header>
				{#if application}
					<p class="p-pad">
						Submitted {shortDay(application.at)}.
						<span class:p-ok={application.status === 'approved'} class:p-bad={application.status === 'declined'}>
							{application.status === 'pending' ? 'The exec board reviews applications at its weekly meeting.' : application.status === 'approved' ? 'Approved.' : 'Not approved this round.'}
						</span>
					</p>
				{:else}
					<form class="p-pad p-stack" on:submit|preventDefault={() => applyForMembership(why)}>
						<p class="p-muted p-small">Members get office access, member dinners and reading groups, and can start forum posts.</p>
						<label class="p-field">
							<span>What do you want to work on or learn as a member?</span>
							<textarea class="p-input" bind:value={why} required></textarea>
						</label>
						<div><button class="p-btn primary" type="submit" disabled={!why.trim()}>Submit application</button></div>
					</form>
				{/if}
			</section>
		{/if}

		<section class="p-card">
			<header><h2>Profile</h2></header>
			<form class="p-pad p-stack" on:submit|preventDefault={save}>
				<label class="p-field"><span>Name</span><input class="p-input" bind:value={profile.name} on:input={() => (saved = false)} required /></label>
				<div class="pair">
					<label class="p-field"><span>Year</span><input class="p-input" bind:value={profile.year} on:input={() => (saved = false)} placeholder="Sophomore" /></label>
					<label class="p-field"><span>Course</span><input class="p-input" bind:value={profile.course} on:input={() => (saved = false)} placeholder="6-4" /></label>
				</div>
				<div class="p-row">
					<span class="p-small p-ok">{saved ? 'Saved.' : ''}</span>
					<button class="p-btn primary" type="submit">Save</button>
				</div>
			</form>
		</section>
	</div>
</div>

<style>
	ul { margin: 0; padding: 0; list-style: none; font-size: 14px; }
	tr.locked td:nth-child(2) { color: var(--maia-muted); }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
</style>
