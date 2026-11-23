<script lang="ts">
	import { cohortSize, db, peopleById, reviewMembership, reviewSwitch } from '$lib/portal/store';
	import { shortDay } from '$lib/portal/format';

	let errors: Record<string, string> = {};
	$: switches = [...$db.switches].sort((a, b) => Number(a.status !== 'pending') - Number(b.status !== 'pending') || b.at.localeCompare(a.at));
	$: membership = [...$db.membership].sort((a, b) => Number(a.status !== 'pending') - Number(b.status !== 'pending') || b.at.localeCompare(a.at));
	$: seats = (id: string) => {
		const cohort = $db.cohorts.find(c => c.id === id);
		return cohort ? `${cohortSize($db, id)}/${cohort.capacity}` : '';
	};
	function review(id: string, approve: boolean) {
		const problem = reviewSwitch(id, approve);
		errors = { ...errors, [id]: problem ?? '' };
	}
	const STATUS = { pending: 'Pending', approved: 'Approved', declined: 'Declined' } as const;
</script>

<div class="p-stack">
	<section class="p-card">
		<header><h2>Cohort switches and makeups</h2></header>
		<ul class="p-list">
			{#each switches as request (request.id)}
				{@const person = $peopleById.get(request.personId)}
				<li>
					<div class="p-row">
						<div>
							<strong>{person?.name}</strong>
							{request.kind === 'makeup' ? `· week ${request.week} makeup` : '· permanent switch'}
							<span class="p-num">{request.from} → {request.to}</span>
							<div class="p-small p-muted">“{request.reason}” · {shortDay(request.at)} · {request.to} has {seats(request.to)} seats filled</div>
							{#if errors[request.id]}<div class="p-error" role="alert">{errors[request.id]}</div>{/if}
						</div>
						{#if request.status === 'pending'}
							<div class="buttons">
								<button type="button" class="p-btn small primary" on:click={() => review(request.id, true)}>Approve</button>
								<button type="button" class="p-btn small" on:click={() => review(request.id, false)}>Decline</button>
							</div>
						{:else}
							<span class="p-small" class:p-ok={request.status === 'approved'} class:p-bad={request.status === 'declined'}>
								{STATUS[request.status]}{#if request.reviewedBy} by {$peopleById.get(request.reviewedBy)?.name.split(' ')[0]}{/if}
							</span>
						{/if}
					</div>
				</li>
			{:else}
				<li class="p-muted">No requests.</li>
			{/each}
		</ul>
	</section>

	<section class="p-card">
		<header><h2>Membership applications</h2><span class="p-small p-muted">Approving makes a fellow a member</span></header>
		<ul class="p-list">
			{#each membership as application (application.id)}
				{@const person = $peopleById.get(application.personId)}
				<li class="p-row">
					<div>
						<strong>{person?.name}</strong> <span class="p-small p-muted">{person?.year} · {person?.course} · {shortDay(application.at)}</span>
						<div class="p-small">{application.why}</div>
					</div>
					{#if application.status === 'pending'}
						<div class="buttons">
							<button type="button" class="p-btn small primary" on:click={() => reviewMembership(application.id, true)}>Approve</button>
							<button type="button" class="p-btn small" on:click={() => reviewMembership(application.id, false)}>Decline</button>
						</div>
					{:else}
						<span class="p-small" class:p-ok={application.status === 'approved'} class:p-bad={application.status === 'declined'}>{STATUS[application.status]}</span>
					{/if}
				</li>
			{:else}
				<li class="p-muted">No applications.</li>
			{/each}
		</ul>
	</section>
</div>

<style>
	strong { font-weight: 600; }
	.buttons { display: flex; gap: 6px; flex: none; }
</style>
