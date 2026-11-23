<script lang="ts">
	import { goto } from '$app/navigation';
	import { db, isMitEmail, me, signIn } from '$lib/portal/store';
	import { ROLES, type Role } from '$lib/portal/model';
	import { theme } from '$lib/stores/theme';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	let email = '';
	let name = '';
	let role: Role = 'member';
	let error = '';

	$: if ($me) goto('/portal/', { replaceState: true });
	$: address = email.trim().toLowerCase();
	$: known = $db.people.find(p => p.email === address);
	$: isNew = isMitEmail(address) && !known;
	// One example account per role, so each view can be previewed.
	$: examples = (Object.keys(ROLES) as Role[]).map(key => $db.people.find(p => p.role === key)!).filter(Boolean);

	function submit() {
		error = '';
		try {
			signIn(address, name, role);
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Could not sign in.';
		}
	}
</script>

<svelte:head><title>Member sign-in · MAIA</title></svelte:head>

<div class="login">
	<a href="/" class="logo">
		<img
			src={$theme === 'dark' ? '/images/brand/maia-horizontal-size-5-dark-transparent.svg' : '/images/brand/maia-horizontal-size-5-light-transparent.svg'}
			alt="MAIA home"
		/>
	</a>
	<form class="p-card p-pad p-stack" on:submit|preventDefault={submit}>
		<div>
			<h1>Member portal</h1>
			<p class="p-muted">Sign in with your MIT email.</p>
		</div>
		<label class="p-field">
			<span>MIT email</span>
			<input class="p-input" type="email" bind:value={email} placeholder="kerberos@mit.edu" autocomplete="email" required />
		</label>
		{#if isNew}
			<label class="p-field">
				<span>Name</span>
				<input class="p-input" bind:value={name} placeholder="First and last name" autocomplete="name" required />
			</label>
			<label class="p-field">
				<span>Preview as</span>
				<select class="p-input" bind:value={role}>
					{#each Object.entries(ROLES) as [key, info]}<option value={key}>{info.label}</option>{/each}
				</select>
			</label>
		{/if}
		{#if error}<p class="p-error" role="alert">{error}</p>{/if}
		<button class="p-btn primary" type="submit">Continue</button>
		<p class="p-small p-muted">
			Prototype: no email is sent and the address is not verified yet. In the real version you get a
			sign-in link at your @mit.edu inbox and your role comes from the MAIA roster.
		</p>
	</form>

	<div class="examples">
		<h2>Example accounts</h2>
		<ul class="p-card p-list">
			{#each examples as person}
				<li class="p-row">
					<span><strong>{person.name}</strong> <span class="p-muted p-small">{person.email}</span></span>
					<button type="button" class="p-btn small" on:click={() => signIn(person.email)} aria-label="Sign in as {person.name}">
						<RoleTag role={person.role} />
					</button>
				</li>
			{/each}
		</ul>
	</div>
</div>

<style>
	.login { max-width: 400px; margin: 0 auto; padding: 56px 16px; display: flex; flex-direction: column; gap: 24px; }
	.logo img { height: 40px; width: auto; }
	.examples h2 { margin-bottom: 8px; }
	.examples :global(.p-btn .p-tag) { border: 0; padding: 0; color: inherit; }
	strong { font-weight: 600; }
</style>
