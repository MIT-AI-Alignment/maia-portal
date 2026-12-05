<script lang="ts">
	import Select from '$lib/portal/components/Select.svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { db, isMitEmail, me, signIn } from '$lib/portal/store';
	import { ROLES, type Role } from '$lib/portal/model';
	import { theme } from '$lib/stores/theme';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import CodeBoxes from '$lib/portal/components/CodeBoxes.svelte';
	import { googleInApp, inApp } from '$lib/portal/native';

	const PROBLEMS: Record<string, string> = {
		google: 'Google sign-in did not finish. Try again.',
		unverified: 'Google can only vouch for a school or work Google account, or a Gmail address. Use one of those, or ask for a code.',
		roster: 'That Google account is not the email MAIA has for you. Try another account, or ask for a code.',
		link: 'That sign-in link has expired. Ask for a new code.'
	};

	let email = '';
	let name = '';
	let role: Role = 'member';
	let error = '';
	let search = '';
	let sent = false;
	let code = '';
	let codeError = '';
	// How the code is sent, where both email and Slack are set up. The last choice is kept on this browser.
	const WAYS = [['slack', 'Slack'], ['email', 'Email']] as const;
	let by: 'slack' | 'email' = 'slack';
	onMount(() => {
		if (localStorage.getItem('maia-portal-code-by') === 'email') by = 'email';
	});
	function choose(way: 'slack' | 'email') {
		by = way;
		localStorage.setItem('maia-portal-code-by', way);
	}

	// Set when the site has a portal database; otherwise this page is the browser-only demo.
	$: server = $page.data.portal as import('../+layout.server').PortalServer | null;
	$: choice = !!server?.codeBy.includes(' and ');
	$: problem = PROBLEMS[$page.url.searchParams.get('problem') ?? ''] ?? '';
	// The page they were on their way to, when it is one of the portal's own; the dashboard otherwise.
	$: wanted = $page.url.searchParams.get('next') ?? '';
	$: next = /^\/portal\/[^\\]*$/.test(wanted) && !wanted.startsWith('/portal/login') ? wanted : '/portal/';
	$: if ($me) goto(next, { replaceState: true });
	$: address = email.trim().toLowerCase();
	$: known = $db.people.find(p => p.email === address);
	$: isNew = isMitEmail(address) && !known;
	// One example account per role, so each view can be previewed.
	$: examples = (Object.keys(ROLES) as Role[]).map(key => $db.people.find(p => p.role === key)!).filter(Boolean);
	const EXAMPLE_ACCOUNTS = [
		{ id: 'example-fellow', label: 'Example fellow', role: 'fellow' },
		{ id: 'example-member', label: 'Example member', role: 'member' },
		{ id: 'example-facilitator', label: 'Example facilitator', role: 'facilitator' },
		{ id: 'example-exec', label: 'Example exec', role: 'exec' }
	];
	let exampleId = EXAMPLE_ACCOUNTS[0].id;
	let password = '';
	let exampleError = '';
	// The roster to search: real people only (the server leaves the example accounts out), and nobody is listed
	// until something is typed. Names with a word starting with what was typed come first.
	$: query = search.trim().toLowerCase();
	$: starts = (name: string) => name.toLowerCase().split(/\s+/).some(word => word.startsWith(query));
	$: found = query
		? (server?.devPeople ?? [])
			.filter(p => p.name.toLowerCase().includes(query))
			.sort((a, b) => Number(starts(b.name)) - Number(starts(a.name)) || a.name.localeCompare(b.name))
			.slice(0, 8)
		: [];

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
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, ...(choice ? { by } : {}) })
		});
		sent = true;
		code = '';
		codeError = '';
	}

	let checking = false;
	async function useCode() {
		if (checking || code.length !== 6) return;
		checking = true;
		codeError = '';
		const response = await fetch('/portal/auth/code', {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, code })
		});
		if (response.ok) location.assign(next);
		else {
			codeError = 'That code is not right, or it has expired.';
			code = '';
			checking = false;
		}
	}

	async function exampleSignIn() {
		exampleError = '';
		const response = await fetch('/portal/auth/example', {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: exampleId, password })
		});
		if (response.ok) location.assign(next);
		else exampleError = response.status === 401 ? 'That password is not right.' : 'Could not sign in.';
	}

	async function devSignIn(id: string) {
		const response = await fetch('/portal/auth/dev', {
			method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id })
		});
		if (response.ok) location.assign(next);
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
				<h1>MAIA portal</h1>
				<p class="p-muted">We send you a 6-digit code{server.codeBy && !choice ? ` by ${server.codeBy}` : ''} once. After that you stay signed in on this browser.</p>
			</div>
			{#if problem}<p class="p-error" role="alert">{problem}</p>{/if}
			{#if sent}
				<p role="status">If {email.trim()} is on the MAIA roster, a code is on its way{choice ? ` by ${by === 'slack' ? 'Slack' : 'email'}` : ''}. It works for 15 minutes.</p>
				<form class="p-stack" on:submit|preventDefault={useCode}>
					<div class="p-field">
						<span>6-digit code</span>
						<CodeBoxes bind:value={code} on:complete={useCode} />
					</div>
					{#if codeError}<p class="p-error" role="alert">{codeError}</p>{/if}
					<button title="Sign in with the code we sent you" class="p-btn primary" type="submit" disabled={code.length !== 6 || checking}>Sign in</button>
				</form>
				<button title="Go back and type a different email address" type="button" class="p-btn" on:click={() => (sent = false)}>Use another address</button>
			{:else}
				<form class="p-stack" on:submit|preventDefault={sendLink}>
					<label class="p-field">
						<span>Email MAIA has for you</span>
						<input class="p-input" type="email" bind:value={email} autocomplete="email" required />
					</label>
					{#if choice}
						<div class="p-field">
							<span id="code-by">Send the code by</span>
							<div class="choice" role="radiogroup" aria-labelledby="code-by">
								{#each WAYS as [way, label]}
									<button type="button" role="radio" aria-checked={by === way} on:click={() => choose(way)}>{label}</button>
								{/each}
							</div>
						</div>
					{/if}
					<button title="We send a 6-digit code that signs you in. You do not need a password." class="p-btn primary" type="submit">Send sign-in code</button>
				</form>
				{#if server.google}
					<a title="Sign in with the Google account for the email MAIA has for you, such as your MIT account" class="p-btn" href="/portal/auth/google" data-sveltekit-reload on:click={event => { if (inApp()) { event.preventDefault(); googleInApp(); } }}>
						<i class="fa-brands fa-google" aria-hidden="true"></i>Sign in with Google
					</a>
				{/if}
			{/if}
		</div>

		{#if server.examples === 'open'}
			<div class="examples">
				<h2>Example accounts</h2>
				<p class="p-small p-muted">Accounts that belong to nobody and see only example records. On this computer they open without a password.</p>
				<div class="as">
					{#each EXAMPLE_ACCOUNTS as account (account.id)}
						<button title="Open the MAIA portal as an example {account.role}" type="button" class="p-btn small" on:click={() => { exampleId = account.id; exampleSignIn(); }}>{account.label}</button>
					{/each}
				</div>
				{#if exampleError}<p class="p-error" role="alert">{exampleError}</p>{/if}
			</div>
		{:else if server.examples === 'password'}
			<form class="examples" on:submit|preventDefault={exampleSignIn}>
				<h2>Example accounts</h2>
				<p class="p-small p-muted">Accounts that belong to nobody and see only example records. They open with the example password.</p>
				<div class="p-field">
					<span>Account</span>
					<Select bind:value={exampleId} label="Account" options={EXAMPLE_ACCOUNTS.map(account => ({ value: account.id, label: account.label }))} />
				</div>
				<label class="p-field">
					<span>Example password</span>
					<input class="p-input" type="password" bind:value={password} autocomplete="current-password" required />
				</label>
				{#if exampleError}<p class="p-error" role="alert">{exampleError}</p>{/if}
				<button title="Open the MAIA portal as this example account" class="p-btn" type="submit">Open example account</button>
			</form>
		{/if}

		{#if server.devPeople}
			<div class="examples">
				<h2>Local sign-in</h2>
				<p class="p-small p-muted">Only on this computer. Opens the MAIA portal as anyone on the roster without a sign-in code.</p>
				<input class="p-input" type="search" bind:value={search} aria-label="Search people by name" autocomplete="off" on:keydown={event => event.key === 'Enter' && found[0] && devSignIn(found[0].id)} />
				{#if error}<p class="p-error" role="alert">{error}</p>{/if}
				{#if query}
				<ul class="p-card p-list">
					{#each found as person (person.id)}
						<li class="p-row">
							<span class="who"><strong>{person.name}</strong><RoleTag role={person.role} /></span>
							<button title="Open the MAIA portal as this person. Only works on this computer." type="button" class="p-btn small" on:click={() => devSignIn(person.id)} aria-label="Sign in as {person.name}">Sign in</button>
						</li>
					{:else}
						<li class="p-muted">Nobody by that name.</li>
					{/each}
				</ul>
				{/if}
			</div>
		{/if}
	{:else}
		<form class="p-card p-pad p-stack" on:submit|preventDefault={submit}>
			<div>
				<h1>MAIA portal</h1>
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
	.as { display: flex; flex-wrap: wrap; gap: 6px; }
	.choice { display: flex; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; }
	.choice button { flex: 1; padding: 8px 12px; font: inherit; font-size: 14px; font-weight: 600; color: var(--maia-muted); background: none; border: 0; cursor: pointer; }
	.choice button + button { border-left: 1px solid var(--maia-border); }
	.choice button[aria-checked='true'] { color: var(--maia-ink); background: var(--p-mark); }
	.login { max-width: 400px; margin: 0 auto; padding: 56px 16px; display: flex; flex-direction: column; gap: 24px; }
	.logo img { height: 40px; width: auto; }
	.examples { display: flex; flex-direction: column; gap: 8px; }
	.examples p { margin: 0; }
	.who { display: flex; align-items: center; gap: 8px; min-width: 0; }
	strong { font-weight: 600; }
</style>
