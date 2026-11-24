<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, isMitEmail, me, signIn } from '$lib/portal/store';
	import { ROLES, type Role } from '$lib/portal/model';
	import { theme } from '$lib/stores/theme';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const PROBLEMS: Record<string, string> = {
		google: 'Google sign-in did not finish. Try again.',
		mit: 'Use your MIT Google account (kerberos@mit.edu).',
		roster: 'That MIT account is not on the MAIA roster yet. Ask an exec to add you.'
	};

	let email = '';
	let name = '';
	let role: Role = 'member';
	let error = '';
	let search = '';

	// Set when the site has a portal database; otherwise this page is the browser-only demo.
	$: server = $page.data.portal as import('../+layout.server').PortalServer | null;
	$: problem = PROBLEMS[$page.url.searchParams.get('problem') ?? ''] ?? '';
	$: if ($me) goto('/portal/', { replaceState: true });
	$: address = email.trim().toLowerCase();
	$: known = $db.people.find(p => p.email === address);
	$: isNew = isMitEmail(address) && !known;
	// One example account per role, so each view can be previewed.
	$: examples = (Object.keys(ROLES) as Role[]).map(key => $db.people.find(p => p.role === key)!).filter(Boolean);
	$: found = (server?.devPeople ?? [])
		.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase()))
		.sort((a, b) => ROLES[b.role].rank - ROLES[a.role].rank || a.name.localeCompare(b.name))
		.slice(0, search.trim() ? 12 : 6);

	function submit() {
		error = '';
		try {
			signIn(address, name, role);
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Could not sign in.';
		}
	}

	async function devSignIn(id: string) {
		const response = await fetch('/portal/auth/dev', {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id })
		});
		if (response.ok) location.assign('/portal/');
		else error = 'Could not sign in.';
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

	{#if server}
		<div class="p-card p-pad p-stack">
			<div>
				<h1>Member portal</h1>
				<p class="p-muted">Sign in with your MIT account. You stay signed in on this browser.</p>
			</div>
			{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
			{#if server.google}
				<a class="p-btn primary" href="/portal/auth/google" data-sveltekit-reload>
					<i class="fa-brands fa-google" aria-hidden="true"></i>Continue with MIT Google
				</a>
			{:else}
				<p class="p-small p-muted">MIT sign-in is not set up on this copy of the site yet.</p>
			{/if}
		</div>

		{#if server.devPeople}
			<div class="examples">
				<h2>Local sign-in</h2>
				<p class="p-small p-muted">Only on this computer: open the portal as anyone on the roster, without proof.</p>
				<input class="p-input" type="search" bind:value={search} placeholder="Search {server.devPeople.length} people" aria-label="Search people" />
				{#if error}<p class="p-error" role="alert">{error}</p>{/if}
				<ul class="p-card p-list">
					{#each found as person (person.id)}
						<li class="p-row">
							<span><strong>{person.name}</strong></span>
							<button type="button" class="p-btn small" on:click={() => devSignIn(person.id)} aria-label="Sign in as {person.name}">
								<RoleTag role={person.role} />
							</button>
						</li>
					{:else}
						<li class="p-muted">Nobody by that name.</li>
					{/each}
				</ul>
			</div>
		{/if}
	{:else}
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
				Demo: no account is checked and the data is examples saved in this browser.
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
	{/if}
</div>

<style>
	.login { max-width: 400px; margin: 0 auto; padding: 56px 16px; display: flex; flex-direction: column; gap: 24px; }
	.logo img { height: 40px; width: auto; }
	.examples { display: flex; flex-direction: column; gap: 8px; }
	.examples p { margin: 0; }
	.examples :global(.p-btn .p-tag) { border: 0; padding: 0; color: inherit; }
	strong { font-weight: 600; }
</style>
