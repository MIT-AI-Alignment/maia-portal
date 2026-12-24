<script lang="ts">
	// Where the links in the emails about a new sign-in email lead. Open without signing in.
	import { onMount } from 'svelte';
	import { SITE } from '$lib/portal/site';
	import { SUPPORT_FORM } from '$lib/portal/forms';
	import { theme } from '$lib/stores/theme';
	import type { Step } from '$lib/portal/emailChange';

	let found: { email: string; step: Step; done: boolean } | null = null;
	let state: 'reading' | 'ask' | 'expired' | 'failed' = 'reading';
	let sending = false;
	let token = '';
	async function call(yes: boolean) {
		const response = await fetch('/portal/auth/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, yes }) }).catch(() => null);
		if (response?.ok) { found = await response.json(); state = 'ask'; }
		else state = response?.status === 404 ? 'expired' : 'failed';
	}
	onMount(() => { token = location.hash.slice(1); call(false); });
	async function yes() {
		sending = true;
		await call(true);
		sending = false;
	}
</script>

<svelte:head><title>Sign-in email | MAIA portal</title></svelte:head>

<div class="confirm">
	<a href="{SITE}/" class="logo"><img src={$theme === 'dark' ? '/images/brand/maia-horizontal-size-5-dark-transparent.svg' : '/images/brand/maia-horizontal-size-5-light-transparent.svg'} alt="MAIA home" /></a>
	{#if state !== 'reading'}
		<div class="p-card p-pad p-stack" aria-live="polite">
			{#if state === 'expired'}
				<h1>This link has expired</h1>
				<p>Ask again on the support form and we'll send a new one.</p>
				<a class="p-btn primary" href={SUPPORT_FORM}>Portal support</a>
			{:else if state === 'failed' || !found}
				<h1>That didn't go through</h1>
				<p>Check your connection and try again.</p>
				<button type="button" class="p-btn primary" on:click={() => call(false)}>Try again</button>
			{:else if found.done && found.step === 'address'}
				<h1>Your new email works</h1>
				<p>Sign in to the portal with <strong>{found.email}</strong> from now on. Your old one still works too.</p>
				<a class="p-btn primary" href="/portal/">Open the portal</a>
			{:else if found.done}
				<h1>Now check your new inbox</h1>
				<p>We sent an email to <strong>{found.email}</strong>. Open it to finish.</p>
			{:else if found.step === 'address'}
				<h1>Confirm your new email</h1>
				<p>You'll be able to sign in to the portal with <strong>{found.email}</strong>.</p>
				<button type="button" class="p-btn primary" disabled={sending} on:click={yes}>Confirm this email</button>
			{:else}
				<h1>Is this you?</h1>
				<p>Someone asked to sign in to your account with <strong>{found.email}</strong>. If it wasn't you, close this page and nothing will change.</p>
				<button type="button" class="p-btn primary" disabled={sending} on:click={yes}>Yes, this is me</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.confirm { max-width: 400px; margin: 0 auto; padding: 56px 16px; display: flex; flex-direction: column; gap: 24px; }
	.logo img { height: 40px; width: auto; }
	p { margin: 0; line-height: 1.5; }
	strong { font-weight: 600; overflow-wrap: anywhere; }
</style>
