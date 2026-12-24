<script lang="ts">
	// Setting up an account, on a page of its own after sign-in (setup.ts). Every step is done here, and all
	// but the phone number and the photo (and forecasts put off for later) before the rest of the portal opens; then it goes on to the page someone was after (`next`).
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { COURSES, COURSE_OPTIONS, majorCodes, settleMajors } from '$lib/portal/courses';
	import { oneLine } from '$lib/portal/format';
	import { BIO, PHONE, WHY_PHONE, phoneFormat, written } from '$lib/portal/profileFields';
	import TopicPill from '$lib/portal/components/TopicPill.svelte';
	import type { Person } from '$lib/portal/model';
	import { SUPPORT_FORM } from '$lib/portal/forms';
	import { TOPICS, TOPIC_LIST, type Topic } from '$lib/portal/topics';
	import { seesMeetings } from '$lib/portal/meetings';
	import { BIO_READ, TOPICS_PICKED, afterSetup, ending, roundAsked, roundLater, settingUp, setupRound, setupSteps, stepsCount, stepsLeft, stillNew, type Step } from '$lib/portal/setup';
	import { closing, progress } from '$lib/portal/rounds';
	import Finished from './Finished.svelte';
	import ExampleSlack from './ExampleSlack.svelte';
	import Forecasts from './Forecasts.svelte';
	import { db, dismissNotice, me, refresh, signOut, undoNotice, updateProfile } from '$lib/portal/store';
	import { theme } from '$lib/stores/theme';

	export let data;

	$: person = $me!;
	$: steps = setupSteps($db, person, data.calendars, undefined, asked);
	$: left = stepsLeft(steps).length;
	$: count = stepsCount(steps);
	$: first = person.name.split(/\s+/)[0];
	$: round = setupRound($db, person);
	$: far = round && progress($db, person, round);
	let forecasting = false;
	// A link opened here: its row then asks whether it worked.
	let opened = new Set<string>();
	const open = (key: string) => (opened = new Set([...opened, key]));
	// Every saved answer stays in its row, with a button that opens it again.
	let editing = new Set<string>();
	let list: HTMLElement;
	const into = async (key: string, what: string) => {
		await tick();
		list?.querySelector<HTMLElement>(`[data-step="${key}"] :is(${what})`)?.focus();
	};
	function change(key: string) {
		load(key);
		editing = new Set([...editing, key]);
		into(key, 'textarea, input, .pick button, .topics button');
	}
	function shut(key: string) {
		editing = new Set([...editing].filter(one => one !== key));
		into(key, '[data-change]');
	}
	function undo(step: Step) {
		undoNotice(step.confirm ?? '');
		opened = new Set([...opened].filter(one => one !== step.key));
		into(step.key, 'a');
	}
	function later() {
		if (round) dismissNotice(roundLater(round));
		forecasting = false;
		into('forecasts', '.acts button');
	}
	/** What a finished row shows. */
	const answer = (step: Step, person: Person): string =>
		step.key === 'bio' ? person.bio ?? ''
		: step.key === 'major' ? held(person).map(code => (COURSES[code] === code ? code : `${code} ${COURSES[code]}`)).join(', ')
		: step.key === 'phone' ? phoneFormat(person.phone ?? '')
		: step.key === 'topics' ? TOPIC_LIST.filter(topic => person.interests?.includes(topic)).map(topic => TOPICS[topic].label).join(', ') || 'None'
		: step.key === 'photo' ? 'Synced from Slack'
		: 'Added';

	// What is typed starts from what the portal already holds.
	const held = (person: Person) => majorCodes(person.course).filter(code => Object.hasOwn(COURSES, code));
	let bio = '';
	let courses: string[] = [];
	let phone = '';
	let interests: Topic[] = [];
	function load(key: string) {
		if (key === 'bio') bio = oneLine(written($me?.bio ?? ''));
		if (key === 'major') courses = held($me!);
		if (key === 'phone') phone = phoneFormat($me?.phone ?? '');
		if (key === 'topics') interests = [...($me?.interests ?? [])];
	}
	['bio', 'major', 'phone', 'topics'].forEach(load);
	const pick = (topic: Topic) => (interests = interests.includes(topic) ? interests.filter(id => id !== topic) : [...interests, topic]);
	$: phoneOk = new RegExp(`^${PHONE}$`).test(phone);

	const save = (patch: { course?: string; bio?: string; phone?: string; interests?: string[] }) =>
		updateProfile({ name: person.name, year: person.year, course: person.course, ...patch });
	function saveBio() {
		if (!bio.trim()) return;
		save({ bio: oneLine(written(bio)) });
		dismissNotice(BIO_READ);
		shut('bio');
	}
	function saveMajor() {
		if (!courses.length) return;
		save({ course: courses.join(', ') });
		shut('major');
	}
	// Emptied while changing it, the number is taken off.
	$: phoneReady = phoneOk || (editing.has('phone') && !phone);
	function savePhone() {
		if (!phoneReady) return;
		save({ phone });
		shut('phone');
	}
	function saveTopics() {
		save({ interests });
		dismissNotice(TOPICS_PICKED);
		shut('topics');
	}

	const onward = () => goto(afterSetup($page.url.searchParams.get('next')));
	$: end = ending($db, person);
	let finished = false;
	async function enter() {
		// What is typed but not saved is kept.
		if (editing.has('bio')) saveBio();
		if (editing.has('major')) saveMajor();
		if (editing.has('topics')) saveTopics();
		if (editing.has('phone') || (phoneOk && !person.phone)) savePhone();
		finished = true;
		await tick();
		scrollTo(0, 0);
	}

	// An exec going through setup as an example account goes back to their own account; signing out would end their own session.
	async function back() {
		await fetch('/portal/auth/as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: null }) });
		location.assign('/portal/operations/?tab=view');
	}

	// The photo step is done once the portal finds the photo on Slack. It looks when the page opens, when someone comes back to
	// this tab and every 15 seconds while it is in view, and closely once they say it is there. One found on the first look was there already, so the step goes.
	const LOOK_EVERY = 15_000;
	let looking: Promise<void> | null = null;
	let asked = false;
	let failures = 0;
	/** The photo came in while the page was open, so it makes an entrance. */
	let landed = false;
	/** It took the place of an earlier one. */
	let swapped = false;
	let photo: 'added' | 'none' | 'missing' | 'off' | 'error' | '' = '';
	$: needsPhoto = steps.some(step => step.key === 'photo' && !step.done);
	// Where waiting won’t bring the photo, so they can ask exec.
	$: stuck = photo === 'missing' || failures >= 3;
	$: photoNote = syncing ? 'Syncing your photo from Slack…'
		: photo === 'missing' ? `We couldn’t find your Slack account. Join MAIA’s Slack with ${person.email}. If you’re already in it with another email, ask us for help.`
		: photo === 'off' ? 'The portal can’t check Slack for this account.'
		: photo === 'error' ? stuck ? 'Slack isn’t answering. We’ll keep trying, or ask us for help.' : 'Slack didn’t answer. Trying again.'
		: claimed ? 'There’s no photo on your Slack profile yet. We’ll keep checking.'
		: 'Once it’s on your Slack profile, it syncs here within about 15 seconds.';
	// Someone who went to Slack to change the photo they have: it is read again when they come back.
	$: fromSlack = /^https:\/\/avatars\.slack-edge\.com\//.test(person.photo ?? '');
	// The example accounts have no Slack: a stand-in profile opens here in its place.
	$: standIn = !!data.portal && settingUp(person.id);
	let slackOpen = false;
	/** The photo Slack showed when they set out to change it. */
	let was: string | undefined;
	$: swapping = was !== undefined;
	async function swap() {
		const response = await fetch('/portal/api/photo-check/?look', { method: 'POST' }).catch(() => null);
		const now = response?.ok ? await response.json() : { photo: 'error' };
		// Slack did not say: go by the photo here if it came from Slack, else leave it as it is.
		was = now.slack ?? (fromSlack ? person.photo : undefined);
	}
	const look = () => (looking ??= check().finally(() => (looking = null)));
	async function check() {
		if (!(needsPhoto || swapping) || document.hidden) return;
		try {
			const response = await fetch(`/portal/api/photo-check/${was === undefined ? '' : `?was=${encodeURIComponent(was)}`}`, { method: 'POST', signal: AbortSignal.timeout(40_000) });
			photo = response.ok ? (await response.json()).photo : 'error';
		} catch {
			photo = 'error';
		}
		failures = photo === 'error' ? failures + 1 : 0;
		if (photo !== 'added') asked = asked || needsPhoto;
		else {
			landed = asked || swapping;
			swapped = swapping;
			await refresh();
			was = undefined;
			slackOpen = false;
		}
	}
	// "I've added it": looks right away, then every 4 seconds for about half a minute, in case Slack is slow to show it.
	let syncing = false;
	let claimed = false;
	let gone = false;
	async function sync() {
		syncing = claimed = asked = true;
		for (let tries = 0; tries < 8 && !gone; tries += 1) {
			if (tries) await new Promise(done => setTimeout(done, 4000));
			await look();
			if (['added', 'missing', 'off'].includes(photo)) break;
		}
		syncing = false;
	}
	onMount(() => {
		// Someone still setting up answers the open round too. Looking through a real person's account records nothing on it.
		const real = data.portal?.viewingAs && !settingUp(data.portal.viewingAs);
		if (round && stillNew(steps) && !real && !person.dismissed?.includes(roundAsked(round))) dismissNotice(roundAsked(round));
		look();
		const every = setInterval(look, LOOK_EVERY);
		return () => {
			gone = true;
			clearInterval(every);
		};
	});
</script>

<svelte:window on:focus={look} />
<svelte:document on:visibilitychange={look} />
<svelte:head><title>Set up | MAIA portal</title></svelte:head>

<main class="setup">
	{#if finished}
		<Finished ending={end} {first} {onward} />
	{:else}
	<div class="box">
		<img class="brand" src={$theme === 'dark' ? '/images/brand/maia-horizontal-size-5-dark-transparent.svg' : '/images/brand/maia-horizontal-size-5-light-transparent.svg'} alt="MIT AI Alignment" />
			<div class="hello">
				{#if person.photo}<span class="face big" class:arrived={landed}><Avatar id={person.id} name={person.name} /></span>{/if}
				<div>
					<h1>{end.kind === 'back' ? 'Welcome back' : 'Welcome'} to MAIA, {first}</h1>
					{#if person.photo}
						<p class="p-small swap" role="status">
							{#if swapping}<span class="p-muted">Looking for your new photo on Slack…</span>{' '}<button type="button" class="p-link p-small" title="Keep the photo you have" on:click={() => { was = undefined; slackOpen = false; }}>Cancel</button>
							{:else}{#if swapped}<span class="p-muted">Updated.</span>{' '}{/if}{#if standIn}<button type="button" class="p-link p-small" title="Opens the example Slack profile" on:click={() => { slackOpen = true; swap(); }}>Change photo on Slack</button>{:else}<a class="p-link" href="https://app.slack.com/client" target="_blank" rel="noreferrer" title="Opens Slack. The photo here changes once it changes on your Slack profile." on:click={swap}>Change photo on Slack</a>{/if}{/if}
						</p>
					{/if}
				</div>
			</div>
			{#if standIn && slackOpen && person.photo}<div class="changing"><ExampleSlack name={person.name} /></div>{/if}
			<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax={count.total} aria-valuenow={count.done} aria-label="Required steps done">
				<span class="bar"><i style:width="{(count.done / count.total) * 100}%"></i></span>
				<span class="p-small p-muted">{count.done} of {count.total} required steps done{count.later ? `, ${count.later} left for later` : ''}</span>
			</div>
			<ul class="steps" bind:this={list}>
				{#each steps as step (step.key)}
					{@const asks = !step.done || editing.has(step.key)}
					<li data-step={step.key} class:done={!asks} class:ticked={step.done} class:asks class:tall={(['bio', 'phone', 'topics'].includes(step.key) && asks) || (step.key === 'photo' && asks) || (step.key === 'forecasts' && forecasting)}>
						<span class="tick" aria-hidden="true">{#if step.done}<i class="fa-solid fa-check"></i>{/if}</span>
						<span class="title">{step.title}{#if ['phone', 'photo'].includes(step.key) && asks}{' '}<span class="p-muted">(optional but recommended)</span>{:else if step.later}{' '}<span class="p-muted">(left for later)</span>{/if}<span class="sr-only">{step.done ? ', done' : ''}</span>
							{#if step.key === 'bio' && asks}<span class="p-small p-muted note">{BIO}{!step.done && person.bio ? ' You can keep the bio we have for you or write a new one.' : ''}</span>{/if}
							{#if step.key === 'phone' && asks}<span class="p-small p-muted note">{WHY_PHONE}</span>{/if}
							{#if step.key === 'topics' && asks}<span class="p-small p-muted note">{seesMeetings(person) ? 'We’ll message you the day before a member meeting on one of these.' : 'Members get a message the day before a meeting on one of these.'}</span>{/if}
							{#if !asks && step.key !== 'forecasts'}<span class="p-small answer" class:p-clamp={step.key === 'bio'}>{answer(step, person)}</span>{/if}
							{#if step.key === 'forecasts' && round && far}<span class="p-small p-muted note">{far.done} of {far.total} answered. {step.optional && !step.done ? 'You can finish them in the Forum.' : 'You can change your answers later in the Forum.'} This forecast set closes {closing(round)}.</span>{/if}</span>
						{#if step.key === 'forecasts' && round}
							{#if forecasting}<Forecasts {round} on:close={() => (forecasting = false)} on:later={later} />{:else}<span class="acts"><button type="button" class="p-btn small" class:primary={!step.done && !step.optional} on:click={() => (forecasting = true)}>{step.done ? 'Change' : step.action}</button>{#if !step.done && !step.optional}<button type="button" class="p-btn small" on:click={later}>I’ll finish later</button>{/if}</span>{/if}
						{:else if !asks}
							<span class="acts">
								{#if ['bio', 'major', 'phone', 'topics'].includes(step.key)}<button type="button" class="p-btn small" data-change aria-label="Change {step.title}" on:click={() => change(step.key)}>Change</button>
								{:else if step.key === 'photo'}<span class="face" class:arrived={landed}><Avatar id={person.id} name={person.name} /></span>
								{:else}<button type="button" class="p-btn small" aria-label="Undo {step.title}" on:click={() => undo(step)}>Undo</button>{/if}
							</span>
						{:else if step.key === 'bio'}
							<form class="write" on:submit|preventDefault={saveBio}>
								<textarea class="p-input" rows="4" maxlength="500" aria-label="Your bio" bind:value={bio}
									on:keydown={event => event.key === 'Enter' && event.preventDefault()} on:input={() => (bio = bio.replace(/\s*\n\s*/g, ' '))}></textarea>
								<span class="acts">
									{#if step.done}<button type="button" class="p-btn small" on:click={() => shut(step.key)}>Cancel</button>{/if}
									<button type="submit" class="p-btn small primary" disabled={!bio.trim()}>{!step.done && person.bio && bio === oneLine(written(person.bio)) ? 'Keep' : step.action}</button>
								</span>
							</form>
						{:else if step.key === 'topics'}
							<form class="write" on:submit|preventDefault={saveTopics}>
								<div class="topics" role="group" aria-label="Topics">
									{#each TOPIC_LIST as topic (topic)}<TopicPill {topic} on={interests.includes(topic)} on:click={() => pick(topic)} />{/each}
								</div>
								<span class="acts">
									{#if step.done}<button type="button" class="p-btn small" on:click={() => shut(step.key)}>Cancel</button>{/if}
									<button type="submit" class="p-btn small primary">{interests.length ? step.action : 'None of these'}</button>
								</span>
							</form>
						{:else if step.key === 'major'}
							<form class="acts field" on:submit|preventDefault={saveMajor}>
								<div class="pick"><Select multiple searchable bind:value={courses} label="Your major" placeholder="Choose" options={COURSE_OPTIONS} on:change={() => (courses = settleMajors(courses))} /></div>
								{#if step.done}<button type="button" class="p-btn small" on:click={() => shut(step.key)}>Cancel</button>{/if}
								<button type="submit" class="p-btn small primary" disabled={!courses.length}>{step.action}</button>
							</form>
						{:else if step.key === 'phone'}
							<form class="acts field" on:submit|preventDefault={savePhone}>
								<input class="p-input" type="tel" inputmode="tel" autocomplete="tel" aria-label="Phone number" value={phone} on:input={event => (phone = event.currentTarget.value = phoneFormat(event.currentTarget.value))} />
								{#if step.done}<button type="button" class="p-btn small" on:click={() => shut(step.key)}>Cancel</button>{/if}
								<button type="submit" class="p-btn small primary" disabled={!phoneReady}>{step.action}</button>
							</form>
						{:else if step.key === 'photo'}
							<div class="photo">
								<span class="face" class:empty={!syncing} class:syncing><Avatar id={person.id} name={person.name} /></span>
								<p class="p-small p-muted says" role="status">{photoNote}</p>
								<span class="acts">
									{#if standIn}<button type="button" class="p-btn small" class:primary={!opened.has('photo') && !syncing} aria-expanded={slackOpen} title="Opens the example Slack profile" on:click={() => { slackOpen = !slackOpen; open('photo'); }}>{slackOpen ? 'Close Slack' : step.action}</button>
									{:else}<a class="p-btn small" class:primary={!opened.has('photo') && !syncing} href={step.href} target="_blank" rel="noreferrer" title="Opens Slack. Set the photo in your Slack profile." on:click={() => open('photo')}>{step.action}</a>{/if}
									<button type="button" class="p-btn small" class:primary={opened.has('photo') && !syncing} disabled={syncing} title="Looks for your photo on Slack now" on:click={sync}>{photo === 'missing' ? 'Check again' : 'I’ve added it'}</button>
									{#if stuck}<a class="p-btn small" href={SUPPORT_FORM} target="_blank" rel="noreferrer" title="Opens the Portal support form">Get help</a>{/if}
								</span>
								{#if standIn && slackOpen}<ExampleSlack name={person.name} />{/if}
							</div>
						{:else}
							<span class="acts">
								<a class="p-btn small" class:primary={!opened.has(step.key)} href={step.href} target="_blank" rel="noreferrer" title="Opens Google Calendar and asks to add this calendar to your own" on:click={() => open(step.key)}>{step.action}</a>
								<button type="button" class="p-btn small" class:primary={opened.has(step.key)} title="Google doesn’t tell the portal, so this step stays open until you say so" on:click={() => dismissNotice(step.confirm ?? '')}>I’ve added it</button>
							</span>
						{/if}
					</li>
				{/each}
			</ul>
			<div class="go">
				{#if data.portal?.viewingAs}<button type="button" class="p-btn quiet" on:click={back}>Back to my account</button>{:else}<button type="button" class="p-btn quiet" on:click={signOut}>Sign out</button>{/if}
				<button type="button" class="p-btn primary" disabled={left > 0} title={left > 0 ? 'Finish the required steps first' : undefined} on:click={enter}>Finish</button>
			</div>
	</div>
	{/if}
</main>

<style>
	.setup { min-height: 100vh; min-height: 100dvh; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: max(32px, env(safe-area-inset-top)) 20px max(32px, env(safe-area-inset-bottom));
		background: radial-gradient(ellipse 90% 60% at 50% -10%, color-mix(in srgb, var(--maia-accent) 22%, var(--maia-canvas)), var(--maia-canvas) 70%); color: var(--maia-ink); }
	.box { width: min(560px, 100%); }
	.brand { display: block; height: 60px; width: auto; max-width: 100%; margin: 0 0 32px -7px; /* the file has a blank edge */ }
	h1 { margin: 0; font-family: 'Chakra Petch', sans-serif; font-weight: 600; font-size: clamp(30px, 6vw, 40px); line-height: 1.05; text-wrap: balance; }
	.hello { display: flex; align-items: center; gap: 16px; }
	.progress { display: flex; align-items: center; gap: 12px; margin: 16px 0 20px; }
	.bar { flex: 1; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--maia-ink) 10%, transparent); overflow: hidden; }
	.bar i { display: block; height: 100%; background: var(--maia-accent); border-radius: 3px; transition: width 300ms ease; }
	.steps { list-style: none; margin: 0; padding: 0; border: 1px solid var(--maia-border); border-radius: 10px; background: var(--maia-card); overflow: hidden; }
	.steps li { display: flex; align-items: center; gap: 12px; padding: 13px 16px; min-height: 58px; }
	.steps li + li { border-top: 1px solid var(--maia-border); }
	.tick { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--maia-border); display: grid; place-items: center; font-size: 11px; }
	.ticked .tick { border-color: var(--maia-accent); background: var(--maia-accent); color: #fff; }
	.title { flex: 1; min-width: 0; font-size: 15px; }
	.done .title { color: var(--maia-muted); }
	.tall .acts { margin-left: auto; }
	.acts { display: inline-flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
	.note { display: block; }
	.answer { display: block; margin-top: 2px; color: var(--maia-ink); overflow-wrap: anywhere; }
	.answer.p-clamp { display: -webkit-box; }
	.swap { margin: 6px 0 0; }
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
	.changing { display: flex; margin-top: 16px; }
	.photo { flex: 1 0 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; min-width: 0; }
	.says { flex: 1 1 190px; margin: 0; }
	/* The photo's place: a dashed outline until there is one, a turning arc while it syncs, a full ring as it lands. */
	.face { position: relative; flex: none; display: grid; padding: 4px; border-radius: 50%; }
	.face::before { content: ''; position: absolute; inset: 0; border: 1.5px solid transparent; border-radius: 50%; }
	.face :global(.p-avatar) { width: 48px; height: 48px; font-size: 16px; }
	.face.empty::before { border-color: color-mix(in srgb, var(--maia-ink) 32%, transparent); border-style: dashed; }
	.face.syncing::before { border: 2px solid color-mix(in srgb, var(--maia-accent) 25%, transparent); border-top-color: var(--maia-accent); animation: turning 900ms linear infinite; }
	.face.arrived::before { border: 2px solid var(--maia-accent); animation: land 600ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
	.face.arrived :global(.p-avatar) { animation: seal 420ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
	.done .face { padding: 3px; }
	.done .face :global(.p-avatar) { width: 34px; height: 34px; font-size: 13px; }
	.big { padding: 0; }
	.big::before { display: none; }
	.big :global(.p-avatar) { width: 72px; height: 72px; font-size: 24px; }
	@keyframes turning { to { transform: rotate(360deg); } }
	@keyframes land { from { transform: scale(1.5); opacity: 0; } }
	@keyframes seal { from { transform: scale(0.4); opacity: 0; } }
	@media (prefers-reduced-motion: reduce) { .face::before, .face :global(.p-avatar) { animation: none !important; } }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	@media (max-width: 520px) {
		.steps li { flex-wrap: wrap; }
		.steps li.asks .title { flex-basis: calc(100% - 34px); }
		.acts { margin-left: auto; }
		.field { width: 100%; }
		.field .p-input, .pick { flex: 1; width: auto; min-width: 0; }
		.go .p-btn.primary { flex: 1; }
	}
</style>
