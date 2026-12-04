<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { MEETINGS_PER_MONTH, lastMonths, monthRecord } from '$lib/portal/meetings';
	import { applyForMembership, db, me, requestCard, setNotice, signOut, updateProfile } from '$lib/portal/store';
	import { WHY_ATLAS } from '$lib/portal/atlas';
	import { ENOUGH, explained, responsiveness, span } from '$lib/portal/responsiveness';
	import { AISF_DIRECTOR, OPERATIONS, CARD, CONTACT, NOTICES, NOTICE_NAMES, ROLES, can, standing, type Contact, type NoticeKind, type PortalEvent, type Role } from '$lib/portal/model';
	import { COURSES, COURSE_OPTIONS, YEARS } from '$lib/portal/courses';
	import { execLinksFor, formsFor } from '$lib/portal/forms';
	import { BOOKS, HANDBOOK, chaptersOf } from '$lib/portal/handbook';
	import Select from '$lib/portal/components/Select.svelte';
	import { shortDay } from '$lib/portal/format';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';
	import HistoryView from '$lib/portal/components/HistoryView.svelte';
	import ThanksView from '$lib/portal/components/ThanksView.svelte';
	import MyCode from '$lib/portal/components/MyCode.svelte';

	const ROLE_KEYS = Object.keys(ROLES) as Role[];
	const NOTICE_KINDS = Object.keys(NOTICES) as NoticeKind[];
	const CONTACTS = Object.entries(CONTACT) as [Contact, string][];
	// Slack is where reminders go unless someone picks email, which is how Atlas reads an unset choice too.
	$: contact = person.contact ?? 'slack';
	$: reminders = !!($page.data.portal as import('../+layout.server').PortalServer | null)?.reminders;
	// How soon they do what Atlas asks: theirs alone to see.
	$: asks = ($page.data.portal as import('../+layout.server').PortalServer | null)?.asks ?? [];
	$: responsive = responsiveness(asks);
	const reach = (value: Contact) => updateProfile({ name: person.name, year: person.year, course: person.course, contact: value });
	// Everything this person's role gives them, including what the roles below it give.
	$: perks = [
		...ROLE_KEYS.filter(key => ROLES[key].rank <= ROLES[person.role].rank).flatMap(key => ROLES[key].grants),
		...(person.titles?.includes(AISF_DIRECTOR) && !can(person.role, 'applications') ? ['AISF applications and every cohort’s records'] : []),
		...(person.titles?.includes(OPERATIONS) && !can(person.role, 'approvals') ? ['Dietary restrictions and every event, for ordering food and setting up rooms'] : [])
	];
	$: person = $me!;
	let profile = { name: '', year: '', phone: '', bio: '', dietary: '' };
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
		saved = false;
	}
	const WHY_PHONE = 'Optional, but recommended. It is only used if MAIA needs to reach you quickly, and only exec can see it.';
	let courses: string[] = [];
	let loaded = '';
	$: if (loaded !== person.id) {
		loaded = person.id;
		// Only values from the lists are editable; anything older stays on file until replaced.
		profile = { name: person.name, year: YEARS.includes(person.year) ? person.year : '', phone: phoneFormat(person.phone ?? ''), bio: person.bio ?? '', dietary: person.dietary ?? '' };
		courses = person.course.split(', ').filter(code => Object.hasOwn(COURSES, code));
	}
	let saved = false;
	let timer: ReturnType<typeof setTimeout>;
	function save() {
		updateProfile({ name: profile.name.trim() || person.name, year: profile.year || person.year, course: courses.length ? courses.join(', ') : person.course, phone: profile.phone, bio: profile.bio, dietary: profile.dietary });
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
	// ?tab=history opens the History tab (old /portal/history/ links land here). Links sent before the
	// tabs were renamed (?tab=thanks) still open the right one.
	const TAB_NAMES = { profile: 'Profile', notifications: 'Notifications', links: 'Links', appreciation: 'Appreciation', history: 'History' } as const;
	type Tab = keyof typeof TAB_NAMES;
	const TABS = Object.keys(TAB_NAMES) as Tab[];
	const OLD: Record<string, Tab> = { thanks: 'appreciation', account: 'profile', forms: 'links' };
	$: asked = $page.url.searchParams.get('tab') ?? '';
	$: tab = (Object.hasOwn(TAB_NAMES, asked) ? asked : OLD[asked] ?? 'profile') as Tab;
	const show = (to: Tab) => goto(to === 'profile' ? '?' : `?tab=${to}`, { replaceState: true, noScroll: true, keepFocus: true });
</script>

<svelte:head><title>{TAB_NAMES[tab]} | MAIA portal</title></svelte:head>

<div class="p-page narrow">
	<div class="p-head">
		<div>
			<h1>Account<PageHelp /></h1>
			<p class="p-muted">{person.email}{#if person.joined}, joined {shortDay(person.joined)}{/if}</p>
		</div>
		<!-- Your check-in code, for AISF sessions and member meetings. -->
		<MyCode />
	</div>

	<!-- The person's details, their reminders, their own history, the handbook and forms, and appreciation. -->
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
					<a class="p-btn small" href={form.url} target="_blank" rel="noopener" title="Open the {form.label.toLowerCase()} form in a new tab">Open form</a>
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
	{:else if tab === 'notifications'}
		<section class="p-card" id="notifications">
			<header><h2>Notifications</h2></header>
			<div class="p-row reach">
				<span>
					<strong>Reach me by</strong>
					<span class="p-small p-muted">
						{#if contact === 'email'}Email reminders are not set up yet, so for now these show only on your dashboard.
						{:else if reminders}Atlas, MAIA’s reminder bot, sends these to you on Slack.
						{:else}Slack reminders from Atlas are not switched on yet, so for now these show only on your dashboard.{/if}
					</span>
				</span>
				<div class="choice" role="radiogroup" aria-label="Reach me by">
					{#each CONTACTS as [value, label]}
						<button type="button" role="radio" aria-checked={contact === value} title="Send reminders by {label}" on:click={() => reach(value)}>{label}</button>
					{/each}
				</div>
			</div>
			{#if asks.length}
				<div class="p-row reach" title={responsive.score === null ? `A score needs ${ENOUGH} things Atlas has asked of you.` : explained(responsive)}>
					<span>
						<strong>Responsiveness</strong>
						<span class="p-small p-muted">
							{#if responsive.score === null}Not enough yet
							{:else if responsive.median !== null}Median response {span(responsive.median)}
							{:else}Nothing answered yet{/if}
						</span>
					</span>
					{#if responsive.score !== null}<span class="standing" class:p-bad={responsive.standing === 'Slow'}><strong>{responsive.standing}</strong> {responsive.score.toFixed(2)}</span>{/if}
				</div>
			{/if}
			<ul class="p-list">
				{#each NOTICE_KINDS as kind}
					{@const on = !person.muted?.includes(kind)}
					<li class="p-row">
						<span id="notice-{kind}">
							<strong>{NOTICE_NAMES[kind]}</strong>
							<span class="p-small p-muted">{NOTICES[kind]}</span>
						</span>
						<button type="button" class="switch" role="switch" aria-checked={on} aria-labelledby="notice-{kind}" title={on ? 'On. Turn these reminders off.' : 'Off. Turn these reminders on.'} on:click={() => setNotice(kind, !on)}><span></span></button>
					</li>
				{/each}
			</ul>
			<details class="p-pad p-small why">
				<summary>Why is it called Atlas?</summary>
				<p class="p-muted">{WHY_ATLAS}</p>
			</details>
		</section>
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

		<section class="p-card">
			<header><h2>About you</h2></header>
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
					<label class="p-field" title="Seen by whoever orders food for MAIA"><span>Dietary restrictions <span class="p-muted">(optional)</span></span><input class="p-input" type="text" bind:value={profile.dietary} on:input={() => (saved = false)} maxlength="200" /></label>
				</div>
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
	.forms { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
	.set { font-size: 15px; margin: 0 0 10px; }
	.forms + .set { margin-top: 28px; }
	.formcard h3 { font-size: 16px; margin: 0; }
	.formcard { display: flex; flex-direction: column; gap: 8px; }
	.formcard p { margin: 0; flex: 1; }
	.formcard .p-btn { align-self: flex-start; }
	h3 { margin: 16px 0 6px; }
	.perks + h3 { margin-top: 18px; }
	.perks { margin: 0; padding-left: 18px; list-style: disc; }
	.perks li { margin-bottom: 4px; }
	.reach { border-bottom: 1px solid var(--maia-border); padding: 12px 16px; }
	.reach > span, #notifications li > span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	#notifications strong { font-size: 14.5px; font-weight: 600; }
	.choice { display: inline-flex; flex: none; border: 1px solid var(--maia-border); border-radius: 6px; overflow: hidden; }
	.choice button { min-width: 64px; padding: 5px 12px; font: inherit; font-size: 13px; font-weight: 600; color: var(--maia-muted); background: none; border: 0; cursor: pointer; }
	.choice button + button { border-left: 1px solid var(--maia-border); }
	.choice button[aria-checked='true'] { color: var(--maia-ink); background: var(--p-mark); }
	.switch { flex: none; position: relative; width: 36px; height: 20px; padding: 0; border: 1px solid var(--maia-border); border-radius: 10px; background: var(--maia-canvas); cursor: pointer; transition: background-color 140ms ease, border-color 140ms ease; }
	.switch span { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--maia-muted); transition: left 140ms ease, background-color 140ms ease; }
	.switch[aria-checked='true'] { background: var(--maia-accent); border-color: var(--maia-accent); }
	.switch[aria-checked='true'] span { left: 18px; background: #fff; }
	.switch:focus-visible { outline: 2px solid var(--maia-accent); outline-offset: 2px; }
	.standing { font-variant-numeric: tabular-nums; white-space: nowrap; }
	.why { border-top: 1px solid var(--maia-border); }
	.why summary { cursor: pointer; }
	.why p { margin: 8px 0 0; max-width: 62ch; }
	.chosen { margin: -8px 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.pair > * { min-width: 0; }
	.save { display: flex; justify-content: flex-end; }
	.save .p-btn { min-width: 132px; transition: background-color 200ms ease, border-color 200ms ease, opacity 200ms ease; }
	.save .p-btn.done { background: var(--p-ok); border-color: var(--p-ok); opacity: 1; }
	.status { display: grid; grid-template-columns: 110px minmax(0, 1fr) auto; gap: 12px; align-items: center; }
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
	.with-help { display: inline-flex; align-items: center; gap: 8px; }
	.help { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1px solid var(--maia-muted); border-radius: 50%; font-size: 11px; font-weight: 600; line-height: 1; color: var(--maia-muted); }
	.help:hover { color: var(--maia-accent); border-color: var(--maia-accent); }
</style>
