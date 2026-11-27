<script lang="ts">
	import PageHelp from '$lib/portal/components/PageHelp.svelte';
	import Who from '$lib/portal/components/Who.svelte';
	import Select from '$lib/portal/components/Select.svelte';
	import { page } from '$app/stores';
	import PeopleTabs from '$lib/portal/components/PeopleTabs.svelte';
	import { assignBig, bookMeeting, canMeet, db, matchBigs, me, pairingPool, peopleById, proposeTime, respondMeeting, runPairing, setAvailability, setBigLittle, setPairUp } from '$lib/portal/store';
	import { DAYS, DAY_NAMES, PLACES, tableLabel, week, type Place } from '$lib/portal/pairing';
	import { PAIRINGS, can, type Meeting, type PairingKind } from '$lib/portal/model';
	import { shortDay, when } from '$lib/portal/format';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import RoleTag from '$lib/portal/components/RoleTag.svelte';

	const KINDS = Object.keys(PAIRINGS) as PairingKind[];
	const nowIso = new Date().toISOString();

	$: person = $me!;
	$: canPair = can(person.role, 'pairing');
	$: options = canMeet($db, person);

	// Booking form. /portal/meet/?with=<id> opens it for that person (the People page links here).
	let booking = false;
	let form = { withId: '', at: '', place: '', note: '' };
	let preset = '';
	$: wanted = $page.url.searchParams.get('with') ?? '';
	$: if (wanted && wanted !== preset && options.some(p => p.id === wanted)) {
		preset = wanted;
		form = { ...form, withId: wanted };
		booking = true;
	}
	function book() {
		bookMeeting(form.withId, new Date(form.at).toISOString(), form.place, form.note);
		form = { withId: '', at: '', place: '', note: '' };
		booking = false;
	}

	// Suggesting a time on an existing one-on-one.
	let editing = '';
	let slot = { at: '', place: '' };
	function suggest(id: string) {
		proposeTime(id, new Date(slot.at).toISOString(), slot.place);
		editing = '';
		slot = { at: '', place: '' };
	}

	$: mine = $db.meetings.filter(m => (m.a === person.id || m.b === person.id) && m.status !== 'declined');
	$: byTime = (a: Meeting, b: Meeting) => (a.at ?? '9').localeCompare(b.at ?? '9');
	$: groups = [
		{ title: 'Waiting on you', items: mine.filter(m => m.status === 'open' || (m.status === 'proposed' && m.proposedBy !== person.id)).sort(byTime) },
		{ title: 'Booked', items: mine.filter(m => m.status === 'confirmed' && (m.at ?? '') >= nowIso).sort(byTime) },
		{ title: 'Waiting on them', items: mine.filter(m => m.status === 'proposed' && m.proposedBy === person.id).sort(byTime) },
		{ title: 'Past', items: mine.filter(m => m.status === 'confirmed' && (m.at ?? '') < nowIso).sort(byTime).reverse() }
	].filter(group => group.items.length);

	$: roundOf = (m: Meeting) => $db.rounds.find(r => r.id === m.roundId);
	$: origin = (m: Meeting) => {
		const round = roundOf(m);
		if (round) return `${PAIRINGS[round.kind]}, ${shortDay(round.at)}`;
		return m.a === person.id ? 'You asked' : 'Asked you';
	};
	$: name = (id: string) => $peopleById.get(id)?.name ?? 'Someone';

	$: rounds = $db.rounds.map(round => {
		const meetings = $db.meetings.filter(m => m.roundId === round.id);
		return { ...round, pairs: round.tables?.length ?? meetings.length, booked: meetings.filter(m => m.status === 'confirmed').length };
	});
	// Big/Little: a longer-running pairing of someone newer with someone who has been around.
	// Who is whose Big is open to everyone; exec makes the matches.
	$: big = $peopleById.get(person.bigId ?? '');
	$: littles = $db.people.filter(p => p.bigId === person.id);
	$: waiting = $db.people.filter(p => p.wantsBig && !p.bigId).sort((a, b) => a.name.localeCompare(b.name));
	$: offers = $db.people.filter(p => p.canBig).sort((a, b) => a.name.localeCompare(b.name));
	$: families = $db.people
		.filter(p => $db.people.some(l => l.bigId === p.id))
		.map(p => ({ big: p, littles: $db.people.filter(l => l.bigId === p.id) }))
		.sort((a, b) => a.big.name.localeCompare(b.big.name));
	let bigProblem = '';
	const give = (littleId: string, bigId: unknown) => (bigProblem = assignBig(littleId, String(bigId)) ?? '');

	// Availability is edited on its own full page; here it is summed up by day and by place.
	$: slots = week(person.free);
	$: perDay = DAYS.map(day => ({ day, hours: [...slots.keys()].filter(slot => slot.startsWith(day)).length / 2 }));
	$: perPlace = (Object.keys(PLACES) as Place[]).map(place => ({ place, hours: [...slots.values()].filter(value => value === place).length / 2 })).filter(row => row.hours);
	$: dinner = $db.rounds.find(r => r.kind === 'dinners');
	$: dinnerCount = $db.people.filter(p => p.dinners).length;

	// The weekly round: anyone can opt in, and who was paired with whom is open to everyone.
	$: weekly = $db.rounds.find(r => r.kind === 'weekly');
	$: pairs = weekly ? $db.meetings.filter(m => m.roundId === weekly.id) : [];
	$: optedIn = $db.people.filter(p => p.pairUp).length;
	$: lastRun = (kind: PairingKind) => $db.rounds.find(r => r.kind === kind)?.at;
	$: poolSize = (kind: PairingKind) => pairingPool($db, kind).length;
