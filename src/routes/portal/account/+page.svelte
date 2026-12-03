<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { MEETINGS_PER_MONTH, lastMonths, monthRecord } from '$lib/portal/meetings';
	import { applyForMembership, db, live, me, refresh, requestCard, setNotice, signOut, updateProfile } from '$lib/portal/store';
	import { WHY_ATLAS } from '$lib/portal/atlas';
	import { AISF_DIRECTOR, CARD, CONTACT, NOTICES, ROLES, can, standing, type Contact, type NoticeKind, type PortalEvent, type Role } from '$lib/portal/model';
	import { COURSES, COURSE_OPTIONS, YEARS } from '$lib/portal/courses';
	import { formsFor } from '$lib/portal/forms';
	import Select from '$lib/portal/components/Select.svelte';
	import { shortDay } from '$lib/portal/format';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import HistoryView from '$lib/portal/components/HistoryView.svelte';
	import MyCode from '$lib/portal/components/MyCode.svelte';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	const NOTICE_KINDS = Object.keys(NOTICES) as NoticeKind[];
	// Everything this person's role gives them, including what the roles below it give.
	$: perks = [
		...ROLE_KEYS.filter(key => ROLES[key].rank <= ROLES[person.role].rank).flatMap(key => ROLES[key].grants),
		...(person.titles?.includes(AISF_DIRECTOR) && !can(person.role, 'applications') ? ['AISF applications and every cohort’s records'] : [])
	];
	$: person = $me!;
	let profile = { name: '', year: '', phone: '', contact: 'email' as Contact, bio: '' };
	// Typed digits fall into (617) 555-0100 as you go. A number starting with + is left as typed.
	function phoneFormat(value: string) {
		if (value.trim().startsWith('+')) return value.replace(/[^0-9+ ]/g, '').slice(0, 20);
		const digits = value.replace(/\D/g, '').slice(0, 10);
		if (digits.length < 4) return digits;
		if (digits.length < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
		return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
	}
	function typePhone(event: Event) {
		profile.phone = phoneFormat((event.currentTarget as HTMLInputElement).value);
		// With no number there is nothing to text.
		if (!profile.phone && profile.contact === 'phone') profile.contact = 'email';
		saved = false;
	}
	const WHY_PHONE = 'Optional, but recommended. It is only used if MAIA needs to reach you quickly, and only exec can see it.';
	// A number is confirmed by typing back a code texted to it.
	$: onFile = person.phone ?? '';
	$: verified = !!onFile && person.phoneVerified === onFile;
	let step: 'idle' | 'sending' | 'sent' | 'checking' = 'idle';
	let code = '';
	let phoneProblem = '';
	async function phoneCall(body: { step: 'send' | 'check'; code?: string }) {
		const response = await fetch('/portal/api/phone', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
		if (response?.ok) return '';
		return (await response?.json().catch(() => undefined))?.message ?? 'That did not work. Try again.';
	}
	async function sendCode() {
		step = 'sending';
		phoneProblem = await phoneCall({ step: 'send' });
		step = phoneProblem ? 'idle' : 'sent';
		code = '';
	}
	async function checkCode() {
		step = 'checking';
		phoneProblem = await phoneCall({ step: 'check', code });
		if (!phoneProblem) await refresh();
		step = phoneProblem ? 'sent' : 'idle';
	}
	let courses: string[] = [];
	let loaded = '';
	$: if (loaded !== person.id) {
		loaded = person.id;
		// Only values from the lists are editable; anything older stays on file until replaced.
		profile = { name: person.name, year: YEARS.includes(person.year) ? person.year : '', phone: phoneFormat(person.phone ?? ''), contact: person.contact ?? 'email', bio: person.bio ?? '' };
		courses = person.course.split(', ').filter(code => Object.hasOwn(COURSES, code));
	}
	let saved = false;
	let timer: ReturnType<typeof setTimeout>;
	function save() {
		updateProfile({ name: profile.name.trim() || person.name, year: profile.year || person.year, course: courses.length ? courses.join(', ') : person.course, phone: profile.phone, contact: profile.contact, bio: profile.bio });
		// The button itself confirms: it settles into "Saved" for two seconds, then comes back.
		saved = true;
		clearTimeout(timer);
		timer = setTimeout(() => (saved = false), 2000);
	}

	// When they took their current role, as far as the portal knows.
	$: since = person.roleSince ?? person.joined;
	let why = '';
	$: application = $db.membership.find(m => m.personId === person.id);
	$: facilitates = $db.cohorts.filter(c => c.facilitatorIds.includes(person.id)).map(c => c.id);

	const MEMBERSHIP = {
		pending: 'Submitted',
		approved: 'Accepted',
		declined: 'Not accepted this round, still a fellow'
	} as const;
	type Tone = 'ok' | 'warn' | 'bad' | 'muted';
	$: month = monthRecord($db, person.id, lastMonths(1)[0], [...$db.events, ...(($page.data.calendar ?? []) as PortalEvent[])]);
	// The projects this person leads, and those they help with; each links to its page.
	$: active = $db.projects.filter(p => p.status === 'active');
	$: leading = active.filter(p => p.leadIds.includes(person.id));
	$: contributing = active.filter(p => p.contributorIds.includes(person.id) && !p.leadIds.includes(person.id));
	const linksTo = (list: { id: string; name: string }[]) => list.map(p => ({ label: p.name, href: `/portal/projects/${p.id}/` }));
	$: where = standing(person);
	// Where this person stands on everything MAIA tracks about them: status, membership, card access,
	// then the projects they lead and contribute to.
	$: status = [
		{
			label: 'Status',
			value: where === 'alum' ? 'Alum' : `${where === 'active' ? 'Active' : 'Inactive'} ${ROLES[person.role].label.toLowerCase()}`,
			detail: person.role === 'member' ? `active members come to ${MEETINGS_PER_MONTH} member meetings a month` : '',
			tone: where === 'active' ? 'ok' : 'muted'
		},
		{
			label: 'Membership',
			value: person.role !== 'fellow' ? (since ? `${ROLES[person.role].label} since ${shortDay(since)}` : ROLES[person.role].label) : application ? (application.status === 'pending' ? `Submitted on ${shortDay(application.at)}` : MEMBERSHIP[application.status]) : 'Not applied',
			detail: application && person.role === 'fellow' && application.status !== 'pending' ? `Applied ${shortDay(application.at)}` : '',
			tone: person.role !== 'fellow' ? 'ok' : !application ? 'muted' : application.status === 'pending' ? 'warn' : application.status === 'approved' ? 'ok' : 'bad'
		},
		// Card access is listed only for people who can have it.
		...(can(person.role, 'card') ? [{
			label: 'Card access',
			value: person.card ? CARD[person.card] : 'Not requested',
			detail: 'MAIA office, by MIT ID',
			tone: person.card === 'active' ? 'ok' : person.card ? 'warn' : 'muted'
		}] : []),
		{ label: 'Leading', value: leading.length ? '' : 'No projects', links: linksTo(leading), detail: '', tone: 'muted' },
		{ label: 'Contributing', value: contributing.length ? '' : 'No projects', links: linksTo(contributing), detail: '', tone: 'muted' },
		// How a member is doing against two member meetings a month.
		...(person.role === 'member' ? [{ label: 'Member meetings', value: `${month.attended} of ${MEETINGS_PER_MONTH} this month`, detail: `${month.held} held so far`, tone: month.met ? 'ok' : month.behind ? 'warn' : 'muted' }] : []),
		...(person.cohortId ? [{ label: 'AISF', value: `Fellow in cohort ${person.cohortId}`, detail: '', tone: 'ok' }] : []),
	] as { label: string; value: string; detail: string; tone: Tone; links?: { label: string; href: string }[] }[];
	// ?tab=history opens the History tab (old /portal/history/ links land here).
	$: tab = $page.url.searchParams.get('tab') === 'history' ? 'history' : 'account';
	const show = (to: 'account' | 'history') => goto(to === 'history' ? '?tab=history' : '?', { replaceState: true, noScroll: true, keepFocus: true });
</script>

<svelte:head><title>{tab === 'history' ? 'History' : 'Account'} | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Account<PageHelp /></h1>
			<p class="p-muted">{person.email}{#if person.joined}, joined {shortDay(person.joined)}{/if}</p>
		</div>
		<!-- Your check-in code, for AISF sessions and member meetings. -->
		<MyCode />
	</div>

	<!-- Settings, and the person's own history (what used to be the History page). -->
	<div class="p-tabs" role="tablist">
		<button role="tab" aria-selected={tab === 'account'} on:click={() => show('account')}>Account</button>
		<button role="tab" aria-selected={tab === 'history'} on:click={() => show('history')}>History</button>
	</div>

	{#if tab === 'history'}
		<HistoryView />
	{:else}
	<div class="p-stack">
		<section class="p-card">
			<header><h2 class="with-help">Your status <a class="help" href="/portal/handbook/" title="Open the handbook" aria-label="Open the handbook">?</a></h2></header>
			<ul class="p-list">
				{#each status as row}
					<li class="status">
						<span class="p-muted p-small">{row.label}</span>
						<span>
							{#if row.links?.length}{#each row.links as link, i (link.href)}{i ? ', ' : ''}<a class="p-link" href={link.href}>{link.label}</a>{/each}{:else}<span class="p-{row.tone}">{row.value}</span>{/if}{#if row.detail}<span class="p-small p-muted">, {row.detail}</span>{/if}
						</span>
						{#if row.label === 'Card access' && can(person.role, 'card') && !person.card}
							<button title="Ask exec for card access to the MAIA office" type="button" class="p-btn small" on:click={requestCard}>Request access</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>

		<a class="p-card handbook" href="/portal/handbook/" title="Open the handbook">
			<i class="fa-solid fa-book-open" aria-hidden="true"></i>
			<span>
				<strong>How MAIA works</strong>
				<span class="p-small p-muted">The handbook: roles, programs, meetings, projects and who to ask.</span>
			</span>
			<i class="fa-solid fa-arrow-right go" aria-hidden="true"></i>
		</a>

		{#if formsFor(person.role).length}
			<section class="p-card" id="forms">
				<header><h2>Forms</h2></header>
				<ul class="p-list">
					{#each formsFor(person.role) as form (form.url)}
						<li class="form">
							<a class="p-link" href={form.url} target="_blank" rel="noopener" title="Open the {form.label.toLowerCase()} form in a new tab">{form.label}</a>
							<span class="p-small p-muted">{form.about}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<section class="p-card">
			<header><h2>Your role</h2><RoleTag role={person.role} /></header>
			<div class="p-pad">
				<ul class="perks">
					<li>{ROLES[person.role].summary}</li>
					{#each person.titles ?? [] as title}<li>{title}</li>{/each}
					{#if person.cohortId}<li>Fellow in AISF cohort {person.cohortId}</li>{/if}
					{#if facilitates.length}<li>Facilitator of {facilitates.join(' and ')}</li>{/if}
				</ul>
				<h3>What you can do</h3>
				<ul class="perks">{#each perks as perk}<li>{perk}</li>{/each}</ul>
			</div>
		</section>

		{#if person.role === 'fellow'}
			<section class="p-card">
				<header><h2>Membership application</h2></header>
				{#if application}
					<p class="p-pad">
						Submitted on {shortDay(application.at)}.
						{#if application.status !== 'pending'}<span class:p-ok={application.status === 'approved'} class:p-bad={application.status === 'declined'}>{application.status === 'approved' ? 'Accepted.' : 'Not accepted this round. You remain a fellow, with fellow-only socials, education events and meetings.'}</span>{/if}
					</p>
				{:else}
					<form class="p-pad p-stack" on:submit|preventDefault={() => applyForMembership(why)}>
						<label class="p-field">
							<span>What do you want to work on or learn as a member?</span>
							<textarea class="p-input" bind:value={why} required></textarea>
						</label>
						<div><button title="Send your application to become a MAIA member" class="p-btn primary" type="submit" disabled={!why.trim()}>Submit application</button></div>
					</form>
				{/if}
			</section>
		{/if}

		<section class="p-card" id="notifications">
			<header><h2>Notifications</h2><span class="p-small p-muted">Reaching you by {CONTACT[person.contact ?? 'email'].toLowerCase()}</span></header>
			<ul class="p-list">
				{#each NOTICE_KINDS as kind}
					{@const on = !person.muted?.includes(kind)}
					<li>
						<label class="notice">
							<input type="checkbox" checked={on} on:change={() => setNotice(kind, !on)} />
							<span>{NOTICES[kind]}</span>
						</label>
					</li>
				{/each}
			</ul>
			<p class="p-pad p-small p-muted foot">
				Shown on your dashboard. Nothing is sent by email, Slack or text yet. Slack reminders will come from Atlas, MAIA’s reminder bot.
			</p>
			<details class="p-pad p-small why">
				<summary>Why is it called Atlas?</summary>
				<p class="p-muted">{WHY_ATLAS}</p>
			</details>
		</section>

		<section class="p-card">
			<header><h2>Profile</h2></header>
			<form class="p-pad p-stack" on:submit|preventDefault={save}>
				<label class="p-field"><span>Name</span><input class="p-input" bind:value={profile.name} on:input={() => (saved = false)} required /></label>
				<div class="pair">
					<div class="p-field"><span>Degree and class year</span>
						<Select bind:value={profile.year} label="Degree and class year" placeholder={person.year || 'Choose'} options={YEARS.map(year => ({ value: year, label: year }))} on:change={() => (saved = false)} />
					</div>
					<div class="p-field"><span>Course (pick two for a double major)</span>
						<Select multiple searchable bind:value={courses} label="Course" placeholder={person.course || 'Choose'} options={COURSE_OPTIONS} on:change={() => (saved = false)} />
					</div>
				</div>
				<div class="pair">
					<label class="p-field" title={WHY_PHONE}><span>Phone number <span class="p-muted">(optional, recommended)</span></span><input class="p-input" type="tel" inputmode="tel" value={profile.phone} on:input={typePhone} autocomplete="tel" pattern={'(\\(\\d{3}\\) \\d{3}-\\d{4}|\\+[0-9 ]{8,19})'} /></label>
					<div class="p-field" title={profile.phone ? 'How MAIA reaches you when something needs your attention' : 'Text message is available once you add a phone number'}><span>Preferred method of contact</span>
						<Select bind:value={profile.contact} label="Preferred method of contact" options={Object.entries(CONTACT).map(([value, label]) => ({ value, label, disabled: value === 'phone' && !profile.phone }))} on:change={() => (saved = false)} />
					</div>
				</div>
				{#if $live && onFile && profile.phone === phoneFormat(onFile)}
					<div class="verify">
						{#if verified}
							<span class="p-small p-ok"><i class="fa-solid fa-check" aria-hidden="true"></i> {phoneFormat(onFile)} is confirmed</span>
						{:else if step === 'sent' || step === 'checking'}
							<label class="p-small" for="phone-code">Code texted to {phoneFormat(onFile)}</label>
							<input id="phone-code" class="p-input code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" bind:value={code} />
							<button type="button" class="p-btn small primary" title="Check the code and confirm this number" disabled={code.trim().length !== 6 || step === 'checking'} on:click={checkCode}>Confirm</button>
							<button type="button" class="p-btn small" title="Text a new code. The old one stops working." on:click={sendCode}>Send again</button>
						{:else}
							<span class="p-small p-muted">{phoneFormat(onFile)} is not confirmed</span>
							<button type="button" class="p-btn small" title="Text a six-digit code to this number to confirm it is yours" disabled={step === 'sending'} on:click={sendCode}>Confirm number</button>
						{/if}
						{#if phoneProblem}<span class="p-error" role="alert">{phoneProblem}</span>{/if}
					</div>
				{/if}
				<label class="p-field"><span>Bio</span><textarea class="p-input" bind:value={profile.bio} on:input={() => (saved = false)} maxlength="500"></textarea></label>
				{#if courses.length}<p class="p-small p-muted chosen">{courses.map(code => (COURSES[code] === code ? code : `${code} ${COURSES[code]}`)).join(', ')}</p>{/if}
				<div class="save">
					<button title="Save your profile" class="p-btn primary" class:done={saved} type="submit" disabled={saved}>
						{#if saved}<i class="fa-solid fa-check" aria-hidden="true"></i>Saved{:else}Save changes{/if}
					</button>
				</div>
			</form>
		</section>
	</div>
	{/if}

	<div class="out">
		<button title="Sign out of the portal on this browser" type="button" class="p-btn" on:click={() => { signOut(); goto('/portal/login/'); }}>Sign out</button>
	</div>
</div>

<style>
	.out { display: flex; justify-content: flex-end; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--maia-border); }
	.form { display: flex; align-items: baseline; gap: 6px 16px; flex-wrap: wrap; }
	.form a { min-width: 130px; }
	.handbook { display: flex; align-items: center; gap: 14px; padding: 14px 16px; color: inherit; text-decoration: none; }
	.handbook > i:first-child { font-size: 18px; color: var(--maia-accent); width: 22px; text-align: center; }
	.handbook > span { display: flex; flex-direction: column; flex: 1; min-width: 0; }
	.handbook .go { color: var(--maia-muted); font-size: 13px; transition: color 160ms ease; }
	.handbook:hover strong, .handbook:hover .go { color: var(--maia-accent); }
	h3 { margin: 16px 0 6px; }
	.perks + h3 { margin-top: 18px; }
	.perks { margin: 0; padding-left: 18px; list-style: disc; }
	.perks li { margin-bottom: 4px; }
	.notice { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; }
	.notice input { margin-top: 4px; accent-color: var(--maia-accent); }
	.foot { margin: 0; border-top: 1px solid var(--maia-border); }
	.why { border-top: 1px solid var(--maia-border); }
	.why summary { cursor: pointer; }
	.why p { margin: 8px 0 0; max-width: 62ch; }
	.chosen { margin: -8px 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.pair > * { min-width: 0; }
	.save { display: flex; justify-content: flex-end; }
	.verify { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; margin-top: -6px; }
	.code { width: 96px; min-height: 30px; padding: 3px 8px; letter-spacing: 0.12em; font-variant-numeric: tabular-nums; }
	.save .p-btn { min-width: 132px; transition: background-color 200ms ease, border-color 200ms ease, opacity 200ms ease; }
	.save .p-btn.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	.status { display: grid; grid-template-columns: 110px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
	.with-help { display: inline-flex; align-items: center; gap: 8px; }
	.help { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1px solid var(--maia-muted); border-radius: 50%; font-size: 11px; font-weight: 600; line-height: 1; color: var(--maia-muted); }
	.help:hover { color: var(--maia-accent); border-color: var(--maia-accent); }
</style>
