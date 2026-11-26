<script lang="ts">
	import Select from '$lib/portal/components/Select.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, isMitEmail, me, signIn } from '$lib/portal/store';
	import { ROLES, type Role } from '$lib/portal/model';
	import { theme } from '$lib/stores/theme';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const PROBLEMS: Record<string, string> = {
		google: 'Google sign-in did not finish. Try again.',
		mit: 'Use your MIT Google account (kerberos@mit.edu).',
		roster: 'That MIT account is not on the MAIA roster yet. Ask an exec to add you.',
		link: 'That sign-in link has expired. Ask for a new one.'
	};

	let email = '';
	let name = '';
	let role: Role = 'member';
	let error = '';
	let search = '';
	let sent = false;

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

	async function sendLink() {
		await fetch('/portal/auth/link', {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email })
		});
		sent = true;
	}

	async function devSignIn(id: string) {
		const response = await fetch('/portal/auth/dev', {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id })
		});
		if (response.ok) location.assign('/portal/');
		else error = 'Could not sign in.';
	}
</script>

<svelte:head><title>Sign in | MAIA portal</title></svelte:head>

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
				<p class="p-muted">We email you a sign-in link once. After that you stay signed in on this browser.</p>
			</div>
			{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
			{#if sent}
				<p role="status">If {email.trim()} is on the MAIA roster, a link is on its way. It works for 15 minutes.</p>
				<button title="Go back and type a different email address" type="button" class="p-btn" on:click={() => (sent = false)}>Use another address</button>
			{:else}
				<form class="p-stack" on:submit|preventDefault={sendLink}>
					<label class="p-field">
						<span>Email MAIA has for you</span>
						<input class="p-input" type="email" bind:value={email} autocomplete="email" required />
					</label>
					<button title="We email a link that signs you in. No password." class="p-btn primary" type="submit">Send sign-in link</button>
				</form>
				{#if server.google}
					<a title="Sign in with your mit.edu Google account" class="p-btn" href="/portal/auth/google" data-sveltekit-reload>
						<i class="fa-brands fa-google" aria-hidden="true"></i>Sign in with MIT Google
					</a>
				{/if}
			{/if}
		</div>

		{#if server.devPeople}
			<div class="examples">
				<h2>Local sign-in</h2>
				<p class="p-small p-muted">Only on this computer: open the portal as anyone on the roster, without proof.</p>
				<!-- DEMO, to be removed: opens the portal as a stand-in exec that is nobody on the roster. -->
				<button title="Open the portal as a stand-in exec account that belongs to nobody. Only works on this computer." type="button" class="p-btn demo" on:click={() => devSignIn('demo-exec')}>Sign in as exec (demo)</button>
				<input class="p-input" type="search" bind:value={search} placeholder="Search {server.devPeople.length} people" aria-label="Search people" />
				{#if error}<p class="p-error" role="alert">{error}</p>{/if}
				<ul class="p-card p-list">
					{#each found as person (person.id)}
						<li class="p-row">
							<span class="who"><strong>{person.name}</strong><RoleTag role={person.role} /></span>
							<button title="Open the portal as this person. Only works on this computer." type="button" class="p-btn small" on:click={() => devSignIn(person.id)} aria-label="Sign in as {person.name}">Sign in</button>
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
				<input class="p-input" type="email" bind:value={email} autocomplete="email" required />
			</label>
			{#if isNew}
				<label class="p-field">
					<span>Name</span>
					<input class="p-input" bind:value={name} autocomplete="name" required />
				</label>
				<label class="p-field">
					<span>Preview as</span>
					<Select bind:value={role} label="Preview as" options={Object.entries(ROLES).map(([key, info]) => ({ value: key, label: info.label }))} />
				</label>
			{/if}
			{#if error}<p class="p-error" role="alert">{error}</p>{/if}
			<button title="Open the demo with this name and role" class="p-btn primary" type="submit">Sign in</button>
			<p class="p-small p-muted">
				Demo: no account is checked and the data is examples saved in this browser.
			</p>
		</form>

		<div class="examples">
			<h2>Example accounts</h2>
			<ul class="p-card p-list">
				{#each examples as person}
					<li class="p-row">
						<span class="who"><strong>{person.name}</strong><RoleTag role={person.role} /></span>
						<button title="Sign in as this example person" type="button" class="p-btn small" on:click={() => signIn(person.email)} aria-label="Sign in as {person.name}">Sign in</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.demo { width: 100%; justify-content: center; margin-bottom: 8px; }
	.login { max-width: 400px; margin: 0 auto; padding: 56px 16px; display: flex; flex-direction: column; gap: 24px; }
	.logo img { height: 40px; width: auto; }
	.examples { display: flex; flex-direction: column; gap: 8px; }
	.examples p { margin: 0; }
	.who { display: flex; align-items: center; gap: 8px; min-width: 0; }
	strong { font-weight: 600; }
</style>