</script>

<svelte:head><title>Meetups | MAIA portal</title></svelte:head>

<div class="p-page">
	<div class="p-head">
		<div>
			<h1>{can($me?.role, 'directory') ? 'Community' : 'Meetups'}<PageHelp /></h1>
		</div>
		{#if !booking && options.length}<button title="Ask someone to meet, with a time and place" type="button" class="p-btn primary" on:click={() => (booking = true)}>Book a one-on-one</button>{/if}
	</div>

	<PeopleTabs />

	<section class="p-card when">
		<header><h2>When you can meet</h2><a title="Mark when you are usually free, so pairings and dinners can be scheduled" class="p-btn small" class:primary={!slots.size} href="/portal/meet/availability/">{slots.size ? 'Edit' : 'Set your times'}</a></header>
		{#if slots.size}
		<div class="p-pad p-stack">
			{#if slots.size}
				<div class="days">
					{#each perDay as row}
						<div class:none={!row.hours}><span>{DAY_NAMES[row.day]}</span><strong class="p-num">{row.hours || ''}</strong></div>
					{/each}
				</div>
				<p class="p-small p-muted">{slots.size / 2} hours a week: {perPlace.map(row => `${row.hours} h ${PLACES[row.place].toLowerCase()}`).join(', ')}.</p>
			{:else}
			{/if}
		</div>
		{/if}
	</section>

	<!-- Everything else as cards side by side: your one-on-ones, dinners, Big and Little, weekly pairs. -->
	<div class="meet">
		<div class="p-stack">
			{#if booking}
				<form class="p-card" on:submit|preventDefault={book}>
					<header><h2>Book a one-on-one</h2></header>
					<div class="p-pad p-stack">
						<label class="p-field"><span>With</span>
							<Select bind:value={form.withId} searchable label="With" placeholder="Choose a person" options={options.map(option => ({ value: option.id, label: option.name }))} />
						</label>
						<div class="cols">
							<label class="p-field"><span>When</span><input class="p-input" type="datetime-local" bind:value={form.at} required /></label>
							<label class="p-field"><span>Where</span><input class="p-input" bind:value={form.place} /></label>
						</div>
						<label class="p-field"><span>What you want to talk about (optional)</span><input class="p-input" bind:value={form.note} /></label>
						<div class="actions">
							<button title="Close without sending a request" type="button" class="p-btn" on:click={() => (booking = false)}>Cancel</button>
							<button title="Send the one-on-one request to this person" type="submit" class="p-btn primary" disabled={!form.withId}>Send request</button>
						</div>
					</div>
				</form>
			{/if}

			{#each groups as group (group.title)}
				<section class="p-card">
					<header><h2>{group.title}</h2><span class="p-small p-muted">{group.items.length}</span></header>
					<ul class="p-list">
						{#each group.items as meeting (meeting.id)}
							{@const other = $peopleById.get(meeting.a === person.id ? meeting.b : meeting.a)}
							<li>
								<div class="meeting">
									<Avatar name={other?.name ?? '?'} />
									<div class="body">
										<div><strong>{other?.name}</strong> {#if other}<RoleTag role={other.role} />{/if}</div>
										<div class="p-small p-muted">
											{[meeting.at ? when(meeting.at) : 'No time yet', meeting.at && meeting.place, origin(meeting)].filter(Boolean).join(', ')}
										</div>
										{#if meeting.note}<div class="p-small">“{meeting.note}”</div>{/if}
									</div>
									<div class="buttons">
										{#if meeting.status === 'proposed' && meeting.proposedBy !== person.id}
											<button title="Confirm this time and place" type="button" class="p-btn small primary" on:click={() => respondMeeting(meeting.id, true)}>Accept</button>
										{/if}
										{#if meeting.status !== 'confirmed' || (meeting.at ?? '') >= nowIso}
											<button title="Propose a time and place, or change the one proposed" type="button" class="p-btn small" on:click={() => { editing = editing === meeting.id ? '' : meeting.id; slot = { at: '', place: meeting.place ?? '' }; }}>
												{meeting.at ? 'Change time' : 'Propose a time'}
											</button>
											<button title="Turn this one-on-one down, or cancel it if it was confirmed" type="button" class="p-btn small quiet" on:click={() => respondMeeting(meeting.id, false)}>
												{meeting.status === 'confirmed' ? 'Cancel' : 'Decline'}
											</button>
										{/if}
									</div>
								</div>
								{#if editing === meeting.id}
									<form class="slot" on:submit|preventDefault={() => suggest(meeting.id)}>
										<input class="p-input" type="datetime-local" bind:value={slot.at} required aria-label="New time" />
										<input class="p-input" bind:value={slot.place} placeholder="Where" aria-label="Where" />
										<button title="Send the new time and place" type="submit" class="p-btn primary">Send</button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{:else}
				<p class="p-card p-empty">No one-on-ones yet.</p>
			{/each}
		</div>

		<div class="p-stack">
			<section class="p-card">
				<header><h2>Group dinners</h2><span class="p-small p-muted">{dinnerCount} interested</span></header>
				<div class="p-pad optin">
					<div>
						<strong>{person.dinners ? 'You are on the list.' : 'Would you come to a group dinner?'}</strong>
					</div>
					<button title="Say whether to count you in for group dinners" type="button" class="p-btn" class:primary={!person.dinners} aria-pressed={!!person.dinners} on:click={() => setAvailability({ dinners: !person.dinners })}>
						{person.dinners ? 'Leave list' : 'Join list'}
					</button>
				</div>
				{#if dinner?.tables?.length}
					<p class="round p-small p-muted">Tables from {shortDay(dinner.at)}</p>
					<ul class="p-list">
						{#each dinner.tables as table}
							<li class:mine={table.ids.includes(person.id)}>
								<div class="p-small p-muted">{tableLabel(table.block)}, {table.ids.length} people</div>
								<div>{table.ids.map(name).join(', ')}</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="p-card">
				<header><h2>Big and Little</h2><span class="p-small p-muted">{families.length} {families.length === 1 ? 'family' : 'families'}</span></header>
				<ul class="p-list">
					<li class="bl">
						<span class="p-small p-muted">Your Big</span>
						{#if big}
							<span class="half"><Avatar name={big.name} small /><span><Who id={big.id} /></span></span>
							<a title="Open the one-on-one form with this person chosen" class="p-btn small" href="/portal/meet/?with={big.id}">Book time</a>
						{:else}
							<span class="p-muted">{person.wantsBig ? 'Asked for. Exec will match you.' : 'None yet'}</span>
							<button title="Ask to be matched with a more experienced member, or take the request back" type="button" class="p-btn small" class:primary={!person.wantsBig} aria-pressed={!!person.wantsBig} on:click={() => setBigLittle({ wantsBig: !person.wantsBig, canBig: person.canBig })}>
								{person.wantsBig ? 'Withdraw' : 'Request a Big'}
							</button>
						{/if}
					</li>
					{#each littles as little (little.id)}
						<li class="bl">
							<span class="p-small p-muted">Your Little</span>
							<span class="half"><Avatar name={little.name} small /><span><Who id={little.id} /></span></span>
							<a title="Open the one-on-one form with this person chosen" class="p-btn small" href="/portal/meet/?with={little.id}">Book time</a>
						</li>
					{/each}
					{#if person.role !== 'fellow'}
						<li class="bl">
							<span class="p-small p-muted">Littles</span>
							<span class="p-muted">{person.canBig ? 'You are open to taking a Little.' : littles.length ? 'Not taking more.' : 'You have none.'}</span>
							<button title="Offer to mentor a newer member, or take the offer back" type="button" class="p-btn small" aria-pressed={!!person.canBig} on:click={() => setBigLittle({ wantsBig: person.wantsBig, canBig: !person.canBig })}>
								{person.canBig ? 'Stop offering' : 'Offer to be a Big'}
							</button>
						</li>
					{/if}
				</ul>

				{#if canPair}
					<div class="match">
						<div class="p-row">
							<strong>{waiting.length} waiting for a Big, {offers.length} offering</strong>
							<button title="Pair each person waiting for a Big with someone who offered to be one" type="button" class="p-btn small" disabled={!waiting.length} on:click={() => (bigProblem = matchBigs() ?? '')}>Match everyone waiting</button>
						</div>
						{#if bigProblem}<p class="p-error" role="alert">{bigProblem}</p>{/if}
						{#each waiting as little (little.id)}
							<div class="p-row">
								<span>{little.name}</span>
								<Select small searchable value="" placeholder="Choose a Big" label="Big for {little.name}" options={offers.filter(o => o.id !== little.id).map(o => ({ value: o.id, label: o.name }))} on:change={event => give(little.id, event.detail)} />
							</div>
						{/each}
					</div>
				{/if}

				{#if families.length}
					<p class="round p-small p-muted">Families</p>
					<ul class="p-list pairs families">
						{#each families as family (family.big.id)}
							<li>
								<span class="half"><Avatar name={family.big.name} small /><span>{family.big.name}</span></span>
								<span class="p-muted">Big of</span>
								<span class="littles">{family.littles.map(l => l.name).join(', ')}</span>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="p-card">
				<header><h2>Weekly pairs</h2><span class="p-small p-muted">{optedIn} opted in</span></header>
				<div class="p-pad optin">
					<div>
						<strong>{person.pairUp ? 'You are in.' : 'Get paired with someone new each week'}</strong>
						<p class="p-small p-muted">{person.pairUp ? 'You will be matched in the next round. Pairs are posted here for everyone to see.' : 'Pairs are posted here for everyone to see.'}</p>
					</div>
					<button title={person.pairUp ? 'Stop being paired each week' : 'Get paired with another member each week'} type="button" class="p-btn" class:primary={!person.pairUp} aria-pressed={!!person.pairUp} on:click={() => setPairUp(!person.pairUp)}>
						{person.pairUp ? 'Opt out' : 'Opt in'}
					</button>
				</div>
				{#if weekly}
					<p class="round p-small p-muted">Round of {shortDay(weekly.at)}, {pairs.length} pairs</p>
					<ul class="p-list pairs">
						{#each pairs as pair (pair.id)}
							<li class:mine={pair.a === person.id || pair.b === person.id}>
								<span class="half"><Avatar name={name(pair.a)} small /><span><Who id={pair.a} /></span></span>
								<span class="p-muted">and</span>
								<span class="half"><Avatar name={name(pair.b)} small /><span><Who id={pair.b} /></span></span>
							</li>
						{/each}
						{#if weekly.unpaired.length}<li class="p-small p-muted">Sitting out this round: {weekly.unpaired.map(name).join(', ')}</li>{/if}
					</ul>
				{:else}
					<p class="round p-small p-muted">No round has been run yet.</p>
				{/if}
			</section>

			{#if canPair}
				<section class="p-card">
					<header><h2>Pairing rounds</h2></header>
					<ul class="p-list">
						{#each KINDS as kind}
							<li class="p-row">
								<div>
									<div>{PAIRINGS[kind]}</div>
									<div class="p-small p-muted">
										{poolSize(kind)} {kind === 'facilitators' ? 'fellows' : kind === 'weekly' ? 'opted in' : kind === 'dinners' ? 'interested' : 'people'}, {lastRun(kind) ? `last run ${shortDay(lastRun(kind) ?? '')}` : 'never run'}
									</div>
								</div>
								<button title="Pair people up for this round now and tell them who they got" type="button" class="p-btn small" on:click={() => runPairing(kind)}>Run round</button>
							</li>
						{/each}
					</ul>
					<p class="p-pad p-small p-muted note">
						The weekly pairing and the dinner tables run by themselves once a week, on the first visit of the week; an exec can also run one now. The weekly round pairs everyone who opted in by shared free time and place, and its pairs are public. A dinner round seats everyone interested at tables on an evening they share. Organizer and member rounds pair people at random and avoid pairs from earlier rounds. With an odd number, one person sits out. Facilitator rounds give every fellow a one-on-one with a facilitator of their cohort.
					</p>
				</section>

				<section class="p-card">
					<header><h2>History</h2></header>
					<div class="p-table-wrap">
						<table class="p-table">
							<thead><tr><th>Round</th><th>Pairs</th><th>Booked</th></tr></thead>
							<tbody>
								{#each rounds as round (round.id)}
									<tr>
										<td>
											{PAIRINGS[round.kind]}
											<div class="p-small p-muted">
												{shortDay(round.at)}, {round.by === 'auto' ? 'automatic' : `run by ${name(round.by).split(' ')[0]}`}{#if round.unpaired.length}, sat out: {round.unpaired.map(name).join(', ')}{/if}
											</div>
										</td>
										<td class="p-num">{round.pairs}</td>
										<td class="p-num">{round.booked}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			{/if}
		</div>
	</div>
</div>

<style>
	.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
	.actions { display: flex; justify-content: flex-end; gap: 8px; }
	.meeting { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px 12px; align-items: start; }
	.body strong { font-weight: 600; }
	.buttons { grid-column: 2; display: flex; flex-wrap: wrap; gap: 6px; }
	.buttons:empty { display: none; }
	.slot { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; margin: 10px 0 2px 40px; }
	.bl { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 12px; }
	.match { display: flex; flex-direction: column; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--maia-border); }
	.match strong { font-weight: 600; font-size: 14px; }
	.families li { grid-template-columns: minmax(0, 0.8fr) auto minmax(0, 1.2fr); }
	.littles { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
	.days div { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 0; border: 1px solid var(--maia-border); border-radius: 6px; }
	.days span { font-size: 12px; color: var(--maia-muted); }
	.days strong { font-weight: 600; min-height: 22px; }
	.days .none { opacity: 0.45; }
	li.mine { background: color-mix(in srgb, var(--maia-accent) 9%, transparent); }
	.optin { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
	.optin strong { font-weight: 600; }
	.optin p { margin: 2px 0 0; }
	.round { margin: 0; padding: 8px 16px; border-top: 1px solid var(--maia-border); border-bottom: 1px solid var(--maia-border); }
	.pairs { max-height: 360px; overflow-y: auto; }
	.pairs li { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; padding-top: 8px; padding-bottom: 8px; font-size: 14px; }
	.pairs li.mine { background: color-mix(in srgb, var(--maia-accent) 9%, transparent); }
	.pairs i { font-size: 11px; color: var(--maia-muted); }
	.half { display: flex; align-items: center; gap: 8px; min-width: 0; }
	.half span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.half:last-child { justify-content: flex-end; }
	.note { border-top: 1px solid var(--maia-border); margin: 0; }
	@media (max-width: 520px) {
		.slot { grid-template-columns: 1fr; margin-left: 0; }
		.cols { grid-template-columns: 1fr; }
	}
	.when { margin-bottom: 20px; }
	.meet { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 20px; align-items: start; }
	.meet > .p-stack { display: contents; }
</style>
