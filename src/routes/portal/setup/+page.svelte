<script lang="ts">
	// Setting up an account, on a page of its own after sign-in (setup.ts). Later puts it off for a week.
	import { goto } from '$app/navigation';
	import { db, dismissNotice, me, updateProfile } from '$lib/portal/store';
	import { laterKey, setupSteps } from '$lib/portal/setup';
	import { theme } from '$lib/stores/theme';
	import CalendarId from '$lib/portal/components/CalendarId.svelte';

	export let data;

	$: person = $me!;
	$: steps = setupSteps($db, person, data.calendars);
	$: done = steps.filter(step => step.done).length;
	$: first = person.name.split(/\s+/)[0];
	// A calendar link opened here: its row then asks whether it worked.
	let opened = new Set<string>();

	// The invite address as typed; starts from the saved one.
	let invite = '';
	$: if (!invite && steps) invite = steps.find(step => step.email)?.email ?? '';
	$: inviteOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite.trim());

	function confirmInvite(step: { confirm?: string }) {
		if (!inviteOk) return;
		updateProfile({ name: person.name, year: person.year, course: person.course, inviteEmail: invite.trim() });
		dismissNotice(step.confirm ?? '');
	}

	function later() {
		if (done < steps.length) dismissNotice(laterKey());
		goto('/portal/');
	}
</script>

<svelte:head><title>Set up | MAIA portal</title></svelte:head>

<main class="setup">
	<div class="box">
		<img class="brand" src={$theme === 'dark' ? '/images/brand/maia-horizontal-size-5-dark-transparent.svg' : '/images/brand/maia-horizontal-size-5-light-transparent.svg'} alt="MAIA" />
		<h1>Welcome, {first}</h1>
		<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax={steps.length} aria-valuenow={done} aria-label="Steps done">
			<span class="bar"><i style:width="{(done / steps.length) * 100}%"></i></span>
			<span class="p-small p-muted">{done} of {steps.length} done</span>
		</div>
		<ul class="steps">
			{#each steps as step (step.key)}
				<li class:done={step.done}>
					<span class="tick" aria-hidden="true">{#if step.done}<i class="fa-solid fa-check"></i>{/if}</span>
					<span class="title">{step.title}{#if step.email && step.done} <span class="p-muted">{person.inviteEmail || person.email}</span>{/if}<span class="sr-only">{step.done ? ', done' : ''}</span></span>
					{#if step.email && !step.done}
						<form class="acts invite" on:submit|preventDefault={() => confirmInvite(step)}>
							<input class="p-input" type="email" aria-label="Email for calendar invites" bind:value={invite} />
							<button type="submit" class="p-btn small primary" disabled={!inviteOk}>{step.action}</button>
						</form>
					{:else if !step.done}
						<span class="acts">
							{#if step.external && !step.confirm}
								<a class="p-btn small primary" href={step.href} target="_blank" rel="noreferrer" title="Opens Slack. Set your photo in your Slack profile and the portal picks it up.">{step.action}</a>
							{:else if step.external}
								<a class="p-btn small" class:primary={!opened.has(step.key)} href={step.href} target="_blank" rel="noreferrer" title={step.subscribeId ? 'Opens Subscribe to calendar in Google Calendar' : 'Opens Google Calendar and asks to add this calendar to your own'} on:click={() => (opened = new Set([...opened, step.key]))}>{step.action}</a>
								<button type="button" class="p-btn small" class:primary={opened.has(step.key)} title="Google doesn’t tell the portal, so this step stays open until you say so" on:click={() => dismissNotice(step.confirm ?? '')}>I’ve added it</button>
							{:else}
								<a class="p-btn small primary" href={step.href}>{step.action}</a>
							{/if}
						</span>
					{/if}
					{#if step.subscribeId && !step.done}<div class="sub"><CalendarId id={step.subscribeId} /></div>{/if}
				</li>
			{/each}
		</ul>
		<div class="go">
			{#if done < steps.length}
				<button type="button" class="p-btn quiet" title="Go to the portal now. This page comes back in a week while anything is left." on:click={later}>Later</button>
			{:else}
				<button type="button" class="p-btn primary" on:click={later}>Go to the portal</button>
			{/if}
		</div>
	</div>
</main>

<style>
	.setup { min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: max(32px, env(safe-area-inset-top)) 20px max(32px, env(safe-area-inset-bottom));
		background: radial-gradient(ellipse 90% 60% at 50% -10%, color-mix(in srgb, var(--maia-accent) 22%, var(--maia-canvas)), var(--maia-canvas) 70%); color: var(--maia-ink); }
	.box { width: min(560px, 100%); }
	.brand { display: block; height: 30px; width: auto; margin-bottom: 28px; }
	h1 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-weight: 600; font-size: clamp(30px, 6vw, 40px); line-height: 1.05; }
	.progress { display: flex; align-items: center; gap: 12px; margin: 16px 0 20px; }
	.bar { flex: 1; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--maia-ink) 10%, transparent); overflow: hidden; }
	.bar i { display: block; height: 100%; background: var(--maia-accent); border-radius: 3px; transition: width 300ms ease; }
	.steps { list-style: none; margin: 0; padding: 0; border: 1px solid var(--maia-border); border-radius: 10px; background: var(--maia-card); overflow: hidden; }
	.steps li { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 13px 16px; min-height: 58px; }
	.sub { flex-basis: 100%; min-width: 0; padding-left: 34px; margin-top: -4px; }
	.steps li + li { border-top: 1px solid var(--maia-border); }
	.tick { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--maia-border); display: grid; place-items: center; font-size: 11px; }
	.done .tick { border-color: var(--maia-accent); background: var(--maia-accent); color: #fff; }
	.title { flex: 1; min-width: 0; font-size: 15px; }
	.done .title { color: var(--maia-muted); }
	.acts { display: inline-flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
	.invite { align-items: center; flex-wrap: nowrap; }
	.invite .p-input { width: 220px; height: 30px; }
	.go { display: flex; justify-content: flex-end; margin-top: 20px; }
	.go .p-btn { height: 44px; padding: 0 22px; font-size: 15px; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (max-width: 520px) {
		.steps li { flex-wrap: wrap; }
		.acts { margin-left: auto; }
		.invite { width: 100%; }
		.invite .p-input { flex: 1; width: auto; min-width: 0; }
		.go .p-btn { width: 100%; }
	}
</style>
