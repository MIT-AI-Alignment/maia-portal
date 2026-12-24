<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { goto } from '$app/navigation';
	import { confirm } from '$lib/portal/confirm';
	import { page } from '$app/stores';
	import { MEETINGS_PER_MONTH, lastMonths, monthRecord, seesMeetings } from '$lib/portal/meetings';
	import { applyForMembership, db, me, signOut, updateProfile } from '$lib/portal/store';
	import { CONTACT, ROLES, isAffiliate, notifiedBy, standing, type Contact, type PortalEvent } from '$lib/portal/model';
	import { COURSES, COURSE_OPTIONS, YEARS, settleMajors } from '$lib/portal/courses';
	import { BIO, PHONE, WHY_PHONE, phoneFormat, written } from '$lib/portal/profileFields';
	import { classOf, plainYear } from '$lib/portal/studies';
	import { handbookOpen, insider } from '$lib/portal/opening';
	import { SUPPORT_FORM, formsFor } from '$lib/portal/forms';
	import { EMAIL_CHANGE } from '$lib/portal/portalForms';
	import { FOLDER_URL, bookUrl } from '$lib/portal/handbook';
	import Select from '$lib/portal/components/Select.svelte';
	import { oneLine, shortDay } from '$lib/portal/format';
	import TopicPill from '$lib/portal/components/TopicPill.svelte';
	import { featureOn } from '$lib/portal/features';
	import { TOPIC_LIST, type Topic } from '$lib/portal/topics';
	import { DIETARY, NO_DIET, joinDietary, splitDietary } from '$lib/portal/dietary';
	import HistoryView from '$lib/portal/components/HistoryView.svelte';
	import { roleTerms } from '$lib/portal/history';
	import ThanksView from '$lib/portal/components/ThanksView.svelte';
	import MyCode from '$lib/portal/components/MyCode.svelte';

	const CONTACTS = Object.entries(CONTACT) as [Contact, string][];
	$: person = $me!;
	let profile = { name: '', year: '', grad: '', bio: '', diet: [] as string[], dietOther: '' };
	// Contact details: where to write, where calendar invites go, a phone number, and how to be notified.
	let reachAt = { contactEmail: '', inviteEmail: '', phone: '' };
	let notify: Record<Contact, boolean> = { email: true, slack: true };
	let contactSaved = false;
	// At least one way to be notified stays on, so the last checked box can't be unchecked.
	const lastOn = (on: Record<Contact, boolean>, channel: Contact) => on[channel] && Object.values(on).filter(Boolean).length === 1;
	function typePhone(event: Event) {
		reachAt.phone = phoneFormat((event.currentTarget as HTMLInputElement).value);
		contactSaved = false;
	}
	const listed = (course: string) => course.split(', ').filter(code => Object.hasOwn(COURSES, code)).map(code => (code === 'Undeclared' ? 'Undecided' : code));
	let courses: string[] = [];
	let interests: Topic[] = [];
	function pick(topic: Topic) {
		interests = interests.includes(topic) ? interests.filter(id => id !== topic) : [...interests, topic];
		saved = false;
	}
	let loaded = '';
	$: if (loaded !== person.id) {
		loaded = person.id;
		// Only values from the lists are editable; anything older stays on file until replaced.
		const { choices, other } = splitDietary(person.dietary);
		profile = { name: person.name, year: YEARS.includes(plainYear(person.year)) ? plainYear(person.year) : '', grad: gradValue(person.gradYear ?? Number(classOf(person.year)), person.gradTerm), bio: oneLine(written(person.bio ?? '')), diet: choices, dietOther: other };
		reachAt = { contactEmail: person.contactEmail ?? '', inviteEmail: person.inviteEmail ?? '', phone: phoneFormat(person.phone ?? '') };
		notify = { email: notifiedBy(person, 'email'), slack: notifiedBy(person, 'slack') };
		courses = listed(person.course);
		interests = [...(person.interests ?? [])];
	}
	/** None and a restriction can't both be ticked: the last one ticked stays. */
	function eat(choice: string) {
		if (profile.diet.includes(choice)) profile.diet = choice === NO_DIET ? [NO_DIET] : profile.diet.filter(one => one !== NO_DIET);
		saved = false;
	}
	// A year or course from before there was a list is an answer until one from the list replaces it.
	const must = (answered: unknown) => (answered ? 'done' : 'empty');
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
	// Expected graduation is a year and a month: May, or December for someone finishing at the end of a fall term.
	const gradValue = (year: number, term?: 'December' | null) => (year ? `${year}-${term === 'December' ? 12 : 5}` : '');
	$: GRAD_OPTIONS = klass ? [-2, -1, 0, 1, 2].flatMap(by => [klass + by - 1, klass + by].map((year, i) => ({ value: gradValue(year, i ? null : 'December'), label: i ? `May ${year}` : `December ${year}` }))).slice(1) : [];
	function pickYear() {
		profile.grad = gradValue(Number(classOf(profile.year)));
		saved = false;
	}
	function save() {
		const was = plainYear(person.year);
		const year = profile.year || was;
		const gradYear = klass ? Number(profile.grad.slice(0, 4)) || klass : null;
		const gradTerm = klass && profile.grad.endsWith('-12') ? 'December' as const : null;
		// Sent only when it changed, since what is sent is also written to MAIA People.
		const studies = year !== was || gradYear !== (person.gradYear ?? (Number(classOf(person.year)) || null)) || gradTerm !== (person.gradTerm ?? null) ? { gradYear, gradTerm } : {};
		// A course written in before there was a list stays on file until one from the list replaces it.
		const course = courses.join() === listed(person.course).join() ? person.course : courses.join(', ');
		profile.bio = oneLine(written(profile.bio));
		updateProfile({ name: profile.name.trim() || person.name, year, ...studies, course, bio: profile.bio, interests, dietary: joinDietary(profile.diet, profile.dietOther) });
		// The button itself confirms: it settles into "Saved" for two seconds, then comes back.
		saved = true;
		clearTimeout(timer);
		timer = setTimeout(() => (saved = false), 2000);
	}

	// The terms they held their current role, from MAIA People: "FA26, SP26".
	$: terms = roleTerms(person).find(line => line.what === ROLES[person.role].label)?.when ?? '';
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
		...(seesMeetings(person) ? [{ label: `Member Meetings (${month.attended} of ${MEETINGS_PER_MONTH} this month)`, href: '/portal/meetings/' }] : [])
	];
	// Their role and the terms they held it, then what they lead, contribute to and take part in.
	$: status = [
		{
			label: 'Role',
			value: person.role !== 'fellow'
				? isAffiliate(person.role, where)
					? `Affiliate, past ${ROLES[person.role].label.toLowerCase()}`
					: `${where === 'alum' ? 'Alum, ' : where === 'inactive' ? 'Inactive ' : ''}${where === 'active' ? ROLES[person.role].label : ROLES[person.role].label.toLowerCase()}${terms ? `, ${terms}` : ''}`
				: `${where === 'alum' ? 'Alum, fellow' : where === 'inactive' ? 'Affiliate, past fellow' : 'Fellow'}${application ? `, membership application ${application.status === 'pending' ? `submitted ${shortDay(application.at)}` : MEMBERSHIP[application.status].toLowerCase()}` : ''}`,
			tone: where === 'active' ? 'ok' : 'muted'
		},
		// Projects are the organizers' (opening.ts).
		...(insider(person) ? [
			{ label: 'Leading', value: leading.length ? '' : 'No projects', links: linksTo(leading), tone: 'muted' },
			{ label: 'Contributing', value: contributing.length ? '' : 'No projects', links: linksTo(contributing), tone: 'muted' }
		] : []),
		{ label: 'Participating', value: participating.length ? '' : 'No programs', links: participating, tone: 'muted' }
	] as { label: string; value: string; tone: Tone; links?: { label: string; href: string }[] }[];
	// ?tab=history opens the History tab (old /portal/history/ links land here). Links sent before the
	// tabs were renamed (?tab=thanks), before Notifications moved onto Profile, or to the old Links tab
	// (now Forms), still open the right one. The handbook is no longer a tab: ?tab=handbook opens Profile,
	// where the handbook link sits at the top of the page.
	const TAB_NAMES = { profile: 'Profile', forms: 'Forms', appreciation: 'Appreciation', history: 'History' } as const;
	type Tab = keyof typeof TAB_NAMES;
	const TABS = Object.keys(TAB_NAMES) as Tab[];
	const OLD: Record<string, Tab> = { thanks: 'appreciation', account: 'profile', notifications: 'profile', links: 'forms', handbook: 'profile' };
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

	<!-- The handbook: one link to the public Google Drive folder that holds its four docs. -->
	{#if handbookOpen(person)}<a class="p-card handbook" href={FOLDER_URL} target="_blank" rel="noopener" title="Open the handbook folder in Google Drive in a new tab">
		<strong>Handbook</strong>
		<span class="p-small p-muted">Logistics, programs, roles and community health</span>
		<span class="open p-small">Open folder</span>
	</a>{/if}

	<!-- The person's details, forms, appreciation, and their own history. -->
	<div class="p-tabs" role="tablist">
		{#each TABS as id}
			<button role="tab" aria-selected={tab === id} on:click={() => show(id)}>{TAB_NAMES[id]}</button>
		{/each}
	</div>

	{#if tab === 'history'}
		<HistoryView />
	{:else if tab === 'appreciation'}
		<ThanksView />
	{:else if tab === 'forms'}
		<div class="forms">
			{#each formsFor(person) as form (form.url)}
				<section class="p-card p-pad formcard">
					<h3>
						{#if form.url.startsWith('/')}
							<a href={form.url}>{form.label}</a>
						{:else}
							<a href={form.url} target="_blank" rel="noopener" title="Opens in a new tab">{form.label}</a>
						{/if}
					</h3>
					<p class="p-small p-muted">{form.about}</p>
				</section>
			{/each}
		</div>
	{:else}
	<div class="p-stack">
		<section class="p-card">
			<header><h2 class="with-help">Your status {#if handbookOpen(person)}<a class="help" href={bookUrl('roles')} target="_blank" rel="noopener" title="Open Roles and responsibilities" aria-label="Open Roles and responsibilities">?</a>{/if}</h2></header>
			<ul class="p-list">
				{#each status as row}
					<li class="status">
						<span class="p-muted p-small">{row.label}</span>
						<span>
							{#if row.links?.length}{#each row.links as link, i (link.href)}{i ? ', ' : ''}<a class="p-link" href={link.href}>{link.label}</a>{/each}{:else}<span class="p-{row.tone}">{row.value}</span>{/if}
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
						<div><button title="Send your application to become a MAIA member" class="p-btn primary" type="submit">Submit application</button></div>
					</form>
				{/if}
			</section>
		{/if}

		<section class="p-card">
			<header><h2>About you</h2></header>
			<form class="p-pad p-stack" on:submit|preventDefault={save}>
				<label class="p-field"><span>Name</span><input class="p-input" bind:value={profile.name} on:input={() => (saved = false)} required /></label>
				<div class="pair">
					<div class="p-field" data-must={must(profile.year || person.year)}><span>Degree and class year</span>
						<Select bind:value={profile.year} label="Degree and class year" placeholder={person.year || 'Choose'} options={YEARS.map(year => ({ value: year, label: year }))} on:change={pickYear} />
					</div>
					{#if klass}
						<div class="p-field" data-must={must(profile.grad)}><span>Expected graduation</span>
							<Select bind:value={profile.grad} label="Expected graduation" options={GRAD_OPTIONS} on:change={() => (saved = false)} />
						</div>
					{/if}
					<div class="p-field" class:wide={klass} data-must={must(courses.length || (person.course && !listed(person.course).length))}><span>Course <span class="p-muted">(pick two for a double major)</span></span>
						<Select multiple searchable bind:value={courses} label="Course" placeholder={person.course || 'Choose your course'} options={COURSE_OPTIONS} on:change={() => { courses = settleMajors(courses); saved = false; }} />
					</div>
				</div>
				{#if featureOn($db, 'topics')}
				<div class="p-field" role="group" aria-labelledby="topics">
					<span id="topics">Topics you’re interested in {#if seesMeetings(person)}<span class="p-muted">(we’ll message you the day before a member meeting on one)</span>{/if}</span>
					<div class="topics">{#each TOPIC_LIST as topic (topic)}<TopicPill {topic} on={interests.includes(topic)} on:click={() => pick(topic)} />{/each}</div>
				</div>
				{/if}
				<div class="p-field diet" role="group" aria-labelledby="diet" data-must={must(profile.diet.length)}>
					<span id="diet">Dietary restrictions</span>
					<div class="diets">
						{#each [NO_DIET, ...DIETARY] as choice}
							<label><input class="p-check" type="checkbox" value={choice} bind:group={profile.diet} on:change={() => eat(choice)} />{choice}</label>
						{/each}
					</div>
				</div>
				<label class="p-field"><span>Allergies or anything else</span><input class="p-input" type="text" bind:value={profile.dietOther} on:input={() => (saved = false)} maxlength="180" /></label>
				<label class="p-field"><span>Bio</span><textarea class="p-input" rows="4" bind:value={profile.bio} on:keydown={event => event.key === 'Enter' && event.preventDefault()} on:input={() => { profile.bio = profile.bio.replace(/\s*\n\s*/g, ' '); saved = false; }} maxlength="500" placeholder={BIO} required></textarea></label>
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
				<p class="p-small p-muted signin">You sign in with <strong>{person.email}</strong>. <a class="p-link" href="{SUPPORT_FORM}?topic={encodeURIComponent(EMAIL_CHANGE)}">Request a change</a></p>
				<div class="pair">
					<label class="p-field"><span>Preferred contact email</span><input class="p-input" type="email" bind:value={reachAt.contactEmail} on:input={() => (contactSaved = false)} placeholder={person.email} autocomplete="email" /></label>
					<label class="p-field" id="invites" title="Sessions added in the portal send their Google Calendar invitation here."><span>One-time calendar invites go to</span><input class="p-input" type="email" bind:value={reachAt.inviteEmail} on:input={() => (contactSaved = false)} placeholder={person.email} /></label>
					<label class="p-field"><span>Phone number <span class="p-muted">(optional but recommended)</span></span><input class="p-input" type="tel" inputmode="tel" value={reachAt.phone} on:input={typePhone} autocomplete="tel" pattern={PHONE} /><small class="p-small p-muted">{WHY_PHONE}</small></label>
					<div class="p-field" role="group" aria-labelledby="notify">
						<span id="notify">Notifications</span>
						<div class="checks">
							{#each CONTACTS as [channel, label]}
								<label title={lastOn(notify, channel) ? 'Keep at least one way to be notified' : undefined}><input class="p-check" type="checkbox" bind:checked={notify[channel]} disabled={lastOn(notify, channel)} on:change={() => (contactSaved = false)} />{label}</label>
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
	.topics { display: flex; flex-wrap: wrap; gap: 6px; }
	.out { display: flex; justify-content: flex-end; margin-top: 24px; }
	.handbook { display: flex; align-items: center; gap: 12px; padding: 8px 16px; margin-bottom: 16px; color: inherit; text-decoration: none; }
	.handbook strong { font-size: 14px; }
	.handbook .p-muted { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.handbook .open { color: var(--maia-accent); white-space: nowrap; }
	.handbook:hover, .handbook:focus-visible { border-color: var(--maia-accent); }
	@media (max-width: 480px) { .handbook .p-muted { display: none; } .handbook { justify-content: space-between; } }
	.forms { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
	@media (max-width: 640px) { .forms { grid-template-columns: minmax(0, 1fr); } }
	.formcard h3 { font-size: 16px; margin: 0; }
	.diets { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 4px 16px; }
	.diets label { display: inline-flex; align-items: center; gap: 8px; min-height: 32px; font-size: 14px; cursor: pointer; }
	@media (max-width: 640px) { .pair { grid-template-columns: minmax(0, 1fr); } }
	/* The title is the link, and its clickable area covers the whole card. */
	.formcard { position: relative; display: flex; flex-direction: column; gap: 8px; }
	.formcard p { margin: 0; }
	.formcard a { color: var(--maia-accent); text-decoration: none; }
	.formcard a::after { content: ''; position: absolute; inset: 0; border-radius: inherit; }
	.formcard:hover, .formcard:focus-within { border-color: var(--maia-accent); }
	.formcard:hover a { text-decoration: underline; text-underline-offset: 3px; }
	.formcard a:focus-visible { outline: none; }
	.formcard a:focus-visible::after { outline: 2px solid var(--maia-accent); outline-offset: 2px; }
	.chosen { margin: -8px 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.pair > * { min-width: 0; }
	.pair > .wide { grid-column: 1 / -1; }
	.save { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
	.signin { margin: 0; }
	/* On a phone the addresses are too long for half the width. */
	@media (max-width: 640px) { #contact .pair { grid-template-columns: minmax(0, 1fr); } }
	.checks { display: flex; gap: 24px; min-height: 32px; align-items: center; }
	.checks label { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
	.save .p-btn { min-width: 132px; transition: background-color 200ms ease, border-color 200ms ease, opacity 200ms ease; }
	.save .p-btn.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	.status { display: grid; grid-template-columns: 110px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px 12px; }
	.with-help { display: inline-flex; align-items: center; gap: 8px; }
	.help { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1px solid var(--maia-muted); border-radius: 50%; font-size: 11px; font-weight: 600; line-height: 1; color: var(--maia-muted); }
	.help:hover { color: var(--maia-accent); border-color: var(--maia-accent); }
</style>
