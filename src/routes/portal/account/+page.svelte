<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import { confirm } from '$lib/portal/confirm';
	import { page } from '$app/stores';
	import { MEETINGS_PER_MONTH, lastMonths, monthRecord, seesMeetings } from '$lib/portal/meetings';
	import { applyForMembership, db, me, signOut, updateProfile } from '$lib/portal/store';
	import { responsiveness } from '$lib/portal/responsiveness';
	import { timeliness } from '$lib/portal/timeliness';
	import { promptness } from '$lib/portal/promptness';
	import { CONTACT, ROLES, notifiedBy, standing, type Contact, type PortalEvent } from '$lib/portal/model';
	import { COURSES, COURSE_OPTIONS, YEARS } from '$lib/portal/courses';
	import { classOf, plainYear } from '$lib/portal/studies';
	import { execLinksFor, formsFor } from '$lib/portal/forms';
	import { BOOKS, HANDBOOK, chaptersOf } from '$lib/portal/handbook';
	import Select from '$lib/portal/components/Select.svelte';
	import { shortDay } from '$lib/portal/format';
	import { DIETARY, joinDietary, splitDietary } from '$lib/portal/dietary';
	import HistoryView from '$lib/portal/components/HistoryView.svelte';
	import ThanksView from '$lib/portal/components/ThanksView.svelte';
	import MyCode from '$lib/portal/components/MyCode.svelte';

	const CONTACTS = Object.entries(CONTACT) as [Contact, string][];
	// How soon they do what Atlas asks: theirs alone to see.
	$: asks = ($page.data.portal as import('../+layout.server').PortalServer | null)?.asks ?? [];
	$: responsive = responsiveness(asks);
	// How on time they are to AISF sessions. The server works it out against everyone; the demo from what it has.
	$: portalData = $page.data.portal as import('../+layout.server').PortalServer | null;
	$: timely = portalData ? portalData.timeliness : timeliness($db).get(person.id) ?? null;
	// The two together as one number, in Your status.
	$: prompt = promptness(asks.length ? responsive : null, timely);
	$: person = $me!;
	let profile = { name: '', year: '', grad: '', bio: '', diet: '', dietOther: '' };
	// Contact details: where to write, where calendar invites go, a phone number, and how to be notified.
	let reachAt = { contactEmail: '', inviteEmail: '', phone: '' };
	let notify: Record<Contact, boolean> = { email: true, slack: true };
	let contactSaved = false;
	// Typed digits fall into (617) 555-0100 as you go. A number starting with + is left as typed.
	function phoneFormat(value: string) {
		if (value.trim().startsWith('+')) return value.replace(/[^0-9+ ]/g, '').slice(0, 20);
		const digits = value.replace(/\D/g, '').slice(0, 10);
		if (digits.length < 4) return digits;
		if (digits.length < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
		return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
	}
	function typePhone(event: Event) {
		reachAt.phone = phoneFormat((event.currentTarget as HTMLInputElement).value);
		contactSaved = false;
	}
	const WHY_PHONE = 'Optional, but recommended. It is only used if MAIA needs to reach you quickly, and only organizers can see it.';
	const listed = (course: string) => course.split(', ').filter(code => Object.hasOwn(COURSES, code));
	let courses: string[] = [];
	let loaded = '';
	$: if (loaded !== person.id) {
		loaded = person.id;
		// Only values from the lists are editable; anything older stays on file until replaced.
		const { choice, other } = splitDietary(person.dietary);
		profile = { name: person.name, year: YEARS.includes(plainYear(person.year)) ? plainYear(person.year) : '', grad: String(person.gradYear ?? classOf(person.year)), bio: person.bio ?? '', diet: choice, dietOther: other };
		reachAt = { contactEmail: person.contactEmail ?? '', inviteEmail: person.inviteEmail ?? '', phone: phoneFormat(person.phone ?? '') };
		notify = { email: notifiedBy(person, 'email'), slack: notifiedBy(person, 'slack') };
		courses = listed(person.course);
	}
	// Starter lines for an empty bio. One left as it is says nothing, so it is dropped on saving.
	const BIO = ["I'm working on ", 'I want to learn more about ', 'Ask me about ', 'Outside of MAIA, I '];
	const written = (bio: string) => bio.split('\n').filter(line => !line.trim() || !BIO.some(start => start.trim() === line.trim())).join('\n').trim();
	let bioBox: HTMLTextAreaElement;
	async function useTemplate() {
		profile.bio = BIO.join('\n');
		saved = false;
		await tick();
		bioBox.focus();
		bioBox.setSelectionRange(BIO[0].length, BIO[0].length);
	}
	let saved = false;
	let timer: ReturnType<typeof setTimeout>;
	let contactTimer: ReturnType<typeof setTimeout>;
	function saveContact() {
		updateProfile({ name: person.name, year: person.year, course: person.course, phone: reachAt.phone, contactEmail: reachAt.contactEmail.trim(), inviteEmail: reachAt.inviteEmail.trim(), channelsOff: CONTACTS.map(([channel]) => channel).filter(channel => !notify[channel]) });
		contactSaved = true;
		clearTimeout(contactTimer);
		contactTimer = setTimeout(() => (contactSaved = false), 2000);
	}
	// The class someone entered with, and beside it the year they finish: the same year unless they say otherwise.
	$: klass = Number(classOf(profile.year || person.year));
	function pickYear() {
		profile.grad = classOf(profile.year);
		saved = false;
	}
	function save() {
		const was = plainYear(person.year);
		const year = profile.year || was;
		const gradYear = klass ? Number(profile.grad) || klass : null;
		// Sent only when it changed, since what is sent is also written to MAIA People.
		const studies = year !== was || gradYear !== (person.gradYear ?? (Number(classOf(person.year)) || null)) ? { gradYear } : {};
		// A course written in before there was a list stays on file until one from the list replaces it.
		const course = courses.join() === listed(person.course).join() ? person.course : courses.join(', ');
		profile.bio = written(profile.bio);
		updateProfile({ name: profile.name.trim() || person.name, year, ...studies, course, bio: profile.bio, dietary: joinDietary(profile.diet, profile.dietOther) });
		// The button itself confirms: it settles into "Saved" for two seconds, then comes back.
		saved = true;
		clearTimeout(timer);
		timer = setTimeout(() => (saved = false), 2000);
	}

	// When they took their current role, as far as the portal knows.
	$: since = person.roleSince ?? person.joined;
	let why = '';
	// An application from before fall 2026 is no longer a record: its outcome is kept on the person.
	$: application = $db.membership.find(m => m.personId === person.id) ?? person.applied;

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
	// Every activity they take part in: their AISF cohort and, for active members, member meetings.
	$: participating = [
		...(person.cohortId ? [{ label: `AISF, cohort ${person.cohortId}`, href: '/portal/aisf/' }] : []),
		...(seesMeetings(person) ? [{ label: `Member meetings (${month.attended} of ${MEETINGS_PER_MONTH} this month)`, href: '/portal/meetings/' }] : [])
	];
	// Their role and since when, then what they lead, contribute to and take part in.
	$: status = [
		{
			label: 'Role',
			value: person.role !== 'fellow'
				? `${where === 'alum' ? 'Alum, ' : where === 'inactive' ? 'Inactive ' : ''}${where === 'active' ? ROLES[person.role].label : ROLES[person.role].label.toLowerCase()}${since ? ` since ${shortDay(since)}` : ''}`
				: `${where === 'alum' ? 'Alum, fellow' : where === 'inactive' ? 'Inactive fellow' : 'Fellow'}${application ? `, membership application ${application.status === 'pending' ? `submitted ${shortDay(application.at)}` : MEMBERSHIP[application.status].toLowerCase()}` : ''}`,
			detail: '',
			tone: where === 'active' ? 'ok' : 'muted'
		},
		{ label: 'Leading', value: leading.length ? '' : 'No projects', links: linksTo(leading), detail: '', tone: 'muted' },
		{ label: 'Contributing', value: contributing.length ? '' : 'No projects', links: linksTo(contributing), detail: '', tone: 'muted' },
		{ label: 'Participating', value: participating.length ? '' : 'No programs', links: participating, detail: '', tone: 'muted' },
		...(asks.length || timely ? [{
			label: 'Promptness', value: prompt.score === null ? 'Not enough yet' : `${prompt.standing}, ${prompt.score.toFixed(2)}`,
			detail: prompt.detail, tone: (prompt.score === null ? 'muted' : prompt.score >= 0.65 ? 'ok' : 'muted') as Tone, title: prompt.explained
		}] : [])
	] as { label: string; value: string; detail: string; tone: Tone; title?: string; links?: { label: string; href: string }[] }[];
	// ?tab=history opens the History tab (old /portal/history/ links land here). Links sent before the
	// tabs were renamed (?tab=thanks), or before Notifications
	// moved onto Profile, still open the right one.
	const TAB_NAMES = { profile: 'Profile', links: 'Links', appreciation: 'Appreciation', history: 'History' } as const;
	type Tab = keyof typeof TAB_NAMES;
	const TABS = Object.keys(TAB_NAMES) as Tab[];
	const OLD: Record<string, Tab> = { thanks: 'appreciation', account: 'profile', notifications: 'profile', forms: 'links' };
	$: asked = $page.url.searchParams.get('tab') ?? '';
	$: tab = (Object.hasOwn(TAB_NAMES, asked) ? asked : OLD[asked] ?? 'profile') as Tab;
	const show = (to: Tab) => goto(to === 'profile' ? '?' : `?tab=${to}`, { replaceState: true, noScroll: true, keepFocus: true });
</script>

<svelte:head><title>{TAB_NAMES[tab]} | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Account<PageHelp /></h1>
			{#if person.joined}<p class="p-muted">Joined {shortDay(person.joined)}</p>{/if}
		</div>
		<!-- Your check-in code, for AISF sessions and member meetings. -->
		<MyCode />
	</div>

	<!-- The person's details, the handbook and forms, appreciation, and their own history. -->
	<div class="p-tabs" role="tablist">
		{#each TABS as id}
			<button role="tab" aria-selected={tab === id} on:click={() => show(id)}>{TAB_NAMES[id]}</button>
		{/each}
	</div>

	{#if tab === 'history'}
		<HistoryView />
	{:else if tab === 'appreciation'}
		<ThanksView />
	{:else if tab === 'links'}
		<h2 class="set">Handbook</h2>
		<div class="forms">
			{#each BOOKS as book (book.id)}
				<section class="p-card p-pad formcard">
					<h3>{book.title}</h3>
					<p class="p-small p-muted">{book.about}</p>
					<a class="p-btn small" href="/portal/handbook/#{chaptersOf(HANDBOOK, book.id)[0].id}" title="Read {book.title} in the handbook">Read</a>
				</section>
			{/each}
		</div>
		<h2 class="set">Forms</h2>
		<div class="forms">
			{#each formsFor(person.role) as form (form.url)}
				<section class="p-card p-pad formcard">
					<h3>{form.label}</h3>
					<p class="p-small p-muted">{form.about}</p>
					{#if form.url.startsWith('/')}
						<a class="p-btn small" href={form.url} title="Open the {form.label.toLowerCase()} form">Open form</a>
					{:else}
						<a class="p-btn small" href={form.url} target="_blank" rel="noopener" title="Open the {form.label.toLowerCase()} form in a new tab">Open form</a>
					{/if}
				</section>
			{/each}
		</div>
		{#if execLinksFor(person).length}
			<h2 class="set">Exec</h2>
			<div class="forms">
				{#each execLinksFor(person) as link (link.url)}
					<section class="p-card p-pad formcard">
						<h3>{link.label}</h3>
						<p class="p-small p-muted">{link.about}</p>
						<a class="p-btn small" href={link.url} target="_blank" rel="noopener" title="Open {link.label} in a new tab">Open</a>
					</section>
				{/each}
			</div>
		{/if}
	{:else}
	<div class="p-stack">
		<section class="p-card">
			<header><h2 class="with-help">Your status <a class="help" href="/portal/handbook/" title="Open the handbook" aria-label="Open the handbook">?</a></h2></header>
			<ul class="p-list">
				{#each status as row}
					<li class="status" title={row.title}>
						<span class="p-muted p-small">{row.label}</span>
						<span>
							{#if row.links?.length}{#each row.links as link, i (link.href)}{i ? ', ' : ''}<a class="p-link" href={link.href}>{link.label}</a>{/each}{:else}<span class="p-{row.tone}">{row.value}</span>{/if}{#if row.detail}<span class="p-small p-muted">, {row.detail}</span>{/if}
						</span>
					</li>
				{/each}
			</ul>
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

		<section class="p-card">
			<header><h2>About you</h2></header>
			<form class="p-pad p-stack" on:submit|preventDefault={save}>
				<label class="p-field"><span>Name</span><input class="p-input" bind:value={profile.name} on:input={() => (saved = false)} required /></label>
				<div class="pair">
					<div class="p-field"><span>Degree and class year</span>
						<Select bind:value={profile.year} label="Degree and class year" placeholder={person.year || 'Choose'} options={YEARS.map(year => ({ value: year, label: year }))} on:change={pickYear} />
					</div>
					{#if klass}
						<div class="p-field"><span>Expected graduation</span>
							<Select bind:value={profile.grad} label="Expected graduation" options={[-2, -1, 0, 1, 2].map(by => ({ value: String(klass + by), label: String(klass + by) }))} on:change={() => (saved = false)} />
						</div>
					{/if}
					<div class="p-field" class:wide={klass}><span>Course <span class="p-muted">(optional; pick two for a double major)</span></span>
						<Select multiple searchable bind:value={courses} label="Course" placeholder={person.course || 'Choose your course'} options={COURSE_OPTIONS} on:change={() => (saved = false)} />
					</div>
				</div>
				<div class="p-stack diet">
					<div class="pair">
						<div class="p-field"><span>Dietary restrictions</span>
							<Select bind:value={profile.diet} label="Dietary restrictions" options={[{ value: '', label: 'None' }, ...DIETARY.map(item => ({ value: item, label: item }))]} on:change={() => (saved = false)} />
						</div>
						<label class="p-field"><span>Allergies or anything else <span class="p-muted">(optional)</span></span><input class="p-input" type="text" bind:value={profile.dietOther} on:input={() => (saved = false)} maxlength="180" /></label>
					</div>
				</div>
				<div class="p-field">
					<span class="bio"><label for="bio">Bio</label>{#if !profile.bio.trim()}<button type="button" class="p-btn small" title="Start your bio from a few lines to finish" on:click={useTemplate}>Use template</button>{/if}</span>
					<textarea id="bio" class="p-input" rows="4" bind:this={bioBox} bind:value={profile.bio} on:input={() => (saved = false)} maxlength="500"></textarea>
				</div>
				{#if courses.length}<p class="p-small p-muted chosen">{courses.map(code => (COURSES[code] === code ? code : `${code} ${COURSES[code]}`)).join(', ')}</p>{/if}
				<div class="save">
					<button title="Save your profile" class="p-btn primary" class:done={saved} type="submit" disabled={saved}>
						{#if saved}<i class="fa-solid fa-check" aria-hidden="true"></i>Saved{:else}Save changes{/if}
					</button>
				</div>
			</form>
		</section>

		<section class="p-card" id="contact">
			<header><h2>Contact details</h2></header>
			<form class="p-pad p-stack" on:submit|preventDefault={saveContact}>
				<p class="p-small p-muted signin">You sign in with <strong>{person.email}</strong>.</p>
				<div class="pair">
					<label class="p-field"><span>Preferred contact email</span><input class="p-input" type="email" bind:value={reachAt.contactEmail} on:input={() => (contactSaved = false)} placeholder={person.email} autocomplete="email" /></label>
					<label class="p-field" id="invites" title="Sessions added in the portal send their Google Calendar invitation here."><span>Calendar invites go to</span><input class="p-input" type="email" bind:value={reachAt.inviteEmail} on:input={() => (contactSaved = false)} placeholder={person.email} /></label>
					<label class="p-field" title={WHY_PHONE}><span>Phone number <span class="p-muted">(optional, recommended)</span></span><input class="p-input" type="tel" inputmode="tel" value={reachAt.phone} on:input={typePhone} autocomplete="tel" pattern={'(\\(\\d{3}\\) \\d{3}-\\d{4}|\\+[0-9 ]{8,19})'} /></label>
					<div class="p-field" role="group" aria-labelledby="notify">
						<span id="notify">Notifications</span>
						<div class="checks">
							{#each CONTACTS as [channel, label]}
								<label><input type="checkbox" bind:checked={notify[channel]} on:change={() => (contactSaved = false)} />{label}</label>
							{/each}
						</div>
					</div>
				</div>
				<div class="save">
					<button title="Save your contact details" class="p-btn primary" class:done={contactSaved} type="submit" disabled={contactSaved}>
						{#if contactSaved}<i class="fa-solid fa-check" aria-hidden="true"></i>Saved{:else}Save changes{/if}
					</button>
				</div>
			</form>
		</section>
	</div>
	{/if}

	<div class="out">
		<button title="Sign out of the portal on this browser" type="button" class="p-btn danger" on:click={async () => { if (!(await confirm({ title: 'Sign out?', text: 'To come back on this browser, you sign in again with a new code.', yes: 'Sign out', danger: true }))) return; signOut(); goto('/portal/login/'); }}>Sign out</button>
	</div>
</div>

<style>
	.out { display: flex; justify-content: flex-end; margin-top: 24px; }
	.forms { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
	.set { font-size: 15px; margin: 0 0 10px; }
	.forms + .set { margin-top: 28px; }
	.formcard h3 { font-size: 16px; margin: 0; }
	.diet { gap: 6px; }
	.diet .note { margin: 0; }
	@media (max-width: 640px) { .pair { grid-template-columns: minmax(0, 1fr); } }
	.formcard { display: flex; flex-direction: column; gap: 8px; }
	.formcard p { margin: 0; flex: 1; }
	.formcard .p-btn { align-self: flex-start; }
	.chosen { margin: -8px 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.pair > * { min-width: 0; }
	.pair > .wide { grid-column: 1 / -1; }
	.save { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
	.bio { display: flex; align-items: center; justify-content: space-between; min-height: 30px; }
	.signin { margin: 0; }
	/* On a phone the addresses are too long for half the width. */
	@media (max-width: 640px) { #contact .pair { grid-template-columns: minmax(0, 1fr); } }
	.checks { display: flex; gap: 24px; min-height: 32px; align-items: center; }
	.checks label { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
	.checks input { width: 16px; height: 16px; margin: 0; accent-color: var(--maia-accent); }
	.save .p-btn { min-width: 132px; transition: background-color 200ms ease, border-color 200ms ease, opacity 200ms ease; }
	.save .p-btn.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	.status { display: grid; grid-template-columns: 110px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px 12px; }
	.with-help { display: inline-flex; align-items: center; gap: 8px; }
	.help { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1px solid var(--maia-muted); border-radius: 50%; font-size: 11px; font-weight: 600; line-height: 1; color: var(--maia-muted); }
	.help:hover { color: var(--maia-accent); border-color: var(--maia-accent); }
</style>
