<script lang="ts">
	// Setting up an account, on a page of its own after sign-in (setup.ts). Every step is done here, and all
	// but the phone number before the rest of the portal opens; then it goes on to the page someone was after (`next`).
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import Select from '$lib/portal/components/Select.svelte';
	import { COURSES, COURSE_OPTIONS, majorCodes } from '$lib/portal/courses';
	import { oneLine } from '$lib/portal/format';
	import { BIO, PHONE, WHY_PHONE, phoneFormat, written } from '$lib/portal/profileFields';
	import TopicPill from '$lib/portal/components/TopicPill.svelte';
	import { TOPIC_LIST, type Topic } from '$lib/portal/topics';
	import { seesMeetings } from '$lib/portal/meetings';
	import { BIO_READ, NO_PHOTO, TOPICS_PICKED, afterSetup, confirmation, setupSteps, stepsLeft } from '$lib/portal/setup';
	import { db, dismissNotice, me, refresh, signOut, updateProfile } from '$lib/portal/store';
	import { theme } from '$lib/stores/theme';

	export let data;

	$: person = $me!;
	$: steps = setupSteps($db, person, data.calendars);
	$: required = steps.filter(step => !step.optional).length;
	$: left = stepsLeft(steps).length;
	$: done = required - left;
	$: first = person.name.split(/\s+/)[0];
	// A link opened here: its row then asks whether it worked.
	let opened = new Set<string>();
	const open = (key: string) => (opened = new Set([...opened, key]));

	// What is typed starts from what the portal already holds.
	let bio = oneLine(written($me?.bio ?? ''));
	let courses = majorCodes($me?.course ?? '').filter(code => Object.hasOwn(COURSES, code));
	let phone = phoneFormat($me?.phone ?? '');
	let interests: Topic[] = [...($me?.interests ?? [])];
	const pick = (topic: Topic) => (interests = interests.includes(topic) ? interests.filter(id => id !== topic) : [...interests, topic]);
	$: phoneOk = new RegExp(`^${PHONE}$`).test(phone);

	const save = (patch: { course?: string; bio?: string; phone?: string; interests?: string[] }) =>
		updateProfile({ name: person.name, year: person.year, course: person.course, ...patch });
	function saveBio() {
		if (!bio.trim()) return;
		save({ bio: oneLine(written(bio)) });
		dismissNotice(BIO_READ);
	}
	function saveTopics() {
		save({ interests });
		dismissNotice(TOPICS_PICKED);
	}

	const onward = () => goto(afterSetup($page.url.searchParams.get('next')));
	// A member sees that they are confirmed before going on.
	$: member = confirmation($db, person);
	let confirmed = false;
	let heading: HTMLElement;
	async function enter() {
		// A whole number typed but not saved is kept.
		if (phoneOk && !person.phone) save({ phone });
		if (!member) return onward();
		confirmed = true;
		await tick();
		scrollTo(0, 0);
		heading?.focus({ preventScroll: true });
	}

	// An exec going through setup as the example new member goes back to their own account; signing out would end their own session.
	async function back() {
		await fetch('/portal/auth/as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: null }) });
		location.assign('/portal/operations/?tab=view');
	}

	let checking = false;
	let photoNote = '';
	async function checkPhoto() {
		checking = true;
		photoNote = '';
		try {
			const response = await fetch('/portal/api/photo-check/', { method: 'POST' });
			const { photo } = response.ok ? await response.json() : { photo: 'error' };
			if (photo === 'added') await refresh();
			else if (photo === 'none') photoNote = 'Your Slack profile has no photo yet.';
			else if (photo === 'error') photoNote = 'Slack didn’t answer. Try again.';
			// Nothing they could do would finish it, so it does not hold them here.
			else dismissNotice(NO_PHOTO);
		} catch {
			photoNote = 'Slack didn’t answer. Try again.';
		}
		checking = false;
	}
</script>

<svelte:head><title>Set up | MAIA portal</title></svelte:head>

<main class="setup">
	<div class="box">
		<img class="brand" src={$theme === 'dark' ? '/images/brand/maia-horizontal-size-5-dark-transparent.svg' : '/images/brand/maia-horizontal-size-5-light-transparent.svg'} alt="MIT AI Alignment" />
		{#if confirmed && member}
			<span class="seal" aria-hidden="true"><i class="fa-solid fa-check"></i></span>
			<h1 bind:this={heading} tabindex="-1">You’re confirmed as a MAIA member, {first}</h1>
			{#if member.firstTerm}<p class="term">Your first term as a member is {member.firstTerm}.</p>{/if}
			<div class="go on"><button type="button" class="p-btn primary" on:click={onward}>Go to the portal</button></div>
		{:else}
			<h1>Welcome, {first}</h1>
			<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax={required} aria-valuenow={done} aria-label="Steps done">
				<span class="bar"><i style:width="{(done / required) * 100}%"></i></span>
				<span class="p-small p-muted">{done} of {required} done</span>
			</div>
			<ul class="steps">
				{#each steps as step (step.key)}
					<li class:done={step.done} class:tall={['bio', 'phone', 'topics'].includes(step.key) && !step.done}>
						<span class="tick" aria-hidden="true">{#if step.done}<i class="fa-solid fa-check"></i>{/if}</span>
						<span class="title">{step.title}<span class="sr-only">{step.done ? ', done' : ''}</span>
							{#if step.key === 'phone' && !step.done}<span class="p-small p-muted note">{WHY_PHONE}</span>{/if}
							{#if step.key === 'topics' && !step.done}<span class="p-small p-muted note">{seesMeetings(person) ? 'We’ll message you the day before a member meeting on one of these.' : 'Members get a message the day before a meeting on one of these.'}</span>{/if}
							{#if step.key === 'photo' && photoNote && !step.done}<span class="p-error note" role="status">{photoNote}</span>{/if}</span>
						{#if step.done}
							<!-- Nothing left to do on this one. -->
						{:else if step.key === 'bio'}
							<form class="write" on:submit|preventDefault={saveBio}>
								<textarea class="p-input" rows="4" maxlength="500" aria-label="Your bio" placeholder={BIO.join(' ')} bind:value={bio}
									on:keydown={event => event.key === 'Enter' && event.preventDefault()} on:input={() => (bio = bio.replace(/\s*\n\s*/g, ' '))}></textarea>
								<button type="submit" class="p-btn small primary" disabled={!bio.trim()}>{step.action}</button>
							</form>
						{:else if step.key === 'topics'}
							<form class="write" on:submit|preventDefault={saveTopics}>
								<div class="topics" role="group" aria-label="Topics">
									{#each TOPIC_LIST as topic (topic)}<TopicPill {topic} on={interests.includes(topic)} on:click={() => pick(topic)} />{/each}
								</div>
								<button type="submit" class="p-btn small primary">{interests.length ? step.action : 'None of these'}</button>
							</form>
						{:else if step.key === 'major'}
							<form class="acts field" on:submit|preventDefault={() => courses.length && save({ course: courses.join(', ') })}>
								<div class="pick"><Select multiple searchable bind:value={courses} label="Your major" placeholder="Choose" options={COURSE_OPTIONS} /></div>
								<button type="submit" class="p-btn small primary" disabled={!courses.length}>{step.action}</button>
							</form>
						{:else if step.key === 'phone'}
							<form class="acts field" on:submit|preventDefault={() => phoneOk && save({ phone })}>
								<input class="p-input" type="tel" inputmode="tel" autocomplete="tel" aria-label="Phone number" value={phone} on:input={event => (phone = event.currentTarget.value = phoneFormat(event.currentTarget.value))} />
								<button type="submit" class="p-btn small primary" disabled={!phoneOk}>{step.action}</button>
							</form>
						{:else}
							<span class="acts">
								<a class="p-btn small" class:primary={!opened.has(step.key)} href={step.href} target="_blank" rel="noreferrer" title={step.key === 'photo' ? 'Opens Slack. Set the photo in your Slack profile.' : 'Opens Google Calendar and asks to add this calendar to your own'} on:click={() => open(step.key)}>{step.action}</a>
								{#if step.key === 'photo'}
									<button type="button" class="p-btn small" class:primary={opened.has(step.key)} disabled={checking} title="Looks for the photo on your Slack profile" on:click={checkPhoto}>{checking ? 'Checking' : 'I’ve added it'}</button>
								{:else}
									<button type="button" class="p-btn small" class:primary={opened.has(step.key)} title="Google doesn’t tell the portal, so this step stays open until you say so" on:click={() => dismissNotice(step.confirm ?? '')}>I’ve added it</button>
								{/if}
							</span>
						{/if}
					</li>
				{/each}
			</ul>
			<div class="go">
				{#if data.portal?.viewingAs}<button type="button" class="p-btn quiet" on:click={back}>Back to my account</button>{:else}<button type="button" class="p-btn quiet" on:click={signOut}>Sign out</button>{/if}
				<button type="button" class="p-btn primary" disabled={left > 0} title={left > 0 ? 'Finish the required steps first' : undefined} on:click={enter}>{member ? 'Finish' : 'Go to the portal'}</button>
			</div>
		{/if}
	</div>
</main>

<style>
	.setup { min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: max(32px, env(safe-area-inset-top)) 20px max(32px, env(safe-area-inset-bottom));
		background: radial-gradient(ellipse 90% 60% at 50% -10%, color-mix(in srgb, var(--maia-accent) 22%, var(--maia-canvas)), var(--maia-canvas) 70%); color: var(--maia-ink); }
	.box { width: min(560px, 100%); }
	.brand { display: block; height: 60px; width: auto; max-width: 100%; margin: 0 0 32px -7px; /* the file has a blank edge */ }
	h1 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-weight: 600; font-size: clamp(30px, 6vw, 40px); line-height: 1.05; }
	.progress { display: flex; align-items: center; gap: 12px; margin: 16px 0 20px; }
	.bar { flex: 1; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--maia-ink) 10%, transparent); overflow: hidden; }
	.bar i { display: block; height: 100%; background: var(--maia-accent); border-radius: 3px; transition: width 300ms ease; }
	.steps { list-style: none; margin: 0; padding: 0; border: 1px solid var(--maia-border); border-radius: 10px; background: var(--maia-card); overflow: hidden; }
	.steps li { display: flex; align-items: center; gap: 12px; padding: 13px 16px; min-height: 58px; }
	.steps li + li { border-top: 1px solid var(--maia-border); }
	.tick { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--maia-border); display: grid; place-items: center; font-size: 11px; }
	.done .tick { border-color: var(--maia-accent); background: var(--maia-accent); color: #fff; }
	.title { flex: 1; min-width: 0; font-size: 15px; }
	.done .title { color: var(--maia-muted); }
	.tall .acts { margin-left: auto; }
	.acts { display: inline-flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
	.note { display: block; }
	.field { align-items: center; flex-wrap: nowrap; }
	.field .p-input, .pick { width: 220px; }
	.field .p-input { height: 30px; }
	.steps li.tall { flex-wrap: wrap; }
	.steps li.tall .title { flex-basis: calc(100% - 34px); }
	.write { flex: 1 0 100%; display: grid; gap: 10px; justify-items: end; }
	.topics { width: 100%; display: flex; flex-wrap: wrap; gap: 6px; }
	.write textarea { width: 100%; resize: vertical; }
	.go { display: flex; justify-content: space-between; align-items: center; margin-top: 20px; }
	.go .p-btn { height: 44px; padding: 0 22px; font-size: 15px; }
	.seal { display: grid; place-items: center; width: 72px; height: 72px; margin-bottom: 24px; border-radius: 50%; background: var(--maia-accent); color: #fff; font-size: 32px; animation: seal 360ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
	h1:focus { outline: none; }
	.term { margin: 14px 0 0; font-size: 18px; }
	.go.on { margin-top: 32px; }
	@keyframes seal { from { transform: scale(0.4); opacity: 0; } }
	@media (prefers-reduced-motion: reduce) { .seal { animation: none; } }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (max-width: 520px) {
		.steps li { flex-wrap: wrap; }
		.steps li:not(.done) .title { flex-basis: calc(100% - 34px); }
		.acts { margin-left: auto; }
		.field { width: 100%; }
		.field .p-input, .pick { flex: 1; width: auto; min-width: 0; }
		.go .p-btn.primary { flex: 1; }
	}
</style>
