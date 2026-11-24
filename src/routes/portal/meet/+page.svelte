<script lang="ts">
	import { page } from '$app/stores';
	import { bookMeeting, canMeet, db, me, pairingPool, peopleById, proposeTime, respondMeeting, runPairing } from '$lib/portal/store';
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
		return { ...round, pairs: meetings.length, booked: meetings.filter(m => m.status === 'confirmed').length };
	});
	$: lastRun = (kind: PairingKind) => $db.rounds.find(r => r.kind === kind)?.at;
	$: poolSize = (kind: PairingKind) => pairingPool($db, kind).length;
</script>

<svelte:head><title>One-on-ones · MAIA portal</title></svelte:head>

<div class="p-page" class:narrow={!canPair}>
	<div class="p-head">
		<div>
			<h1>One-on-ones</h1>
			<p class="p-muted">
				{person.role === 'fellow' ? 'Meet your facilitator outside the weekly session.' : 'Book time with anyone in MAIA, or get paired at random each round.'}
			</p>
		</div>
		{#if !booking && options.length}<button type="button" class="p-btn primary" on:click={() => (booking = true)}>Book a one-on-one</button>{/if}
	</div>

	<div class={canPair ? 'p-grid two' : ''}>
		<div class="p-stack">
			{#if booking}
				<form class="p-card" on:submit|preventDefault={book}>
					<header><h2>Book a one-on-one</h2></header>
					<div class="p-pad p-stack">
						<label class="p-field"><span>With</span>
							<select class="p-input" bind:value={form.withId} required>
								<option value="" disabled>Choose a person</option>
								{#each options as option (option.id)}<option value={option.id}>{option.name}</option>{/each}
							</select>
						</label>
						<div class="cols">
							<label class="p-field"><span>When</span><input class="p-input" type="datetime-local" bind:value={form.at} required /></label>
							<label class="p-field"><span>Where</span><input class="p-input" bind:value={form.place} placeholder="MAIA office" /></label>
						</div>
						<label class="p-field"><span>What you want to talk about (optional)</span><input class="p-input" bind:value={form.note} /></label>
						<div class="actions">
							<button type="button" class="p-btn" on:click={() => (booking = false)}>Cancel</button>
							<button type="submit" class="p-btn primary">Send request</button>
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
											{[meeting.at ? when(meeting.at) : 'No time yet', meeting.at && meeting.place, origin(meeting)].filter(Boolean).join(' · ')}
										</div>
										{#if meeting.note}<div class="p-small">“{meeting.note}”</div>{/if}
									</div>
									<div class="buttons">
										{#if meeting.status === 'proposed' && meeting.proposedBy !== person.id}
											<button type="button" class="p-btn small primary" on:click={() => respondMeeting(meeting.id, true)}>Accept</button>
										{/if}
										{#if meeting.status !== 'confirmed' || (meeting.at ?? '') >= nowIso}
											<button type="button" class="p-btn small" on:click={() => { editing = editing === meeting.id ? '' : meeting.id; slot = { at: '', place: meeting.place ?? '' }; }}>
												{meeting.at ? 'Change time' : 'Propose a time'}
											</button>
											<button type="button" class="p-btn small quiet" on:click={() => respondMeeting(meeting.id, false)}>
												{meeting.status === 'confirmed' ? 'Cancel' : 'Decline'}
											</button>
										{/if}
									</div>
								</div>
								{#if editing === meeting.id}
									<form class="slot" on:submit|preventDefault={() => suggest(meeting.id)}>
										<input class="p-input" type="datetime-local" bind:value={slot.at} required aria-label="New time" />
										<input class="p-input" bind:value={slot.place} placeholder="Where" aria-label="Where" />
										<button type="submit" class="p-btn primary">Send</button>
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

		{#if canPair}
			<div class="p-stack">
				<section class="p-card">
					<header><h2>Pairing rounds</h2></header>
					<ul class="p-list">
						{#each KINDS as kind}
							<li class="p-row">
								<div>
									<div>{PAIRINGS[kind]}</div>
									<div class="p-small p-muted">
										{poolSize(kind)} {kind === 'facilitators' ? 'fellows' : 'people'} · {lastRun(kind) ? `last run ${shortDay(lastRun(kind) ?? '')}` : 'never run'}
									</div>
								</div>
								<button type="button" class="p-btn small" on:click={() => runPairing(kind)}>Run round</button>
							</li>
						{/each}
					</ul>
					<p class="p-pad p-small p-muted note">
						Organizer and member rounds pair people at random and avoid pairs from earlier rounds. With an odd number, one person sits out. Facilitator rounds give every fellow a one-on-one with a facilitator of their cohort.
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
												{shortDay(round.at)} · run by {name(round.by).split(' ')[0]}{#if round.unpaired.length} · sat out: {round.unpaired.map(name).join(', ')}{/if}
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
			</div>
		{/if}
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
	.note { border-top: 1px solid var(--maia-border); margin: 0; }
	@media (max-width: 520px) {
		.slot { grid-template-columns: 1fr; margin-left: 0; }
		.cols { grid-template-columns: 1fr; }
	}
</style>
