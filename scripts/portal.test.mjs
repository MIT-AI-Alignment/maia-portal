import assert from 'node:assert/strict';
import test from 'node:test';
import { brier, leaderboard, median, runningMean, scored } from '../src/lib/portal/brier.ts';

const questions = [
	{ id: 'a', outcome: true, resolvedAt: '2026-10-02' },
	{ id: 'b', outcome: false, resolvedAt: '2026-10-01' },
	{ id: 'open' }
];
const forecasts = [
	{ questionId: 'a', personId: 'x', p: 0.9 },
	{ questionId: 'b', personId: 'x', p: 0.2 },
	{ questionId: 'open', personId: 'x', p: 0.7 },
	{ questionId: 'a', personId: 'y', p: 0.5 },
	{ questionId: 'b', personId: 'y', p: 0.5 }
];

test('Brier score is squared error against the outcome', () => {
	assert.equal(brier(1, true), 0);
	assert.equal(brier(0.5, true), 0.25);
	assert.equal(brier(0.5, false), 0.25);
	assert.equal(brier(1, false), 1);
});

test('only resolved questions are scored, oldest resolution first', () => {
	const items = scored('x', questions, forecasts);
	assert.deepEqual(items.map(item => item.question.id), ['b', 'a']);
	assert.ok(Math.abs(items[0].score - 0.04) < 1e-12);
	assert.ok(Math.abs(items[1].score - 0.01) < 1e-12);
	const running = runningMean(items);
	assert.ok(Math.abs(running[1].value - 0.025) < 1e-12);
});

test('leaderboard ranks lower scores first and applies the minimum', () => {
	assert.deepEqual(leaderboard(['y', 'x'], questions, forecasts, 2).map(row => row.personId), ['x', 'y']);
	assert.deepEqual(leaderboard(['y', 'x'], questions, forecasts, 3), []);
});

test('median handles even, odd and empty lists', () => {
	assert.equal(median([0.2, 0.8, 0.4]), 0.4);
	assert.equal(median([0.2, 0.4]), 0.30000000000000004);
	assert.equal(median([]), undefined);
});

import { currentWeek, directsAisf, notifiedBy, termOver, weekRange } from '../src/lib/portal/model.ts';

test('fellowship weeks run Wednesday to Tuesday across the November clock change', () => {
	assert.equal(weekRange(1).start.toISOString().slice(0, 10), '2026-09-30');
	assert.equal(weekRange(6).start.toISOString().slice(0, 10), '2026-11-04');
	assert.equal(weekRange(8).end.toISOString().slice(0, 10), '2026-11-24');
	assert.equal(currentWeek(new Date('2026-11-04T04:30:00Z')), 5); // 11:30 pm Eastern on Nov 3
	assert.equal(currentWeek(new Date('2026-11-04T05:30:00Z')), 6);
	assert.equal(termOver(new Date('2026-11-24T23:00:00-05:00')), false);
	assert.equal(termOver(new Date('2026-11-25T01:00:00-05:00')), true);
});

test('pairing covers everyone once and avoids repeat pairs when it can', async () => {
	const { pairUp, pairFellows } = await import('../src/lib/portal/pairing.ts');
	const ids = ['a', 'b', 'c', 'd', 'e'];
	let seed = 7;
	const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
	for (let run = 0; run < 50; run++) {
		const { pairs, unpaired } = pairUp(ids, [], random);
		assert.equal(pairs.length, 2);
		assert.equal(unpaired.length, 1);
		assert.deepEqual([...pairs.flat(), ...unpaired].sort(), ids);
	}
	for (let run = 0; run < 50; run++) {
		const { pairs } = pairUp(['a', 'b', 'c', 'd'], [['a', 'b'], ['c', 'd']], random);
		assert.ok(pairs.every(pair => pair.slice().sort().join('') !== 'ab' && pair.slice().sort().join('') !== 'cd'));
	}
	assert.deepEqual(
		pairFellows([{ id: 'G', facilitatorIds: ['x', 'y'] }], [{ id: 'f1', cohortId: 'G' }, { id: 'f2', cohortId: 'G' }, { id: 'f3', cohortId: 'G' }, { id: 'z', cohortId: 'U' }]),
		[['x', 'f1'], ['y', 'f2'], ['x', 'f3']]
	);
});

// --- Actions and what each role is sent ------------------------------------------

const { ACTIONS, canMeet, ids } = await import('../src/lib/portal/actions.ts');
const { view } = await import('../src/lib/server/portal/view.ts');
const { seed } = await import('../src/lib/portal/seed.ts');

const world = seed();
// An organizer here is a plain one: not a lead of the AISF projects, which brings the fellowship's permissions.
const as = role => world.people.find(p => p.role === role && !(role === 'organizer' && directsAisf(world, p)));
// Each action gets its own id prefix, as each request from a browser does.
let calls = 0;
const ctx = (me, d = world) => ({ d, me, uid: ids(`test${String(calls++).padStart(4, '0')}`), now: () => '2026-11-24T12:00:00.000Z' });

test('actions refuse people without the permission', () => {
	const fellow = as('fellow');
	const member = as('member');
	const organizer = as('organizer');
	assert.equal(ACTIONS.setRole(ctx(organizer), fellow.id, 'exec'), undefined);
	assert.equal(ACTIONS.setRole(ctx(fellow), fellow.id, 'exec'), undefined);
	assert.equal(ACTIONS.setCard(ctx(organizer), organizer.id, 'active'), undefined);
	assert.equal(ACTIONS.setDecision(ctx(organizer), world.applications[0].id, 'Accept'), undefined);
	assert.equal(ACTIONS.setRegister(ctx(member), fellow.id, 1, 'present'), undefined);
	assert.equal(ACTIONS.runPairing(ctx(organizer), 'members'), undefined);
	assert.equal(ACTIONS.addPost(ctx(fellow), 'Title', 'Body'), undefined);
	assert.equal(ACTIONS.proposeProject(ctx(fellow), { name: 'Project', summary: 'Why' }), undefined);
	assert.equal(ACTIONS.resolveQuestion(ctx(member), world.questions.at(-1).id, true), undefined);
	// The same calls go through for someone allowed to make them.
	assert.equal(ACTIONS.setRole(ctx(as('exec')), member.id, 'organizer').people.find(p => p.id === member.id).role, 'organizer');
});

test('actions reject malformed input instead of storing it', () => {
	const member = as('member');
	const comment = world.comments[0];
	assert.equal(ACTIONS.vote(ctx(member), comment.id, 50), undefined);
	assert.equal(ACTIONS.react(ctx(member), comment.id, '__proto__'), undefined);
	assert.equal(ACTIONS.setRole(ctx(as('exec')), member.id, 'owner'), undefined);
	assert.equal(ACTIONS.addComment(ctx(member), 'no-such-post', 'Hello'), undefined);
	const posted = ACTIONS.addPost(ctx(member), 'Title', 'Body', 'javascript:alert(1)');
	assert.equal(posted.posts[0].source, undefined);
	// A weekly form is always filed under the fellow's own cohort.
	const fellow = as('fellow');
	const filed = ACTIONS.submitWeeklyForm(ctx(fellow), { week: 8, cohortId: 'someone-elses', session: 5, readings: 5, facilitation: 5, takeaway: 'x', improve: '' });
	assert.equal(filed.forms.at(-1).cohortId, fellow.cohortId);
	assert.equal(ACTIONS.submitWeeklyForm(ctx(fellow), { week: 8, session: 99, readings: 5, facilitation: 5, takeaway: '', improve: '' }), undefined);
});

test('a fellow is not sent what only organizers and execs may see', () => {
	const fellow = as('fellow');
	const seen = view(world, fellow);
	assert.equal(seen.applications.length, 0);
	assert.ok(seen.forms.every(f => f.personId === fellow.id));
	assert.ok(seen.register.every(r => r.personId === fellow.id));
	assert.ok(seen.switches.every(s => s.personId === fellow.id));
	assert.ok(seen.meetings.every(m => m.a === fellow.id || m.b === fellow.id));
	assert.ok(seen.events.every(e => e.audience !== 'members' && e.audience !== 'organizers'));
	assert.ok(seen.people.every(p => p.id === fellow.id || p.card === undefined));
	const facilitators = world.cohorts.find(c => c.id === fellow.cohortId).facilitatorIds;
	assert.ok(seen.people.every(p => p.id === fellow.id || facilitators.includes(p.id) || p.email === ''));
});

test('organizers read forms only from the cohorts they facilitate; execs get everything', () => {
	const organizer = as('organizer');
	const theirs = new Set(world.cohorts.filter(c => c.facilitatorIds.includes(organizer.id)).map(c => c.id));
	const seen = view(world, organizer);
	assert.equal(seen.forms.length, world.forms.length);
	assert.ok(seen.forms.every(f => f.personId === organizer.id || theirs.has(f.cohortId) || (f.takeaway === '' && f.improve === '')));
	assert.equal(seen.applications.length, 0);
	assert.ok(seen.people.every(p => p.id === organizer.id || p.card === undefined));
	assert.ok(seen.switches.every(s => s.personId === organizer.id || (s.kind === 'makeup' && s.status === 'approved' && s.reason === '')));
	assert.deepEqual(view(world, as('exec')).applications, world.applications);
});

test('leads of the AISF projects get the fellowship permissions without being exec; a title alone does not', () => {
	const organizer = as('member');
	const titled = { ...organizer, role: 'organizer', titles: ['Director of AISF'] };
	const withTitle = { ...world, people: world.people.map(p => (p.id === titled.id ? titled : p)) };
	const director = { ...organizer, role: 'organizer' };
	const withDirector = {
		...world, people: world.people.map(p => (p.id === director.id ? director : p)),
		projects: world.projects.map(p => (p.tool === 'aisf' ? { ...p, leadIds: [...p.leadIds, director.id] } : p))
	};
	const application = world.applications[0];
	assert.equal(ACTIONS.setDecision(ctx(organizer), application.id, 'Accept'), undefined);
	assert.equal(ACTIONS.setDecision(ctx(titled, withTitle), application.id, 'Accept'), undefined);
	assert.equal(ACTIONS.setDecision(ctx(director, withDirector), application.id, 'Accept').applications[0].decision, 'Accept');
	assert.equal(view(withDirector, director).applications.length, world.applications.length);
	// It does not reach exec-only things.
	assert.equal(ACTIONS.setRole(ctx(director, withDirector), organizer.id, 'exec'), undefined);
});

import { RANKED, fits, ownFellows, places, standings, steps, toRank } from '../src/lib/portal/ranking.ts';

// Every quality ranked by one facilitator, with `firstId` at the front each time.
function rankAll(d, me, firstId) {
	const ids = ownFellows(d, me.id).map(p => p.id).sort((a, b) => Number(b === firstId) - Number(a === firstId));
	const size = places(ids.length);
	const given = standings(ids, { 50: ids.slice(0, size[50]), 25: ids.slice(0, size[25]), 10: ids.slice(0, size[10]) });
	return RANKED.reduce((now, axis) => ACTIONS.rankFellows(ctx(me, now), axis, given), d);
}
const topOf = (d, me) => { const n = places(ownFellows(d, me.id).length); const top = n[10] ? 10 : n[25] ? 25 : 50; return Object.fromEntries(RANKED.map(axis => [axis, top])); };

test('ranking fellows: each group holds its share, one inside the other', () => {
	assert.deepEqual([46, 13, 4, 1].map(places), [{ 50: 23, 25: 12, 10: 5 }, { 50: 7, 25: 3, 10: 1 }, { 50: 2, 25: 1, 10: 0 }, { 50: 1, 25: 0, 10: 0 }]);
	assert.deepEqual([46, 4, 5, 1].map(steps), [[50, 25, 10], [50, 25], [50, 25], [50]], 'a group that holds nobody, or the same people, is not asked');
	const five = ['a', 'b', 'c', 'd', 'e'];
	const given = standings(five, { 50: ['a', 'b', 'c'], 25: ['a'] });
	assert.deepEqual(given, { a: 10, b: 50, c: 50, d: 100, e: 100 });
	assert.equal(fits(five, given), true);
	assert.equal(fits(five, { ...given, b: 10 }), false, 'too many in the top 10%');
	assert.equal(fits(five, { ...given, c: 100 }), false, 'too few in the top half');
	assert.equal(fits(five, { ...given, z: 100 }), false, 'someone who is not theirs');
	assert.equal(fits(five, { ...given, e: 30 }), false, 'not a standing');
});

test('ranking fellows: a ranking corrects feedback already given, and only its facilitator is sent it', () => {
	const application = world.membership[0];
	const applicant = world.people.find(p => p.id === application.personId);
	const me = world.people.find(p => p.id === world.cohorts.find(c => c.id === applicant.cohortId).facilitatorIds[0]);
	const old = { by: me.id, ratings: { interest: 100 }, note: 'Kind', at: '2026-12-01', table: true };
	const given = (status) => ({ ...world, membership: [{ ...application, status, context: [old] }] });
	assert.equal(toRank(world, me.id).length, 3);
	const ranked = rankAll(given('pending'), me, applicant.id);
	assert.deepEqual(ranked.membership[0].context, [{ by: me.id, ratings: topOf(ranked, me), note: 'Kind', at: '2026-12-01' }], 'now the portal’s own, so the table follows it');
	assert.deepEqual(rankAll(given('approved'), me, applicant.id).membership[0].context, [old], 'a decided application is left alone');
	assert.deepEqual(toRank(ranked, me.id), []);
	assert.equal(ranked.rankings.length, 1);
	assert.equal(view(ranked, me).rankings.length, 1);
	for (const other of ranked.people.filter(p => p.id !== me.id)) assert.equal(view(ranked, other).rankings.length, 0);
	assert.equal(ACTIONS.rankFellows(ctx(applicant, world), 'interest', {}), undefined, 'nobody to rank');
	assert.equal(typeof ACTIONS.rankFellows(ctx(me, world), 'interest', { [applicant.id]: 10 }), 'string');
	// Someone who has since come to a first session is still to be placed.
	const late = { ...ranked, people: [...ranked.people, { ...applicant, id: 'late' }], register: [...ranked.register, { personId: 'late', week: 8, status: 'present', by: me.id }] };
	assert.equal(toRank(late, me.id).length, 3);
});

test('exec scores on a fellow go with the review, and leave the decision to the overall rating', () => {
	const exec = as('exec');
	const id = world.membership[0].id;
	const weigh = (d, ...args) => ACTIONS.weighIn(ctx(exec, d), id, ...args);
	const one = weigh(world, 'Accept', 'Good', { technical: 5, engagement: 3, thoughtfulness: 9, made_up: 2 });
	assert.deepEqual(one.membership[0].reviews.find(r => r.by === exec.id).scores, { technical: 5, engagement: 3 });
	assert.deepEqual(weigh(one, 'Reject', 'No').membership[0].reviews.find(r => r.by === exec.id).scores, { technical: 5, engagement: 3 }, 'kept when none are sent');
	assert.equal(one.membership[0].airtable?.final, weigh(world, 'Accept', 'Good').membership[0].airtable?.final);
});

test('membership applications: exec review, facilitators give context on their own fellows and never see reviews', () => {
	const application = world.membership[0];
	const applicant = world.people.find(p => p.id === application.personId);
	const cohort = world.cohorts.find(c => c.id === applicant.cohortId);
	// A facilitator who is not exec, made one here if the example cohort has none.
	const organizer = as('organizer');
	const d = { ...world, cohorts: world.cohorts.map(c => (c.id === cohort.id ? { ...c, facilitatorIds: [organizer.id] } : c)) };
	const other = d.people.find(p => p.role === 'organizer' && p.id !== organizer.id);
	const exec = as('exec');
	assert.equal(ACTIONS.weighIn(ctx(organizer, d), application.id, 'Accept'), undefined, 'a facilitator does not vote');
	assert.equal(ACTIONS.weighIn(ctx(exec, d), application.id, 'Maybe'), undefined);
	assert.equal(ACTIONS.weighIn(ctx(exec, d), application.id, 'Weak accept'), undefined, 'an option no longer on offer');
	assert.equal(ACTIONS.weighIn(ctx(exec, d), application.id, 'Defer'), undefined, 'an option no longer on offer');
	const reviewed = ACTIONS.weighIn(ctx(exec, d), application.id, 'Indifferent', 'Engaged all term');
	assert.deepEqual(reviewed.membership[0].reviews.map(r => [r.by, r.stance, r.pending]), [[exec.id, 'Indifferent', true]]);
	const back = ACTIONS.weighIn(ctx(exec, reviewed), application.id, '', 'Engaged all term').membership[0];
	assert.deepEqual([back.reviews, back.airtable.withdrawn], [[], [{ by: exec.id, note: 'Engaged all term', pending: true }]], 'taken back, the comment kept');
	assert.equal(ACTIONS.weighIn(ctx(exec, d), application.id, ''), undefined, 'nothing to take back');
	const both = { ...d, membership: d.membership.map(m => (m.id === application.id ? { ...m, reviews: [{ by: 'x', stance: 'Accept', at: '2026-12-01' }] } : m)) };
	const accepted = ACTIONS.weighIn(ctx(exec, both), application.id, 'Accept');
	const undone = ACTIONS.weighIn(ctx(exec, accepted), application.id, '');
	assert.deepEqual([accepted, undone].map(w => w.membership[0].airtable.final), ['Accept', undefined], 'the decision follows');
	assert.equal(ACTIONS.giveContext(ctx(other, reviewed), application.id, 'x'), undefined, 'only their own facilitators');
	assert.equal(ACTIONS.giveContext(ctx(organizer, reviewed), application.id, 'Always prepared'), 'Rank your fellows first');
	const ranked = rankAll(reviewed, organizer, applicant.id);
	const after = ACTIONS.giveContext(ctx(organizer, ranked), application.id, 'Always prepared');
	assert.deepEqual(after.membership[0].context.map(c => [c.by, c.ratings, c.note]), [[organizer.id, topOf(ranked, organizer), 'Always prepared']]);
	const seen = view(after, organizer).membership;
	assert.equal(seen.length, 1);
	assert.deepEqual(seen[0].reviews, [], 'no exec reviews, and not who said what');
	assert.equal(seen[0].airtable, undefined);
	assert.equal(seen[0].status, application.status);
	assert.equal(seen[0].context.length, 1);
	assert.equal(view(after, other).membership.length, 0);
	assert.deepEqual(view(after, applicant).membership[0].reviews, []);
	assert.equal(view(after, applicant).membership[0].context, undefined);
	assert.equal(view(after, exec).membership[0].context.length, 1);
});

test('membership applications: only exec set the final decision, from the Decision column\'s options, and can clear it', () => {
	const application = world.membership[0];
	const organizer = as('organizer');
	const exec = as('exec');
	assert.equal(ACTIONS.decideMembership(ctx(organizer, world), application.id, 'Accept'), undefined, 'a facilitator does not decide');
	assert.equal(ACTIONS.decideMembership(ctx(exec, world), application.id, 'Maybe'), undefined, 'not an option of the column');
	assert.equal(ACTIONS.decideMembership(ctx(exec, world), application.id, 'No decision recorded'), undefined, 'clearing says that');
	const set = ACTIONS.decideMembership(ctx(exec, world), application.id, 'Accept');
	assert.deepEqual([set.membership[0].airtable.final, set.membership[0].airtable.finalPending, set.membership[0].status], ['Accept', true, application.status], 'no email, so the applicant still waits');
	const cleared = ACTIONS.decideMembership(ctx(exec, set), application.id, null);
	assert.deepEqual([cleared.membership[0].airtable.final, cleared.membership[0].airtable.finalPending], [undefined, true]);
});

test('membership applications: a review that conflicts sets the status to Discussing, and only exec can pick one', () => {
	const exec = as('exec');
	const base = { ...world, membership: [{ ...world.membership[0], reviews: [{ by: 'someone', stance: 'Accept', at: '2026-12-01' }] }] };
	const id = base.membership[0].id;
	const rated = ACTIONS.weighIn(ctx(exec, base), id, 'Reject').membership[0];
	assert.deepEqual([rated.airtable.stage, rated.airtable.stagePending, rated.status], ['Discussing', true, base.membership[0].status]);
	assert.equal(ACTIONS.stageMembership(ctx(as('organizer'), base), id, 'Interviewing'), undefined);
	assert.equal(ACTIONS.stageMembership(ctx(exec, base), id, 'Interview'), undefined, 'an old name');
	const picked = ACTIONS.stageMembership(ctx(exec, base), id, 'Interviewing');
	assert.equal(ACTIONS.weighIn(ctx(exec, picked), id, 'Reject').membership[0].airtable.stage, 'Interviewing', 'picked by hand, so it stays');
	assert.equal(view(picked, picked.people.find(p => p.id === picked.membership[0].personId)).membership[0].airtable, undefined, 'the applicant is not shown it');
});

test('standouts are marked by organizers and hidden from fellows; weekly pairs are public', () => {
	const fellow = as('fellow');
	const organizer = as('organizer');
	assert.equal(ACTIONS.toggleStandout(ctx(fellow), fellow.id, 3), undefined);
	const marked = ACTIONS.toggleStandout(ctx(organizer), fellow.id, 3);
	assert.equal(marked.standouts.length, 1);
	assert.equal(view(marked, fellow).standouts.length, 0);
	assert.equal(ACTIONS.toggleStandout(ctx(organizer, marked), fellow.id, 3).standouts.length, 0);

	const opted = { ...world, people: world.people.map((p, index) => (index < 6 ? { ...p, pairUp: true } : p)) };
	const round = ACTIONS.runPairing(ctx(as('exec'), opted), 'weekly');
	const pairs = round.meetings.filter(m => m.roundId === round.rounds[0].id);
	assert.equal(pairs.length, 3);
	const outsider = round.people.find(p => !p.pairUp && p.role === 'fellow');
	assert.equal(view(round, outsider).meetings.filter(m => m.roundId === round.rounds[0].id).length, 3);
});

test('Big/Little: people ask and offer, exec matches, and a Big and Little can always meet', () => {
	const little = as('fellow');
	const big = as('member');
	let d = ACTIONS.setBigLittle(ctx(little), { wantsBig: true });
	d = ACTIONS.setBigLittle(ctx(big, d), { canBig: true });
	assert.equal(ACTIONS.matchBigs(ctx(big, d)), undefined);
	d = ACTIONS.matchBigs(ctx(as('exec'), d));
	const matched = d.people.find(p => p.id === little.id);
	assert.equal(matched.bigId, big.id);
	assert.equal(matched.wantsBig, undefined);
	// A fellow can otherwise only book their facilitators.
	assert.ok(canMeet(d, matched).some(p => p.id === big.id));
	assert.ok(!canMeet(world, little).some(p => p.id === big.id));
	assert.equal(typeof ACTIONS.assignBig(ctx(as('exec'), d), big.id, little.id), 'string');
});

test('projects: new ones are organizers only; exec see and run every project, a private one left over from before included', async () => {
	const { canSeeProject, leadsProject, listsProject } = await import('../src/lib/portal/projects.ts');
	const exec = as('exec');
	const member = as('member');
	let d = ACTIONS.proposeProject(ctx(exec), { name: 'Quiet work', summary: 'For two people', visibility: 'private' });
	const id = d.projects[0].id;
	assert.equal(d.projects[0].visibility, 'organizers');
	assert.equal(d.projects[0].open, true);
	d = { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, visibility: 'private', leadIds: [] } : p)) };
	assert.equal(canSeeProject(d.projects[0], member), false);
	assert.equal(listsProject(d.projects[0], member), false);
	assert.ok(!view(d, member).projects.some(p => p.id === id));
	assert.equal(ACTIONS.logUpdate(ctx(member, d), id, { date: '2026-11-24', hours: 1, text: 'Hello' }), undefined);
	const outside = { ...exec, id: 'other-exec' };
	assert.equal(canSeeProject(d.projects[0], outside), true);
	assert.equal(leadsProject(d.projects[0], outside), true);
	// Visibility is not something anyone changes.
	assert.equal(ACTIONS.updateProject(ctx(exec, d), id, { visibility: 'members' }).projects[0].visibility, 'private');
});

test('projects: proposals need an exec, access follows the project, and the logbook belongs to people on it', async () => {
	const { canSeeProject, iconFor, overdue } = await import('../src/lib/portal/projects.ts');
	assert.equal(iconFor('Group dinners'), 'fa-solid fa-utensils');
	assert.equal(iconFor('Something new'), 'fa-solid fa-shapes');
	const member = as('organizer');
	const exec = as('exec');
	let d = ACTIONS.proposeProject(ctx(member), { name: 'Reading sprint', summary: 'A week of papers', visibility: 'organizers' });
	const id = d.projects[0].id;
	assert.equal(d.projects[0].status, 'proposed');
	assert.equal(ACTIONS.reviewProject(ctx(member, d), id, true), undefined);
	d = ACTIONS.reviewProject(ctx(exec, d), id, true);
	assert.equal(d.projects[0].status, 'active');

	// Members and fellows are not sent it (outside.test.mjs). An exec-only project left from before is out of reach of other organizers; the proposer leads it.
	for (const role of ['member', 'fellow']) {
		assert.equal(canSeeProject(d.projects[0], as(role)), false);
		assert.ok(!view(d, as(role)).projects.some(p => p.id === id));
	}
	d = { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, visibility: 'exec' } : p)) };
	const other = world.people.find(p => p.role === 'organizer' && p.id !== member.id);
	assert.equal(canSeeProject(d.projects[0], other), false);
	// The logbook and who is on it are public; its links, pages and requests are not sent.
	assert.ok(!view(d, other).projects.some(p => p.id === id));
	assert.ok(!view(d, as('fellow')).projects.some(p => p.id === id));
	assert.equal(ACTIONS.askToJoin(ctx(other, d), id), undefined);
	assert.equal(ACTIONS.logUpdate(ctx(other, d), id, { date: '2026-11-24', hours: 2, text: 'Sneaking in' }), undefined);

	d = { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, visibility: 'organizers' } : p)) };
	d = ACTIONS.askToJoin(ctx(other, d), id);
	assert.deepEqual(d.projects[0].requestIds, [other.id]);
	assert.equal(ACTIONS.reviewJoin(ctx(other, d), id, other.id, true), undefined);
	d = ACTIONS.reviewJoin(ctx(member, d), id, other.id, true);
	assert.deepEqual(d.projects[0].contributorIds, [other.id]);
	// Joining is noted in the project's activity, about the person who joined, with no hours.
	assert.deepEqual([d.projects[0].log[0].authorId, d.projects[0].log[0].status, d.projects[0].log[0].text, d.projects[0].log[0].hours], [other.id, 'joined', 'joined as a contributor', 0]);
	// A contributor cannot delete a note, their own included; a lead can.
	const joined = d.projects[0].log[0].id;
	assert.equal(ACTIONS.removeLogEntry(ctx(other, d), id, joined).projects[0].log.length, 1);
	assert.equal(ACTIONS.removeLogEntry(ctx(member, d), id, joined).projects[0].log.length, 0);

	d = ACTIONS.logUpdate(ctx(other, d), id, { date: '2026-11-24', hours: 2.3, text: 'Read two papers' });
	assert.equal(d.projects[0].log[0].hours, 2.25);
	// Entries can be changed or deleted by whoever wrote them, the project's leads and exec; not by other contributors.
	const theirs = d.projects[0].log[0].id;
	const entry = db => db.projects[0].log.find(item => item.id === theirs);
	d = ACTIONS.editLogEntry(ctx(other, d), id, theirs, { date: '2026-11-23', hours: 3, text: 'Read three papers' });
	assert.deepEqual([entry(d).date, entry(d).hours, entry(d).text, entry(d).authorId], ['2026-11-23', 3, 'Read three papers', other.id]);
	assert.equal(entry(ACTIONS.editLogEntry(ctx(other, d), id, theirs, { date: '2099-01-01', hours: 1, text: 'x' }) ?? d).date, '2026-11-23');
	d = ACTIONS.editLogEntry(ctx(member, d), id, theirs, { date: '2026-11-23', hours: 2, text: 'Read two papers' });
	assert.equal(entry(d).hours, 2);
	assert.equal(entry(ACTIONS.editLogEntry(ctx(exec, d), id, theirs, { date: '2026-11-23', hours: 1, text: 'Read a paper' })).hours, 1);
	const leads = ACTIONS.logUpdate(ctx(member, d), id, { date: '2026-11-24', hours: 1, text: 'Planning' });
	const lead = leads.projects[0].log[0].id;
	assert.equal(ACTIONS.editLogEntry(ctx(other, leads), id, lead, { date: '2026-11-24', hours: 9, text: 'Planning' }).projects[0].log[0].hours, 1);
	assert.equal(ACTIONS.removeLogEntry(ctx(other, leads), id, lead).projects[0].log.length, 3);
	assert.equal(entry(ACTIONS.removeLogEntry(ctx(exec, d), id, theirs)), undefined);
	assert.equal(ACTIONS.logUpdate(ctx(other, d), id, { date: '2099-01-01', hours: 1, text: 'From the future' }), undefined);
	// The only lead can leave; the project then shows on Checks as having no lead.
	assert.deepEqual(ACTIONS.leaveProject(ctx(member, d), id).projects[0].leadIds.includes(member.id), false);

	const third = world.people.find(p => p.role === 'organizer' && p.id !== member.id && p.id !== other.id);
	// Changes of place are noted: someone made a contributor joined, a contributor made a lead became one, and so on.
	const top = db => db.projects[0].log[0];
	let moved = ACTIONS.setProjectRole(ctx(member, d), id, third.id, 'contributor');
	assert.deepEqual([top(moved).authorId, top(moved).status, top(moved).text], [third.id, 'joined', 'joined as a contributor']);
	const count = moved.projects[0].log.length;
	assert.equal(ACTIONS.setProjectRole(ctx(member, moved), id, third.id, 'contributor').projects[0].log.length, count);
	moved = ACTIONS.setProjectRole(ctx(member, moved), id, third.id, 'lead');
	assert.deepEqual([top(moved).status, top(moved).text], ['lead', 'became a lead']);
	moved = ACTIONS.setProjectRole(ctx(member, moved), id, third.id, 'contributor');
	assert.deepEqual([top(moved).status, top(moved).text], ['contributor', 'became a contributor']);
	assert.deepEqual([top(ACTIONS.setProjectRole(ctx(member, moved), id, third.id, null)).status, top(ACTIONS.setProjectRole(ctx(member, moved), id, third.id, null)).text], ['left', 'was taken off the project']);
	assert.deepEqual([top(ACTIONS.leaveProject(ctx(third, moved), id)).authorId, top(ACTIONS.leaveProject(ctx(third, moved), id)).text], [third.id, 'left the project']);

	// Ten days after their last entry both are reminded, unless they have stepped back.
	const later = new Date('2026-12-05T12:00:00Z');
	assert.deepEqual(overdue(d.projects[0], later).map(row => row.personId).sort(), [member.id, other.id].sort());
	d = ACTIONS.setProjectActive(ctx(other, d), id, false);
	assert.deepEqual(overdue(d.projects[0], later).map(row => row.personId), [member.id]);

	// Pages: a table the people on the project fill in, and a form anyone who sees the project can answer.
	const outsider = world.people.find(p => p.role === 'organizer' && ![member.id, other.id, third.id].includes(p.id));
	assert.equal(ACTIONS.addPage(ctx(outsider, d), id, { title: 'Sneaky', kind: 'table' }), undefined);
	// Leads add pages; a contributor fills them in.
	assert.equal(ACTIONS.addPage(ctx(other, d), id, { title: 'Not a lead', kind: 'table' }), undefined);
	d = ACTIONS.addPage(ctx(member, d), id, { title: 'Papers', kind: 'table' });
	const table = d.projects[0].pages[1];
	d = ACTIONS.addColumn(ctx(other, d), id, table.id, { name: 'Read', type: 'check' });
	assert.equal(typeof ACTIONS.addColumn(ctx(other, d), id, table.id, { name: 'Status', type: 'choice', options: [] }), 'string');
	d = ACTIONS.addRow(ctx(other, d), id, table.id);
	const [title, read] = d.projects[0].pages[1].columns;
	const row = d.projects[0].pages[1].rows[0];
	d = ACTIONS.setCell(ctx(other, d), id, table.id, row.id, title.id, 'Sleeper agents');
	d = ACTIONS.setCell(ctx(other, d), id, table.id, row.id, read.id, 'yes please');
	assert.deepEqual(d.projects[0].pages[1].rows[0].cells, { [title.id]: 'Sleeper agents' });
	assert.equal(ACTIONS.setCell(ctx(outsider, d), id, table.id, row.id, title.id, 'Edited by a stranger'), undefined);

	d = ACTIONS.addPage(ctx(member, d), id, { title: 'Suggest a paper', kind: 'form' });
	const form = d.projects[0].pages[2];
	d = ACTIONS.submitForm(ctx(outsider, d), id, form.id, { [form.columns[0].id]: 'The one on scheming', nonsense: 'ignored' });
	assert.deepEqual(d.projects[0].pages[2].rows.map(item => [item.by, Object.values(item.cells)]), [[outsider.id, ['The one on scheming']]]);
	d = ACTIONS.updatePage(ctx(member, d), id, form.id, { open: false });
	assert.equal(ACTIONS.submitForm(ctx(outsider, d), id, form.id, { [form.columns[0].id]: 'Too late' }), undefined);

	// A required question has to be answered; questions can be reordered.
	d = ACTIONS.updatePage(ctx(member, d), id, form.id, { open: true });
	d = ACTIONS.addColumn(ctx(other, d), id, form.id, { name: 'Why', type: 'long', required: true });
	assert.match(ACTIONS.submitForm(ctx(outsider, d), id, form.id, { [form.columns[0].id]: 'No reason given' }), /Why/);
	d = ACTIONS.updateColumn(ctx(other, d), id, form.id, d.projects[0].pages[2].columns[1].id, { move: -1 });
	assert.deepEqual(d.projects[0].pages[2].columns.map(c => c.name), ['Why', 'Your answer']);

	// A page for leads only: contributors are not sent it and cannot change it; exec always see it.
	const { pagesFor } = await import('../src/lib/portal/projects.ts');
	d = ACTIONS.addPage(ctx(member, d), id, { title: 'Budget', kind: 'notes', leadsOnly: true });
	const budget = d.projects[0].pages[3];
	assert.deepEqual(view(d, other).projects.find(p => p.id === id).pages.map(page => page.title), ['Overview', 'Papers', 'Suggest a paper']);
	assert.equal(pagesFor(d.projects[0], exec).length, 4);
	assert.equal(view(d, member).projects.find(p => p.id === id).pages.length, 4);
	assert.equal(ACTIONS.updatePage(ctx(other, d), id, budget.id, { body: 'Mine now' }).projects[0].pages[2].body, undefined);
	assert.equal(ACTIONS.updatePage(ctx(other, d), id, table.id, { leadsOnly: true }).projects[0].pages[0].leadsOnly, undefined);
	assert.equal(ACTIONS.removePage(ctx(other, d), id, table.id), undefined);
	// A contributor is sent all but the pages for leads, and logs work.
	const onIt = world.people.find(p => p.role === 'organizer' && ![member.id, other.id].includes(p.id));
	const withMember = { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, contributorIds: [...p.contributorIds, onIt.id] } : p)) };
	assert.deepEqual(view(withMember, onIt).projects.find(p => p.id === id).pages.map(page => page.title), ['Overview', 'Papers', 'Suggest a paper']);
	assert.equal(ACTIONS.logUpdate(ctx(onIt, withMember), id, { date: '2026-11-24', hours: 1, text: 'Hello' }).projects[0].log[0].authorId, onIt.id);
	const linked = { ...d, projects: d.projects.map(p => ({ ...p, links: [{ label: 'Page', url: 'https://example.com' }, { label: 'Invite', url: 'https://example.com/invite', organizersOnly: true }] })) };
	const linksSeen = person => view(linked, person).projects.find(p => p.id === id).links.map(link => link.label);
	assert.deepEqual(linksSeen(as('organizer')), ['Page', 'Invite']);
	assert.deepEqual(linksSeen(exec), ['Page', 'Invite']);
	// Leads set anyone's place on the project, other leads included.
	d = ACTIONS.setProjectRole(ctx(member, d), id, other.id, 'lead');
	assert.ok(d.projects[0].leadIds.includes(other.id));
	d = ACTIONS.setProjectRole(ctx(other, d), id, member.id, 'contributor');
	assert.deepEqual(d.projects[0].leadIds, [other.id]);

	// A chart counts a table's rows by one of its columns.
	const { chartPoints } = await import('../src/lib/portal/charts.ts');
	d = ACTIONS.addColumn(ctx(other, d), id, table.id, { name: 'Pages', type: 'number' });
	d = ACTIONS.addColumn(ctx(other, d), id, table.id, { name: 'Topic', type: 'choice', options: ['Evals', 'Control'] });
	const [, , size, topic] = d.projects[0].pages[1].columns;
	for (const [value, pages] of [['Control', 10], ['Evals', 30], ['Control', 20]]) {
		d = ACTIONS.addRow(ctx(other, d), id, table.id);
		const fresh = d.projects[0].pages[1].rows.at(-1);
		d = ACTIONS.setCell(ctx(other, d), id, table.id, fresh.id, topic.id, value);
		d = ACTIONS.setCell(ctx(other, d), id, table.id, fresh.id, size.id, pages);
	}
	d = ACTIONS.addPage(ctx(other, d), id, { title: 'By topic', kind: 'chart' });
	const chart = d.projects[0].pages.at(-1);
	d = ACTIONS.updatePage(ctx(other, d), id, chart.id, { chart: { sourceId: table.id, groupBy: topic.id, measure: 'average', valueOf: size.id, kind: 'bar' } });
	const spec = d.projects[0].pages.at(-1).chart;
	assert.deepEqual(chartPoints(d.projects[0].pages[1], spec), [{ label: 'Evals', value: 30 }, { label: 'Control', value: 15 }]);
	assert.deepEqual(chartPoints(d.projects[0].pages[1], { ...spec, measure: 'count' }), [{ label: 'Evals', value: 1 }, { label: 'Control', value: 2 }, { label: 'No answer', value: 1 }]);
	assert.equal(ACTIONS.updatePage(ctx(other, d), id, chart.id, { chart: { sourceId: 'nope', groupBy: 'x', measure: 'count', kind: 'bar' } }).projects[0].pages.at(-1).chart.sourceId, table.id);
});

test('forecasting: members ask questions, forecasts lock at the close, and the board compares like with like', async () => {
	const { standings } = await import('../src/lib/portal/brier.ts');
	const member = as('member');
	assert.equal(ACTIONS.askQuestion(ctx(as('fellow')), { title: 'Will it rain on Friday?', detail: 'Any rain at Logan, per NWS.', closes: '2026-12-01', topic: 'MAIA' }), undefined);
	assert.equal(typeof ACTIONS.askQuestion(ctx(member), { title: 'Will it rain on Friday?', detail: '', closes: '2026-12-01', topic: 'MAIA' }), 'string');
	assert.equal(typeof ACTIONS.askQuestion(ctx(member), { title: 'Will it rain on Friday?', detail: 'Any rain at Logan, per NWS.', closes: '2026-11-01', topic: 'MAIA' }), 'string');
	let d = ACTIONS.askQuestion(ctx(member), { title: 'Will it rain on Friday?', detail: 'Any rain at Logan, per NWS.', closes: '2026-12-01', topic: 'MAIA' });
	const asked = d.questions.at(-1);
	assert.equal(asked.authorId, member.id);
	assert.equal(ACTIONS.resolveQuestion(ctx(member, d), asked.id, true), undefined);
	const closed = world.questions.find(q => q.outcome === undefined && q.closes < '2026-11-24');
	if (closed) assert.equal(typeof ACTIONS.placeForecast(ctx(member), closed.id, 0.9), 'string');
	// Someone else forecasts: the author can no longer withdraw it, exec still can.
	d = ACTIONS.placeForecast(ctx(as('fellow'), d), asked.id, 0.3);
	assert.equal(ACTIONS.removeQuestion(ctx(member, d), asked.id), undefined);
	assert.ok(!ACTIONS.removeQuestion(ctx(as('exec'), d), asked.id).questions.some(q => q.id === asked.id));

	// Three people on six questions. "sharp" beats the room everywhere; "easy" only answered the questions everyone got right.
	const questions = [1, 2, 3, 4, 5, 6].map(n => ({ id: `q${n}`, outcome: true, resolvedAt: `2026-11-0${n}` }));
	const forecast = (personId, values) => values.flatMap((p, index) => (p === null ? [] : [{ questionId: `q${index + 1}`, personId, p }]));
	const forecasts = [...forecast('sharp', [0.9, 0.9, 0.9, 0.8, 0.8, 0.8]), ...forecast('room', [0.9, 0.9, 0.9, 0.4, 0.4, 0.4]), ...forecast('easy', [0.95, 0.95, 0.95, null, null, null])];
	const board = standings(['easy', 'room', 'sharp'], questions, forecasts, 3);
	assert.deepEqual(board.map(row => row.personId), ['sharp', 'easy', 'room']);
	assert.ok(board[1].brier < board[0].brier, 'the raw Brier score would have put the easy-question forecaster first');
	assert.ok(board.every(row => row.low <= row.skill && row.skill <= row.high));
	assert.deepEqual(standings(['easy'], questions, forecasts, 5), []);
});

test('importing a calendar: what repeats is busy, one-offs, all-day and free-time events are not', async () => {
	const { busySlots } = await import('../src/lib/portal/busy.ts');
	const event = (lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
	const calendar = ['BEGIN:VCALENDAR', 'VERSION:2.0',
		// A class every Tuesday 10 to 11:30 Boston time (15:00 UTC in winter), a one-off on a Wednesday,
		// an all-day event every day, and a weekly block marked as free time.
		event(['UID:class', 'DTSTART:20261124T150000Z', 'DTEND:20261124T163000Z', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Class']),
		event(['UID:once', 'DTSTART:20261125T180000Z', 'DTEND:20261125T190000Z', 'SUMMARY:Dentist']),
		event(['UID:allday', 'DTSTART;VALUE=DATE:20261124', 'DTEND;VALUE=DATE:20261125', 'RRULE:FREQ=DAILY', 'SUMMARY:Term']),
		event(['UID:free', 'DTSTART:20261126T150000Z', 'DTEND:20261126T160000Z', 'RRULE:FREQ=WEEKLY', 'TRANSP:TRANSPARENT', 'SUMMARY:Maybe']),
		'END:VCALENDAR'].join('\r\n');
	assert.deepEqual([...busySlots(calendar, new Date('2026-11-24T12:00:00Z'))].sort(), ['tue-1000', 'tue-1030', 'tue-1100']);
	assert.throws(() => busySlots('not a calendar'));
});

test('polls: anyone asks, only the people it is for can answer or see it, and answers go out without names', async () => {
	const { view } = await import('../src/lib/server/portal/view.ts');
	const { audienceOf, mayAnswer, tally } = await import('../src/lib/portal/model.ts');
	const fellow = as('fellow'), member = as('member'), organizer = as('organizer'), exec = as('exec'), affiliate = { ...member, id: 'gone', active: false };
	const ask = { title: 'Which day suits a study hall?', options: ['Monday', 'Friday'], audience: 'fellows' };
	assert.equal(typeof ACTIONS.askPoll(ctx(member), { ...ask, options: ['Monday', 'Monday '] }), 'string');
	assert.equal(typeof ACTIONS.askPoll(ctx(affiliate), ask), 'string', 'nobody polls an audience they are not in');
	assert.equal(typeof ACTIONS.askPoll(ctx(member), { ...ask, audience: 'organizers' }), 'string');
	assert.equal(typeof ACTIONS.askPoll(ctx(exec), { ...ask, audience: 'member' }), 'string');
	assert.equal(typeof ACTIONS.askPoll(ctx(member), { ...ask, closes: '2026-11-01' }), 'string');
	let d = ACTIONS.askPoll(ctx(member), ask);
	const asked = d.polls[0];
	assert.equal(ACTIONS.votePoll(ctx(affiliate, d), asked.id, 0), undefined);
	assert.equal(ACTIONS.votePoll(ctx(member, d), asked.id, 2), undefined);
	d = ACTIONS.votePoll(ctx(member, d), asked.id, 0);
	d = ACTIONS.votePoll(ctx(exec, d), asked.id, 1);
	d = ACTIONS.votePoll(ctx(exec, d), asked.id, 0);
	assert.deepEqual(tally(d.polls[0]), [2, 0]);
	// An affiliate is not sent it; a member sees their own answer by name and the other without one.
	assert.ok(!view(d, affiliate).polls.some(p => p.id === asked.id));
	assert.deepEqual(Object.keys(view(d, member).polls.find(p => p.id === asked.id).votes).filter(id => id === exec.id), []);
	assert.equal(view(d, member).polls.find(p => p.id === asked.id).votes[member.id], 0);
	// Someone else answered, so only exec can remove it; closing stops answers.
	assert.equal(ACTIONS.removePoll(ctx(member, d), asked.id), undefined);
	assert.equal(ACTIONS.closePoll(ctx(fellow, d), asked.id), undefined);
	d = ACTIONS.closePoll(ctx(member, d), asked.id);
	assert.equal(typeof ACTIONS.votePoll(ctx(member, d), asked.id, 1), 'string');
	assert.ok(!ACTIONS.removePoll(ctx(exec, d), asked.id).polls.some(p => p.id === asked.id));
	// Everyone takes in affiliates, fellows is active people of any role, organizers is organizers and exec.
	const open = audience => [affiliate, fellow, member, organizer, exec].map(p => mayAnswer({ ...asked, audience }, p));
	assert.deepEqual(open('everyone'), [true, true, true, true, true]);
	assert.deepEqual(open('fellows'), [false, true, true, true, true]);
	assert.deepEqual(open('organizers'), [false, false, false, true, true]);
	// A poll from when audiences were roles: fellow, the lowest, meant everyone.
	assert.equal(audienceOf({ ...asked, audience: 'fellow' }).label, 'Everyone');
});

test('a make-up is recorded without anyone approving it, and replaces an earlier one for that week', () => {
	const fellow = as('fellow');
	const target = world.cohorts.find(c => c.id !== fellow.cohortId);
	let d = ACTIONS.requestMakeup(ctx(fellow), { week: 8, to: target.id });
	assert.equal(d.switches[0].status, 'approved');
	d = ACTIONS.requestMakeup(ctx(fellow, d), { week: 8, to: target.id });
	assert.equal(d.switches.filter(s => s.personId === fellow.id && s.week === 8 && s.kind === 'makeup').length, 1);
	assert.equal(ACTIONS.requestMakeup(ctx(fellow, d), { week: 8, to: fellow.cohortId }), undefined);
});

test('weekly matching prefers people who share an hour somewhere they can both be; dinners seat by shared evening', async () => {
	const { matchByAvailability, dinnerGroups, sharedSlots, stretches } = await import('../src/lib/portal/pairing.ts');
	const at = (day, times, place) => times.map(time => `${day}-${time}:${place}`);
	const people = [
		{ id: 'a', free: at('mon', ['1800', '1830', '1900'], 'office') },
		{ id: 'b', free: at('mon', ['1830', '1900'], 'flexible') },
		{ id: 'c', free: at('fri', ['1000', '1030'], 'campus') },
		// Free at the same time as "a", but only on campus, so they cannot meet.
		{ id: 'd', free: [...at('fri', ['1000', '1030'], 'campus'), ...at('mon', ['1800', '1830', '1900'], 'campus')] }
	];
	assert.deepEqual(sharedSlots(people[0], people[3]), []);
	assert.deepEqual(stretches(sharedSlots(people[0], people[1])), ['Mon 6:30 pm to 7:30 pm, MAIA office (CIC)']);
	for (let run = 0; run < 20; run += 1) {
		const { pairs, unpaired } = matchByAvailability(people);
		assert.deepEqual(pairs.map(pair => [...pair].sort().join('')).sort(), ['ab', 'cd']);
		assert.deepEqual(unpaired, []);
	}
	// Already paired once: the next round mixes them even though the times fit less well.
	const again = matchByAvailability(people, [['a', 'b'], ['c', 'd']]);
	assert.ok(!again.pairs.some(pair => [...pair].sort().join('') === 'ab'));

	const diners = ['p', 'q', 'r', 's', 't', 'u', 'v'].map((id, index) => ({ id, free: at(index < 4 ? 'tue' : 'thu', ['1800', '1830', '1900'], 'flexible') }));
	const tables = dinnerGroups(diners);
	assert.deepEqual(tables.map(table => [table.block, table.ids.length]).sort(), [['thu-evening', 3], ['tue-evening', 4]]);

	// Malformed entries are dropped when availability is saved.
	const saved = ACTIONS.setAvailability(ctx(as('member')), { free: ['mon-1800:office', 'mon-0300:office', 'someday', 'tue-0900:moon'] });
	assert.deepEqual(saved.people.find(p => p.id === as('member').id).free, ['mon-1800:office']);
});

test('rounds run themselves once a week, and only with enough people', async () => {
	const { autoRounds } = await import('../src/lib/portal/actions.ts');
	const monday = new Date('2026-11-23T15:00:00Z');
	assert.equal(autoRounds(world, ids('autotest'), monday), undefined);
	const opted = { ...world, people: world.people.map((p, index) => (index < 4 ? { ...p, pairUp: true } : p)) };
	const first = autoRounds(opted, ids('autotest'), monday);
	assert.equal(first.rounds[0].kind, 'weekly');
	assert.equal(first.rounds[0].by, 'auto');
	assert.equal(first.meetings.filter(m => m.roundId === first.rounds[0].id).length, 2);
	// Later the same week: nothing more. The following Monday: a new round.
	assert.equal(autoRounds(first, ids('autotes2'), new Date('2026-11-27T15:00:00Z')), undefined);
	assert.equal(autoRounds(first, ids('autotes3'), new Date('2026-11-30T15:00:00Z')).rounds.length, first.rounds.length + 1);
});

test('informational notices can be dismissed; ones that need you cannot', async () => {
	const { notices } = await import('../src/lib/portal/notices.ts');
	const member = world.people.find(p => p.role === 'organizer' && !world.projects.find(q => q.id === 'p-speakers').leadIds.includes(p.id));
	const now = new Date('2026-11-24T12:00:00Z');
	const fresh = { ...world, projects: world.projects.map(p => (p.id === 'p-speakers' ? { ...p, createdAt: '2026-11-22T12:00:00.000Z', contributorIds: [], requestIds: [] } : p)) };
	const before = notices(fresh, member, now);
	const item = before.find(n => n.kind === 'newProject');
	assert.equal(item.dismiss, 'project:p-speakers');
	const after = ACTIONS.dismissNotice(ctx(member, fresh), item.dismiss);
	assert.ok(!notices(after, after.people.find(p => p.id === member.id), now).some(n => n.kind === 'newProject'));
	assert.ok(before.filter(n => n.kind !== 'newProject').every(n => !n.dismiss));
});

test('home asks people to add MAIA calendars until they do, and to choose where invites go', async () => {
	const { calendarPrompts, groupOf } = await import('../src/lib/portal/notices.ts');
	const calendars = ['public', 'organizers'].map(key => ({ key, name: key, addUrl: `https://calendar.google.com/calendar/u/0/r?cid=${key}` }));
	const lead = world.people.find(p => world.projects.some(q => q.status === 'active' && q.leadIds.includes(p.id)));
	const { inviteEmail: _, ...person } = lead;
	const keys = (d, p) => calendarPrompts(d, p, calendars).map(item => item.dismiss);
	assert.deepEqual(keys(world, person), ['calendar:public', 'calendar:organizers', 'calendar:invites']);
	assert.ok(calendarPrompts(world, person, calendars).every(item => groupOf(world, item) === 'Your calendar'));
	const after = ACTIONS.dismissNotice(ctx(person, world), 'calendar:public');
	assert.deepEqual(keys(after, { ...person, dismissed: after.people.find(p => p.id === person.id).dismissed }), ['calendar:organizers', 'calendar:invites']);
	assert.ok(!keys(world, { ...person, inviteEmail: 'me@example.com' }).includes('calendar:invites'));
	// Invites only go to people on a project.
	assert.ok(!keys({ ...world, projects: [] }, person).includes('calendar:invites'));
});

test('a calendar said to be added, or going on without a photo, can be taken back, and nothing else can', () => {
	const person = { ...world.people[0], dismissed: ['calendar:public', 'photo:unavailable', 'bio:confirmed'] };
	const d = { ...world, people: [person, ...world.people.slice(1)] };
	const left = key => ACTIONS.undoNotice(ctx(person, d), key)?.people[0].dismissed;
	assert.deepEqual(left('calendar:public'), ['photo:unavailable', 'bio:confirmed']);
	assert.deepEqual(left('photo:unavailable'), ['calendar:public', 'bio:confirmed']);
	for (const key of ['bio:confirmed', 'calendar:organizers', undefined]) assert.equal(left(key), undefined);
});

test('AISF facilitation counts three hours a session, and a covered session goes to whoever covered', async () => {
	const { activity, hours, isAuto } = await import('../src/lib/portal/activity.ts');
	const { notices } = await import('../src/lib/portal/notices.ts');
	const project = world.projects.find(p => p.tool === 'aisf');
	const cohort = world.cohorts[0];
	const [away] = cohort.facilitatorIds.map(id => world.people.find(p => p.id === id));
	const other = world.people.find(p => world.cohorts.some(c => c.facilitatorIds.includes(p.id)) && !cohort.facilitatorIds.includes(p.id));
	const now = new Date('2026-11-25T12:00:00Z');
	const mine = d => activity(d, project, now).filter(entry => isAuto(entry) && entry.authorId === away.id && entry.text.includes(`${cohort.id},`));
	const before = mine(world);
	assert.ok(before.length > 0 && before.every(entry => entry.hours === 3));
	assert.equal(hours(before), before.length * 3);

	// It logs automatically: nobody can write an entry, and nobody is reminded to, however long ago the last session was.
	const { automatic, overdue } = await import('../src/lib/portal/projects.ts');
	const muchLater = new Date('2027-03-01T12:00:00Z');
	assert.ok(automatic(project) && !automatic(world.projects.find(p => !p.tool)));
	assert.equal(ACTIONS.logUpdate(ctx(away), project.id, { date: '2026-11-20', hours: 1, text: 'By hand' }), undefined);
	assert.deepEqual(overdue(project, muchLater), []);
	assert.ok(!notices(world, away, muchLater).some(n => n.kind === 'projectUpdate' && n.href.includes(project.id)));

	// Only the cohort's own facilitator can say they are away; someone else then covers.
	assert.equal(ACTIONS.setAway(ctx(other), cohort.id, 2, true), undefined);
	let d = ACTIONS.setAway(ctx(away), cohort.id, 2, true);
	assert.equal(mine(d).length, before.length - 1);
	// Cover is for the session: its own facilitators cannot cover it, anyone else running AISF can.
	assert.equal(ACTIONS.coverSession(ctx(away, d), cohort.id, 2, true), undefined);
	d = ACTIONS.coverSession(ctx(other, d), cohort.id, 2, true);
	assert.ok(activity(d, project, now).some(entry => entry.authorId === other.id && entry.text === `covered ${cohort.id}, week 2`));
	d = ACTIONS.coverSession(ctx(other, d), cohort.id, 2, false);
	assert.ok(!activity(d, project, now).some(entry => entry.authorId === other.id && entry.text === `covered ${cohort.id}, week 2`));
	d = ACTIONS.setAway(ctx(away, d), cohort.id, 2, false);
	assert.equal(mine(d).length, before.length);

	// Saying yes or no to a session: only its own facilitators, and the answer replaces the last one.
	assert.equal(ACTIONS.answerSession(ctx(other), cohort.id, 3, 'yes'), undefined);
	d = ACTIONS.answerSession(ctx(away, d), cohort.id, 3, 'yes');
	assert.ok(d.cohorts.find(c => c.id === cohort.id).confirmed.some(item => item.week === 3 && item.personId === away.id));
	d = ACTIONS.answerSession(ctx(away, d), cohort.id, 3, 'no');
	const after = d.cohorts.find(c => c.id === cohort.id);
	assert.ok(!after.confirmed.some(item => item.week === 3 && item.personId === away.id));
	assert.ok(after.away.some(item => item.week === 3 && item.personId === away.id));
	// Asking for cover marks the request; taking it back leaves them away. Saying no again keeps the request.
	assert.equal(ACTIONS.requestCover(ctx(other, d), cohort.id, 3, true), undefined);
	d = ACTIONS.requestCover(ctx(away, d), cohort.id, 3, true);
	assert.ok(d.cohorts.find(c => c.id === cohort.id).away.some(item => item.week === 3 && item.personId === away.id && item.cover));
	d = ACTIONS.answerSession(ctx(away, d), cohort.id, 3, 'no');
	assert.ok(d.cohorts.find(c => c.id === cohort.id).away.some(item => item.week === 3 && item.personId === away.id && item.cover));
	d = ACTIONS.requestCover(ctx(away, d), cohort.id, 3, false);
	assert.ok(d.cohorts.find(c => c.id === cohort.id).away.some(item => item.week === 3 && item.personId === away.id && !item.cover));
	d = ACTIONS.answerSession(ctx(away, d), cohort.id, 3, null);
	assert.ok(!d.cohorts.find(c => c.id === cohort.id).away.some(item => item.week === 3 && item.personId === away.id));
});

test('rich text renders formatting and links, and never passes markup through', async () => {
	const { richHtml } = await import('../src/lib/portal/rich.ts');
	assert.equal(richHtml('**Bold** and *soft*\nsecond line'), '<p><strong>Bold</strong> and <em>soft</em><br>second line</p>');
	assert.equal(richHtml('- one\n- two\n\n1. first'), '<ul><li>one</li><li>two</li></ul><ol><li>first</li></ol>');
	assert.match(richHtml('See [the doc](https://example.com/a_b) or https://example.com/x.'), /href="https:\/\/example.com\/a_b"[^>]*>the doc<\/a> or <a[^>]*href="https:\/\/example.com\/x"[^>]*>https:\/\/example.com\/x<\/a>\./);
	const unsafe = richHtml('<img src=x onerror=alert(1)> [x](javascript:alert(1)) "quoted"');
	assert.ok(!unsafe.includes('<img') && !unsafe.includes('href="javascript'));
	assert.equal(richHtml('snake\\_case and 2 \\* 3'), '<p>snake_case and 2 * 3</p>');
});

test('application essays keep track of where each answer sits, and terms are written short', async () => {
	const { essay, essayParts, opsApplication } = await import('../src/lib/portal/memberApps.ts');
	const { shortTerm } = await import('../src/lib/portal/history.ts');
	const long = 'word '.repeat(80).trim();
	const application = { answers: [{ label: 'Why MAIA', text: long }, { label: 'LinkedIn', text: 'https://example.com/in/x' }, { label: 'Career plans', text: 'Research.' }] };
	const parts = essayParts(application);
	assert.deepEqual(parts.map(part => part.index), [0, 2]);
	assert.equal(essay(application).slice(parts[1].start, parts[1].start + 9), 'Research.');
	assert.equal(shortTerm('Fall 2026'), "FA26");
	assert.equal(shortTerm('Summer 2026'), "SU26");
	assert.equal(shortTerm("FA'25, SP’26"), 'FA25, SP26', 'as older records have it');

	// The newer table: lookups arrive as lists, fellowship applications are left out, and a reason in brackets becomes the note.
	const record = fields => ({ id: 'rec1', createdTime: '2026-11-01T00:00:00.000Z', fields });
	const made = opsApplication(record({
		Application: 'Sam Lee (sam@example.com) | Membership | Fall 2026', 'Applicant Email': ['Sam@example.com'], 'Application Type': ['Membership'],
		'Career Plans': ['Policy'], 'Membership Outcome': 'Non-local reject', 'Zed Membership Rating': 'Reject (Distance)'
	}), []);
	assert.equal(made.name, 'Sam Lee');
	assert.equal(made.email, 'sam@example.com');
	assert.equal(made.status, 'declined');
	assert.deepEqual(made.reviews.map(review => [review.by, review.stance, review.note]), [['Zed', 'Reject', 'Distance']]);
	assert.equal(opsApplication(record({ Application: 'A B (a@b.c) | Fellowship', 'Applicant Email': ['a@b.c'], 'Application Type': ['Fellowship'] }), []), null);
});

test('a comment cannot be voted below the floor, and karma adds up a person\'s votes', async () => {
	const { SCORE_FLOOR, karma, scoreOf } = await import('../src/lib/portal/karma.ts');
	const author = as('member');
	let d = ACTIONS.addComment(ctx(author), world.posts[0].id, 'A take');
	const id = d.comments.at(-1).id;
	const voters = world.people.filter(p => p.id !== author.id).slice(0, 8);
	for (const voter of voters) d = ACTIONS.vote(ctx(voter, d), id, -1) ?? d;
	assert.equal(scoreOf(d.comments.find(c => c.id === id)), SCORE_FLOOR);
	// Upvotes still count, and a downvoter can take theirs back.
	d = ACTIONS.vote(ctx(voters[7], d), id, 1);
	d = ACTIONS.vote(ctx(voters[0], d), id, -1);
	assert.equal(scoreOf(d.comments.find(c => c.id === id)), SCORE_FLOOR + 2);
	assert.equal(karma(d).get(author.id) - (karma(world).get(author.id) ?? 0), SCORE_FLOOR + 2);
});

import { BOOKS, bookUrl } from '../src/lib/portal/handbook.ts';

test('the handbook is four public Google Docs', () => {
	assert.deepEqual(BOOKS.map(book => [book.id, book.doc]), [
		['logistics', '1uwaLVeoZYuz8FF6u7ZEf278lvmBSADLevm5a5UXQdpk'],
		['programs', '1V7rFV6HxKscAyxNcQkebS-oeKM7v9Zz8yvSpKKMEO3w'],
		['roles', '1S34-eK8pU2RRdfkINcdarnfB_wZTVMLe5U5hsd19dz0'],
		['community', '1njonEc6jThBOg9mmkZzRKpIzcwA0-R9ykAiudOLZsXs']
	]);
	assert.equal(bookUrl('roles'), 'https://docs.google.com/document/d/1S34-eK8pU2RRdfkINcdarnfB_wZTVMLe5U5hsd19dz0/edit');
});

test('only exec give titles, only organizers hold them, and a demotion drops them', () => {
	const people = seed().people;
	const exec = people.find(p => p.role === 'exec');
	const organizer = people.find(p => p.role === 'organizer' && p.id !== exec.id);
	const member = people.find(p => p.role === 'member');
	const act = (me, d = seed()) => ({ d, me, uid: () => 'x', now: () => '2026-11-24T12:00:00.000Z' });
	const titles = d => d.people.find(p => p.id === organizer.id).titles;
	assert.equal(ACTIONS.setTitles(act(organizer), organizer.id, ['Speaker events lead']), undefined);
	const given = ACTIONS.setTitles(act(exec), organizer.id, [' Speaker events lead ', '', 'Speaker events lead']);
	assert.deepEqual(titles(given), ['Speaker events lead']);
	assert.equal(ACTIONS.setTitles(act(exec), member.id, ['Workshops lead']).people.find(p => p.id === member.id).titles, undefined);
	const free = { ...given, cohorts: given.cohorts.map(c => ({ ...c, facilitatorIds: c.facilitatorIds.filter(id => id !== organizer.id) })) };
	assert.equal(titles(ACTIONS.setRole(act(exec, free), organizer.id, 'member')), undefined);
});

import { answerHtml } from '../src/lib/portal/rich.ts';

test('an answer keeps its paragraphs, bold and italics, and shows what was flagged', () => {
	assert.equal(answerHtml('One.\nTwo.\n\n\nThree.'), '<p>One.</p><p>Two.</p><p>Three.</p>');
	assert.equal(answerHtml('A **bold** and *slanted* <b>'), '<p>A <strong>bold</strong> and <em>slanted</em> &lt;b&gt;</p>');
	// A highlight that runs over a line break is closed and reopened on each line.
	assert.equal(answerHtml('abc def\nghi', [{ s: 4, e: 9, k: 'ai' }]), '<p>abc <mark class="ai">def</mark></p><p><mark class="ai">g</mark>hi</p>');
	assert.equal(answerHtml('abcdef', [{ s: 1, e: 3, k: 'assisted' }]), '<p>a<mark class="assisted">bc</mark>def</p>');
});

import { checks } from '../src/lib/portal/checks.ts';
import { slackName } from '../src/lib/portal/model.ts';

test('a project keeps a valid Slack channel, and the checks say whether it exists', () => {
	assert.equal(slackName('#AISF-Facilitators '), 'aisf-facilitators');
	assert.equal(slackName('two words'), '');
	const d = seed();
	const project = d.projects.find(p => p.status === 'active');
	const lead = d.people.find(p => p.id === project.leadIds[0]);
	const act = { d, me: lead, uid: () => 'x', now: () => '2026-11-24T12:00:00.000Z' };
	assert.equal(typeof ACTIONS.setProjectFacts(act, project.id, { slack: 'not a channel' }), 'string');
	const set = ACTIONS.setProjectFacts(act, project.id, { slack: '#Team-Chat' });
	assert.deepEqual(set.projects.find(p => p.id === project.id).facts, { slack: 'team-chat' });
	assert.equal(ACTIONS.setProjectFacts({ ...act, d: set }, project.id, { slack: '' }).projects.find(p => p.id === project.id).facts, undefined);
	const about = (channels) => checks(set, channels).find(c => c.what.includes('team-chat')).state;
	assert.equal(about(null), 'unknown');
	assert.equal(about(['team-chat']), 'ok');
	assert.equal(about(['other']), 'bad');
});

import { contactOf, onProject } from '../src/lib/portal/projects.ts';

test('a project has one point of contact, who must be one of its leads', () => {
	const d = seed();
	const project = d.projects.find(p => p.status === 'active' && p.leadIds.length);
	const lead = d.people.find(p => p.id === project.leadIds[0]);
	const other = d.people.find(p => !project.leadIds.includes(p.id) && p.role === 'organizer');
	const act = (d) => ({ d, me: lead, uid: () => 'x', now: () => '2026-11-24T12:00:00.000Z' });
	assert.equal(contactOf(project), lead.id);
	// Someone who is not a lead cannot be named.
	assert.equal(contactOf(ACTIONS.setProjectContact(act(d), project.id, other.id).projects.find(p => p.id === project.id)), lead.id);
	const two = { ...d, projects: d.projects.map(p => (p.id === project.id ? { ...p, leadIds: [lead.id, other.id] } : p)) };
	const named = ACTIONS.setProjectContact(act(two), project.id, other.id).projects.find(p => p.id === project.id);
	assert.equal(contactOf(named), other.id);
	// If they stop being a lead, the first lead is the contact again.
	assert.equal(contactOf({ ...named, leadIds: [lead.id] }), lead.id);
});

test('what fellows wrote on the weekly form reaches their facilitators and AISF directors, nobody else', () => {
	const world = seed();
	const fellow = world.people.find(p => p.cohortId);
	const wrote = { ...world, forms: [{ id: 'f1', personId: fellow.id, week: 1, cohortId: fellow.cohortId, session: 6, readings: 5, facilitation: 6, takeaway: 'an idea', improve: 'more time', at: '2026-10-01' }] };
	const facilitates = new Set(wrote.cohorts.find(c => c.id === fellow.cohortId).facilitatorIds);
	const organizer = wrote.people.find(p => p.role === 'organizer' && !p.titles?.length && !facilitates.has(p.id));
	const facilitator = wrote.people.find(p => facilitates.has(p.id) && p.role === 'organizer');
	const director = organizer;
	const withDirector = { ...wrote, projects: wrote.projects.map(p => (p.tool === 'aisf' ? { ...p, leadIds: [...p.leadIds, director.id] } : p)) };
	assert.equal(view(withDirector, director).forms[0].takeaway, 'an idea');
	if (facilitator) assert.equal(view(wrote, facilitator).forms[0].takeaway, 'an idea');
	assert.equal(view(wrote, organizer).forms[0].takeaway, '');
	assert.equal(view(wrote, organizer).forms[0].session, 0);
});

test('lines that start with a bullet or a number become a list, with highlights still in place', () => {
	assert.equal(answerHtml('Plans:\n- first\n* second\n\n• third\nAfter'), '<p>Plans:</p><ul><li>first</li><li>second</li><li>third</li></ul><p>After</p>');
	assert.equal(answerHtml('1. one\n2) two'), '<ol><li>one</li><li>two</li></ol>');
	// Emphasis that merely starts a line is not a bullet.
	assert.equal(answerHtml('*slanted* start\n**bold** start'), '<p><em>slanted</em> start</p><p><strong>bold</strong> start</p>');
	// Offsets count the "- " that is no longer shown.
	assert.equal(answerHtml('- abc def', [{ s: 6, e: 9, k: 'ai' }]), '<ul><li>abc <mark class="ai">def</mark></li></ul>');
});

test('projects: someone can ask to join as inactive, and stays inactive once accepted', () => {
	const exec = as('exec');
	const lead = as('organizer');
	const other = world.people.find(p => p.role === 'organizer' && p.id !== lead.id);
	let d = ACTIONS.proposeProject(ctx(lead), { name: 'Poster run', summary: 'Posters around campus' });
	const id = d.projects[0].id;
	d = ACTIONS.reviewProject(ctx(exec, d), id, true);
	const project = db => db.projects.find(p => p.id === id);

	const asked = ACTIONS.askToJoin(ctx(other, d), id, true);
	assert.deepEqual([project(asked).requestIds, project(asked).inactiveIds], [[other.id], [other.id]]);
	// Withdrawing or being turned down clears the mark; being accepted keeps it.
	assert.deepEqual(project(ACTIONS.askToJoin(ctx(other, asked), id)).inactiveIds, []);
	assert.deepEqual(project(ACTIONS.reviewJoin(ctx(lead, asked), id, other.id, false)).inactiveIds, []);
	const joined = project(ACTIONS.reviewJoin(ctx(lead, asked), id, other.id, true));
	assert.deepEqual([joined.contributorIds, joined.inactiveIds], [[other.id], [other.id]]);
	assert.deepEqual(project(ACTIONS.askToJoin(ctx(other, d), id)).inactiveIds, []);
});

test('activity: hours are counted into weeks that start on Monday', async () => {
	const { lastWeeks, weekStart, weekly } = await import('../src/lib/portal/activity.ts');
	assert.equal(weekStart('2026-11-25'), '2026-11-23');
	assert.equal(weekStart('2026-11-22'), '2026-11-16'); // a Sunday belongs to the week before
	const weeks = lastWeeks(3, '2026-11-25');
	assert.deepEqual(weeks, ['2026-11-09', '2026-11-16', '2026-11-23']);
	const entry = (date, hours) => ({ id: date, authorId: 'a', date, hours, text: '', at: date });
	assert.deepEqual(weekly([entry('2026-11-23', 2), entry('2026-11-25', 1.5), entry('2026-11-15', 4), entry('2026-10-01', 9)], weeks), [4, 0, 3.5]);
});

test('events: people on a project add events for it, and a meeting fills its sections in order', async () => {
	const { seats, signupOf, rsvpHost, kindFor } = await import('../src/lib/portal/events.ts');
	const { easternIso, clock24 } = await import('../src/lib/portal/format.ts');
	assert.equal(rsvpHost('https://lu.ma/abc'), 'Luma');
	assert.equal(rsvpHost('https://partiful.com/e/abc'), 'Partiful');
	assert.equal(kindFor({ name: 'Member meetings' }), 'meeting');
	assert.equal(kindFor({ name: 'MM preparation' }), 'meeting');
	assert.equal(kindFor({ name: 'Speaker events' }), 'speaker');
	// Eastern time on both sides of the November clock change.
	assert.equal(easternIso('2026-10-20', '18:00'), '2026-10-20T22:00:00.000Z');
	assert.equal(easternIso('2026-12-01', '18:00'), '2026-12-01T23:00:00.000Z');
	assert.equal(clock24('2026-12-01T23:00:00.000Z'), '18:00');

	const project = world.projects.find(p => p.status === 'active');
	const lead = world.people.find(p => p.id === project.leadIds[0]);
	const outsider = world.people.find(p => p.role === 'member' && !project.leadIds.includes(p.id) && !project.contributorIds.includes(p.id));
	const draft = {
		title: 'Member meeting', projectId: project.id, kind: 'meeting', start: '2026-12-01T23:00:00.000Z', audience: 'members', readings: [{ title: 'A paper' }],
		sections: [{ name: 'Office', place: 'office', capacity: 1 }, { name: 'Campus', place: 'campus', room: '4-149' }]
	};
	assert.equal(ACTIONS.saveEvent(ctx(outsider), { ...draft, kind: 'social' }), undefined);
	assert.equal(typeof ACTIONS.saveEvent(ctx(lead), { ...draft, url: 'http://insecure.example' }), 'string');
	let d = ACTIONS.saveEvent(ctx(lead), draft);
	const event = db => db.events.find(item => item.title === 'Member meeting');
	const [office, campus] = event(d).sections;
	assert.equal(campus.room, '4-149');

	// One seat in the office: the first to register has it, the second waits.
	const second = world.people.find(p => p.role === 'member' && p.id !== outsider.id);
	d = ACTIONS.registerSection({ ...ctx(outsider, d), now: () => '2026-11-24T12:00:00.000Z' }, event(d).id, office.id);
	d = ACTIONS.registerSection({ ...ctx(second, d), now: () => '2026-11-24T12:05:00.000Z' }, event(d).id, office.id);
	assert.deepEqual(seats(event(d), office), { in: [outsider.id], waiting: [second.id] });
	assert.equal(signupOf(event(d), second.id).waiting, 1);
	assert.equal(ACTIONS.registerSection(ctx(as('fellow'), d), event(d).id, campus.id), undefined); // members only
	// Moving frees the seat for whoever was waiting.
	d = ACTIONS.registerSection(ctx(outsider, d), event(d).id, campus.id);
	assert.deepEqual(seats(event(d), office), { in: [second.id], waiting: [] });

	// An edit keeps the sign-ups of sections that are still there; only people who may change it can.
	assert.equal(ACTIONS.saveEvent(ctx(outsider, d), { ...draft, id: event(d).id, title: 'Hijacked' }), undefined);
	d = ACTIONS.saveEvent(ctx(lead, d), { ...draft, id: event(d).id, sections: [{ id: campus.id, name: 'Campus', place: 'campus', room: '2-105' }] });
	assert.deepEqual(event(d).signups.map(item => item.personId), [outsider.id]);
	assert.equal(event(d).sections[0].room, '2-105');
	assert.equal(ACTIONS.removeEvent(ctx(outsider, d), event(d).id), undefined);
	assert.equal(event(ACTIONS.removeEvent(ctx(lead, d), event(d).id)), undefined);
});

test('member meetings: any active member can add one with topics, and only a meeting', async () => {
	const { meetingProject } = await import('../src/lib/portal/events.ts');
	const base = world.projects.find(p => p.status === 'active');
	const project = (id, createdAt, extra = {}) => ({ ...base, id, name: 'Member meetings', leadIds: [], contributorIds: [], createdAt, ...extra });
	const d = { ...world, projects: [project('mm-old', '2026-09-01'), project('mm-new', '2027-01-10'), project('mm-shut', '2027-02-01', { status: 'closed' })] };
	const member = as('member');
	assert.equal(meetingProject(d, member).id, 'mm-new');
	assert.equal(meetingProject({ projects: [project('mm-old', '2026-09-01', { contributorIds: [member.id] }), d.projects[1]] }, member).id, 'mm-old', 'the one they are on comes first');

	const draft = { title: 'Export controls', projectId: '', kind: 'meeting', start: '2027-02-10T00:00:00.000Z', readings: [{ title: 'Chip rules', url: 'https://example.com/chips' }], topics: ['geopolitics', 'made-up', 'control', 'control'], invite: true, sections: [{ name: 'Office', place: 'office' }] };
	const added = ACTIONS.saveEvent(ctx(member, d), draft).events.at(-1);
	assert.deepEqual([added.kind, added.audience, added.projectId, added.topics, added.invite, added.createdBy], ['meeting', 'members', 'mm-new', ['control', 'geopolitics'], undefined, member.id]);
	// Not a social, not for a project they are not on, and not from someone who is no longer active.
	assert.equal(ACTIONS.saveEvent(ctx(member, d), { ...draft, kind: 'social' }), undefined);
	assert.equal(ACTIONS.saveEvent(ctx(member, d), { ...draft, projectId: 'mm-old' }).events.at(-1).projectId, 'mm-new');
	assert.equal(ACTIONS.saveEvent(ctx({ ...member, active: false }, d), draft), undefined);
	assert.equal(ACTIONS.saveEvent(ctx(as('fellow'), d), draft), undefined);
	// It needs a reading, and keeps one. A meeting from before that rule can still be changed.
	const none = { ...draft, readings: [] };
	assert.equal(typeof ACTIONS.saveEvent(ctx(member, d), none), 'string');
	assert.equal(typeof ACTIONS.saveEvent(ctx(member, { ...d, events: [added] }), { ...none, id: added.id }), 'string');
	assert.equal(ACTIONS.saveEvent(ctx(member, { ...d, events: [{ ...added, readings: undefined }] }), { ...none, id: added.id, title: 'Older' }).events[0].title, 'Older');
	// The Luma page the portal made stays, whatever link the form held; nobody can set one that was not made.
	const onLuma = { ...added, lumaId: 'evt-1', url: 'https://luma.com/abc' };
	const kept = ACTIONS.saveEvent(ctx(member, { ...d, events: [onLuma] }), { ...draft, id: added.id, url: '', lumaId: 'evt-2' }).events[0];
	assert.deepEqual([kept.lumaId, kept.url], ['evt-1', 'https://luma.com/abc']);
	assert.equal(ACTIONS.saveEvent(ctx(member, d), { ...draft, lumaId: 'evt-2' }).events.at(-1).lumaId, undefined);
	// Changing it cannot turn it into something for everyone.
	const mine = { ...d, events: [added] };
	const changed = ACTIONS.saveEvent(ctx(member, mine), { ...draft, id: added.id, title: 'Chips', kind: 'social', audience: 'everyone', topics: [] }).events[0];
	assert.deepEqual([changed.title, changed.kind, changed.audience, changed.projectId, changed.topics], ['Chips', 'meeting', 'members', 'mm-new', undefined]);
});

test('history: the same involvement in several terms is one line', async () => {
	const { involvement } = await import('../src/lib/portal/history.ts');
	const person = { id: 'x', name: 'X', email: '', role: 'organizer', year: '', course: '', joined: '2025-09-01', history: [{ what: 'AISF facilitator', when: 'Spring 2026' }, { what: 'AISF fellow', when: 'Fall 2025' }, { what: 'AISF facilitator', when: 'Fall 2025' }] };
	const d = { ...world, cohorts: [{ ...world.cohorts[0], facilitatorIds: ['x'] }] };
	const lines = involvement(d, person);
	assert.deepEqual(lines.find(line => line.what === 'AISF facilitator'), { what: 'AISF facilitator', when: "FA26, SP26, FA25" });
	assert.equal(lines.filter(line => line.what === 'AISF facilitator').length, 1);
});

test('an earlier membership outcome kept on a person goes to them and to exec, nobody else', () => {
	const fellow = { ...as('fellow'), applied: { at: '2025-12-31', status: 'declined' } };
	const d = { ...world, people: world.people.map(p => (p.id === fellow.id ? fellow : p)) };
	const of = viewer => view(d, viewer).people.find(p => p.id === fellow.id).applied;
	assert.deepEqual(of(fellow), fellow.applied);
	assert.deepEqual(of(as('exec')), fellow.applied);
	for (const role of ['member', 'organizer']) assert.equal(of(as(role)), undefined);
	assert.equal(of(d.people.find(p => p.role === 'fellow' && p.id !== fellow.id)), undefined);
});

test('profile: a phone number is optional, and email and Slack are each on until unchecked', () => {
	const member = { ...as('member'), phone: '(617) 555-0100' };
	const d = { ...world, people: world.people.map(p => (p.id === member.id ? member : p)) };
	const mine = db => db.people.find(p => p.id === member.id);
	const patch = { name: member.name, year: member.year, course: member.course };
	const cleared = mine(ACTIONS.updateProfile(ctx(member, d), { ...patch, phone: '', channelsOff: ['slack', 'phone'] }));
	assert.equal(cleared.phone, undefined);
	assert.deepEqual(['email', 'slack'].map(channel => notifiedBy(member, channel)), [true, true]);
	assert.deepEqual(cleared.channelsOff, ['slack']);
	assert.deepEqual(['email', 'slack'].map(channel => notifiedBy(cleared, channel)), [true, false]);
	// Saving something else leaves them as they were; checking both again turns both on.
	assert.deepEqual(mine(ACTIONS.updateProfile(ctx(cleared, d), patch)).channelsOff, ['slack']);
	assert.deepEqual(mine(ACTIONS.updateProfile(ctx(cleared, d), { ...patch, channelsOff: [] })).channelsOff, []);
	// Turning both off keeps what was set, so at least one stays on.
	assert.deepEqual(mine(ACTIONS.updateProfile(ctx(cleared, d), { ...patch, channelsOff: ['email', 'slack'] })).channelsOff, ['slack']);
});

test('a phone number goes to the person, organizers and exec, and nobody else', () => {
	const target = { ...as('member'), phone: '(617) 555-0100', channelsOff: ['email'] };
	const d = { ...world, people: world.people.map(p => (p.id === target.id ? target : p)) };
	const sent = viewer => view(d, viewer).people.find(p => p.id === target.id);
	const other = role => d.people.find(p => p.role === role && p.id !== target.id);
	for (const viewer of [target, other('organizer'), other('exec')]) assert.equal(sent(viewer).phone, target.phone);
	for (const role of ['member', 'fellow']) assert.equal(sent(other(role)).phone, undefined);
	assert.equal(sent(other('organizer')).channelsOff, undefined);
});

test('a reminder email carries every reminder, its buttons and where to turn email off', async () => {
	const { reminderEmail } = await import('../src/lib/server/portal/reminderEmail.ts');
	const one = { text: '@[a] thanked you: “<b>Thanks</b>”', note: 'Small print', action: 'Open', href: '/portal/x/?a=1&b=2', also: { action: 'Not now', href: '/portal/y/' } };
	const make = list => reminderEmail({ first: 'Sam', list, name: () => 'Alex', address: href => `https://p.example${href}`, settings: 'https://p.example/portal/account/#contact' });
	const single = make([one]);
	assert.equal(single.subject, 'Alex thanked you: “<b>Thanks</b>”');
	assert.ok(single.html.includes('&lt;b&gt;Thanks') && !single.html.includes('<b>Thanks'));
	for (const part of ['Small print', 'https://p.example/portal/x/?a=1&b=2', 'https://p.example/portal/y/', '/portal/account/#contact']) assert.ok(single.text.includes(part), part);
	assert.equal(make([one, one, one]).subject, 'MAIA: 3 things for you');
});

test('projects: marking yourself inactive is noted in the activity, and settings take a Drive folder', async () => {
	const { daysQuiet } = await import('../src/lib/portal/projects.ts');
	const { driveFolder } = await import('../src/lib/portal/model.ts');
	const exec = as('exec');
	let d = ACTIONS.proposeProject(ctx(exec), { name: 'Banner', summary: 'A new banner' });
	const id = d.projects[0].id;
	const project = db => db.projects.find(p => p.id === id);
	d = ACTIONS.logUpdate(ctx(exec, d), id, { date: '2026-11-10', hours: 2, text: 'sketches' });
	d = ACTIONS.setProjectActive(ctx(exec, d), id, false);
	const [note] = project(d).log;
	assert.deepEqual([note.status, note.hours, note.text], ['inactive', 0, 'marked themselves inactive']);
	// Saying the same thing twice adds nothing; the note is not work, only a lead or exec can remove it, and it does not count as an update.
	assert.equal(ACTIONS.setProjectActive(ctx(exec, d), id, false), undefined);
	assert.equal(project(ACTIONS.removeLogEntry(ctx(exec, d), id, note.id)).log.length, 1);
	assert.equal(daysQuiet(project(d), exec.id, new Date('2026-11-24T12:00:00Z')), 14);
	// Active again the same day: the inactive note is taken back and nothing is added.
	const sameDay = project(ACTIONS.setProjectActive(ctx(exec, d), id, true));
	assert.deepEqual([sameDay.inactiveIds.includes(exec.id), sameDay.log.length, sameDay.log.some(entry => entry.status)], [false, 1, false]);
	// On a later day it is noted.
	const later = project(ACTIONS.setProjectActive({ ...ctx(exec, d), now: () => '2026-11-25T12:00:00.000Z' }, id, true));
	assert.deepEqual([later.log[0].status, later.log.length], ['active', 3]);

	assert.equal(driveFolder('https://drive.google.com/drive/folders/1ExampleFolderId_0123456789abcdef?usp=sharing'), '1ExampleFolderId_0123456789abcdef');
	assert.equal(typeof ACTIONS.setProjectFacts(ctx(exec, d), id, { slack: 'banner', drive: 'https://example.com/folder' }), 'string');
	const saved = project(ACTIONS.setProjectFacts(ctx(exec, d), id, { slack: 'banner', drive: 'https://drive.google.com/drive/folders/1ExampleFolderId_0123456789abcdef' }));
	assert.deepEqual(Object.keys(saved.facts), ['slack', 'drive']);
});

test('member meetings: two a month, counted from check-ins at meetings held so far', async () => {
	const { MEETINGS_PER_MONTH, isMeeting, lastMonths, monthOf, monthRecord, seesMeetings } = await import('../src/lib/portal/meetings.ts');
	const event = (id, start, extra = {}) => ({ id, title: 'Member meeting', start, audience: 'members', source: 'portal', kind: 'meeting', ...extra });
	const d = {
		events: [event('a', '2026-11-03T23:00:00.000Z'), event('b', '2026-11-10T23:00:00.000Z'), event('c', '2026-11-24T23:00:00.000Z'), event('s', '2026-11-12T23:00:00.000Z', { kind: 'social', title: 'Pizza' })],
		checkins: { a: ['x'], b: ['x', 'y'], c: ['x'], s: ['y'] }
	};
	const now = new Date('2026-11-20T12:00:00.000Z');
	assert.equal(MEETINGS_PER_MONTH, 2);
	assert.equal(monthOf('2026-11-01T02:00:00.000Z'), '2026-10', 'months are Eastern');
	assert.deepEqual(lastMonths(3, new Date('2027-01-10T12:00:00.000Z')), ['2027-01', '2026-12', '2026-11']);
	assert.deepEqual([monthRecord(d, 'x', '2026-11', d.events, now).held, monthRecord(d, 'x', '2026-11', d.events, now).attended], [2, 2], 'a meeting still to come is not held');
	assert.equal(monthRecord(d, 'x', '2026-11', d.events, now).met, true);
	assert.equal(monthRecord(d, 'y', '2026-11', d.events, now).met, false, 'a social does not count');
	assert.equal(isMeeting({ ...event('k', '2026-11-03'), kind: undefined, source: 'calendar' }), true);
	assert.equal(seesMeetings({ role: 'member' }), true);
	assert.equal(seesMeetings({ role: 'member', active: false }), false);
	assert.equal(seesMeetings({ role: 'fellow' }), false);
});

test('an AISF director gives their own stance on an application; a refresh keeps it', () => {
	const director = as('organizer');
	const d = { ...world, projects: world.projects.map(p => (p.tool === 'aisf' ? { ...p, leadIds: [...p.leadIds, director.id] } : p)) };
	const id = d.applications[0].id;
	assert.equal(ACTIONS.rateApplication(ctx(as('member'), d), id, 'Accept'), undefined);
	const rated = ACTIONS.rateApplication(ctx(director, d), id, 'Strong accept');
	assert.deepEqual(rated.applications[0].detail.reviews, [{ by: director.id, stance: 'Strong accept', portal: true }]);
	assert.deepEqual(ACTIONS.rateApplication(ctx(director, rated), id, '').applications[0].detail.reviews, []);
	assert.equal(view(rated, as('member')).applications.length, 0);
});

test('cohort Slack channels: facilitators get both, fellows only their own cohort\'s', () => {
	const cohort = world.cohorts[0];
	const d = { ...world, cohorts: world.cohorts.map(c => ({ ...c, channels: { cohort: { name: `aisf-${c.id}`, id: 'C0000000001' }, facilitators: { name: `fac-${c.id}`, id: 'C0000000002' } } })) };
	const facilitator = d.people.find(p => cohort.facilitatorIds.includes(p.id));
	const fellow = d.people.find(p => p.cohortId === cohort.id && p.role === 'fellow');
	const other = d.cohorts.find(c => c.id !== cohort.id && !c.facilitatorIds.includes(facilitator.id));
	assert.deepEqual(Object.keys(view(d, facilitator).cohorts.find(c => c.id === cohort.id).channels), ['cohort', 'facilitators']);
	assert.deepEqual(view(d, fellow).cohorts.find(c => c.id === cohort.id).channels, { cohort: { name: `aisf-${cohort.id}`, id: 'C0000000001' } });
	assert.equal(view(d, fellow).cohorts.find(c => c.id !== cohort.id).channels, undefined);
	if (other && !directsAisf(d, facilitator)) assert.equal(view(d, facilitator).cohorts.find(c => c.id === other.id).channels, undefined);
});

test('a Slack channel link gives its id', async () => {
	const { slackId, slackUrl } = await import('../src/lib/portal/model.ts');
	assert.equal(slackId('https://maia.slack.com/archives/C0000000003'), 'C0000000003');
	assert.equal(slackId('https://maia.slack.com/archives/C0000000003/p1700000000'), 'C0000000003');
	assert.equal(slackId('C0000000003'), 'C0000000003');
	assert.equal(slackId('aisf-facilitators'), '');
	assert.equal(slackUrl('C0000000003'), 'https://slack.com/app_redirect?channel=C0000000003');
});

test('button labels sit centred: no button gets different padding above and below its label', async () => {
	// The label is centred by the box alone. Uneven padding nudged it off centre more than once, so it is not allowed.
	const { readFileSync, readdirSync, statSync } = await import('node:fs');
	const { join } = await import('node:path');
	const files = [];
	const walk = dir => { for (const name of readdirSync(dir)) { const path = join(dir, name); statSync(path).isDirectory() ? walk(path) : /\.(svelte|css)$/.test(path) && files.push(path); } };
	walk('src/routes/portal');
	walk('src/lib/portal');
	const uneven = [];
	for (const file of files) {
		const text = readFileSync(file, 'utf8');
		const styles = file.endsWith('.css') ? text : (text.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? '');
		for (const [, selector, body] of styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			if (!/button|p-btn/.test(selector)) continue;
			for (const [, value] of body.matchAll(/(?:^|;)\s*padding\s*:\s*([^;]+)/g)) {
				const parts = value.trim().split(/\s+/);
				if ((parts.length === 3 || parts.length === 4) && parts[0] !== parts[2]) uneven.push(`${file}: ${selector.trim()} { padding: ${value.trim()} }`);
			}
			if (/padding-(top|bottom)\s*:/.test(body)) uneven.push(`${file}: ${selector.trim()} sets padding-top or padding-bottom`);
		}
	}
	const { css, CURRENT } = await import('../src/lib/portal/design.ts');
	for (const rule of css(CURRENT).match(/\.portal \.p-btn(\.small)? \{[^}]*\}/g) ?? []) {
		const value = rule.match(/padding:\s*([^;]+)/)?.[1].trim().split(/\s+/) ?? [];
		if ((value.length === 3 || value.length === 4) && value[0] !== value[2]) uneven.push(`design.ts: ${rule}`);
	}
	assert.deepEqual(uneven, []);
});

test('facilitator reflections reach that cohort’s facilitators, AISF directors and exec, nobody else', () => {
	const world = seed();
	const cohort = world.cohorts[0];
	const reflection = { id: 'r1', by: cohort.facilitatorIds[0], cohortId: cohort.id, week: 1, discussion: 6, pacing: 5, engagement: 6, notes: 'went well', at: '2026-10-01' };
	const wrote = { ...world, reflections: [reflection] };
	const own = wrote.people.find(p => cohort.facilitatorIds.includes(p.id));
	const other = wrote.people.find(p => p.role === 'organizer' && !p.titles?.length && !cohort.facilitatorIds.includes(p.id));
	const fellow = wrote.people.find(p => p.cohortId === cohort.id);
	assert.equal(view(wrote, own).reflections.length, 1);
	assert.equal(view(wrote, other).reflections.length, 0);
	assert.equal(view(wrote, fellow).reflections.length, 0);
	assert.equal(view(wrote, wrote.people.find(p => p.role === 'exec')).reflections.length, 1);
});

// --- Example accounts and real accounts never meet ---------------------------------

const { canEditEvent } = await import('../src/lib/portal/events.ts');
const { world: side, merge } = await import('../src/lib/server/portal/worlds.ts');

test('real accounts are sent no example record, and example accounts nothing real', () => {
	const exec = as('exec');
	const project = world.projects[0];
	const examples = [
		{ ...exec, id: 'example-exec', name: 'Example exec', email: 'example-exec@example.org', cohortId: undefined },
		{ ...as('fellow'), id: 'example-fellow', name: 'Example fellow 1', email: 'example-fellow@example.org', cohortId: 'Example' }
	];
	const d = {
		...world,
		people: [...world.people, ...examples],
		cohorts: [...world.cohorts, { ...world.cohorts[0], id: 'Example', facilitatorIds: ['example-exec'] }],
		forms: [...world.forms, { ...(world.forms[0] ?? {}), id: 'example-form', personId: 'example-fellow', cohortId: 'Example', week: 1 }],
		projects: world.projects.map(p => (p.id === project.id ? { ...p, contributorIds: [...p.contributorIds, 'example-fellow'], log: [{ id: 'x1', authorId: 'example-fellow', date: '2026-11-01', hours: 1, text: 'Example work', at: '2026-11-01T12:00:00Z' }, ...p.log] } : p))
	};
	// A made-up entry under a real person's name is shown to nobody, and kept.
	d.projects = d.projects.map(p => (p.id === project.id ? { ...p, log: [{ id: 'example-made-up', authorId: exec.id, date: '2026-11-02', hours: 1, text: 'Made up', at: '2026-11-02T12:00:00Z' }, ...p.log] } : p));
	const real = JSON.stringify(view(d, exec));
	assert.doesNotMatch(real, /example-|"Example"/);
	const sandbox = view(d, examples[0]);
	assert.deepEqual(sandbox.people.map(p => p.id).sort(), ['example-exec', 'example-fellow']);
	const text = JSON.stringify(sandbox);
	for (const person of world.people) assert.ok(!text.includes(person.email), `${person.name} is not sent to an example account`);
	assert.deepEqual(sandbox.cohorts.map(c => c.id), ['Example']);
	assert.deepEqual(sandbox.projects.map(p => [p.id, p.contributorIds, p.links, p.log.length]), [[project.id, ['example-fellow'], [], 1]]);

	// An exec using View as keeps the real member meetings, with nobody's name, and can change none of them.
	const chips = { id: 'mm', title: 'Chips', start: '2027-02-10T00:00:00.000Z', source: 'portal', kind: 'meeting', audience: 'members', createdBy: exec.id, sections: [{ id: 's', name: 'Office', place: 'office' }], signups: [{ personId: exec.id, sectionId: 's', at: '2027-01-01T00:00:00.000Z' }] };
	const met = { ...d, events: [...d.events, chips] };
	assert.ok(!view(met, examples[0]).events.some(event => event.id === 'mm'), 'not with the example password');
	const [shown] = view(met, examples[0], true).events.filter(event => event.id === 'mm');
	assert.deepEqual([shown.title, shown.createdBy, shown.signups], ['Chips', undefined, []]);
	assert.ok(!view(met, examples[1], true).events.some(event => event.id === 'mm'), 'a fellow does not see member meetings');
	assert.equal(canEditEvent(met, examples[0], shown), false);
	assert.equal(canEditEvent(met, examples[0], { ...shown, createdBy: 'example-exec' }), true);

	// An example account's change reaches example records only.
	const changed = side(d, true);
	const tried = {
		...changed,
		people: [...changed.people.map(p => (p.id === 'example-fellow' ? { ...p, name: 'Renamed' } : p)), { ...exec, id: 'intruder' }],
		projects: changed.projects.map(p => ({ ...p, name: 'Hijacked', contributorIds: [] })),
		cohorts: []
	};
	const after = merge(d, tried, true);
	assert.equal(after.people.find(p => p.id === 'example-fellow').name, 'Renamed');
	assert.equal(after.people.find(p => p.id === 'intruder'), undefined);
	assert.equal(after.people.length, d.people.length);
	const kept = after.projects.find(p => p.id === project.id);
	assert.equal(kept.name, project.name);
	assert.deepEqual(kept.contributorIds, project.contributorIds, 'the example left; the real people stay');
	assert.deepEqual(after.cohorts.map(c => c.id), world.cohorts.map(c => c.id), 'real cohorts stay; the example cohort went');

	// A real account's change to a project keeps the example people it was never sent.
	const mine = side(d, false);
	const renamed = merge(d, { ...mine, projects: mine.projects.map(p => (p.id === project.id ? { ...p, name: 'New name' } : p)) }, false);
	const both = renamed.projects.find(p => p.id === project.id);
	assert.equal(both.name, 'New name');
	assert.ok(both.contributorIds.includes('example-fellow'));
	assert.equal(both.log.filter(entry => entry.authorId === 'example-fellow').length, 1);
	assert.ok(both.log.some(entry => entry.id === 'example-made-up'));
	assert.ok(!JSON.stringify(sandbox).includes('Made up'));
	assert.ok(renamed.people.some(p => p.id === 'example-fellow'));
	assert.deepEqual(merge(d, mine, false).projects, d.projects, 'nothing changed, nothing rewritten');
});

// --- Personal check-in codes and checking in --------------------------------------

const { codeFor, personKey, readCode, STEP_MS } = await import('../src/lib/portal/qr.ts');

test('a check-in code names its person, changes every two minutes and cannot be forged', async () => {
	const secret = 'test-secret';
	const now = Date.UTC(2026, 10, 30, 18);
	const code = await codeFor(await personKey(secret, 'abc'), 'abc', now);
	assert.equal(await readCode(secret, code, now), 'abc');
	assert.equal(await readCode(secret, code, now + STEP_MS), 'abc', 'a little clock difference is fine');
	assert.equal(await readCode(secret, code, now + 5 * STEP_MS), null, 'an old screenshot stops working');
	assert.notEqual(await codeFor(await personKey(secret, 'abc'), 'abc', now + STEP_MS), code);
	assert.equal(await readCode('other-secret', code, now), null);
	// Someone's own key draws only their code: swapping the name breaks the signature.
	assert.equal(await readCode(secret, code.replace(':abc:', ':xyz:'), now), null);
	const forged = await codeFor(await personKey(secret, 'abc'), 'xyz', now);
	assert.equal(await readCode(secret, forged, now), null);
	assert.equal(await readCode(secret, 'https://example.com', now), null);
});

test('checking in twice changes nothing, and only organizers or the event’s project check people in', () => {
	const organizer = as('organizer') ?? as('exec');
	const fellow = as('fellow');
	const once = ACTIONS.checkIn(ctx(organizer), 'event-x', fellow.id);
	assert.deepEqual(once.checkins['event-x'], [fellow.id]);
	assert.equal(ACTIONS.checkIn(ctx(organizer, once), 'event-x', fellow.id), undefined);
	assert.equal(ACTIONS.checkIn(ctx(fellow), 'event-x', fellow.id), undefined);
	assert.equal(ACTIONS.checkIn(ctx(organizer), 'event-x', 'nobody'), undefined);
});

// --- Atlas, the reminder bot ----------------------------------------------------------

const { reminders, named } = await import('../src/lib/portal/atlas.ts');
const { sessionOf } = await import('../src/lib/portal/aisf.ts');

test('Atlas reminds facilitators and fellows the day before a session', () => {
	const cohort = world.cohorts.find(c => c.facilitatorIds.length && world.people.some(p => p.cohortId === c.id));
	const session = sessionOf(world, cohort.id, 3);
	const before = new Date(new Date(session.start).getTime() - 20 * 3600 * 1000);
	const list = reminders(world, before).filter(r => r.kind === 'sessions' && r.key.startsWith(`session:${cohort.id}:3:`));
	const fellows = world.people.filter(p => p.cohortId === cohort.id).map(p => p.id);
	for (const id of [...cohort.facilitatorIds, ...fellows]) assert.ok(list.some(r => r.personId === id), `${id} is reminded`);
	assert.match(list.find(r => r.personId === cohort.facilitatorIds[0]).text, /^Tomorrow you are facilitating/);
	// Two days before, nothing yet; once it has started, nothing.
	assert.equal(reminders(world, new Date(new Date(session.start).getTime() - 48 * 3600 * 1000)).filter(r => r.key.startsWith(`session:${cohort.id}:3:`)).length, 0);
	assert.equal(reminders(world, new Date(new Date(session.start).getTime() + 60000)).filter(r => r.key.startsWith(`session:${cohort.id}:3:`)).length, 0);
	// Keys are stable, so the server sends each once. (The list of fellows who applied carries its day: see its own test.)
	const steady = (at) => reminders(world, at).map(r => r.key).filter(key => !key.startsWith('fellowapps:'));
	assert.deepEqual(steady(before), steady(new Date(before.getTime() + 3600 * 1000)).filter(key => steady(before).includes(key)));
});

test('Atlas gives every reminder a button, and asks the other facilitators when a session needs cover', () => {
	const cohort = world.cohorts.find(c => c.facilitatorIds.length && world.people.some(p => p.cohortId === c.id));
	const session = sessionOf(world, cohort.id, 3);
	const dayBefore = new Date(new Date(session.start).getTime() - 20 * 3600 * 1000);
	for (const reminder of reminders(world, dayBefore)) assert.ok(reminder.action && reminder.href.startsWith('/portal/'), reminder.key);
	const facilitator = reminders(world, dayBefore).find(r => r.key === `session:${cohort.id}:3:${cohort.facilitatorIds[0]}`);
	assert.deepEqual([facilitator.action, facilitator.also.action], ['Take attendance', 'I can’t make it']);
	const fellow = reminders(world, dayBefore).find(r => r.key.startsWith(`session:${cohort.id}:3:`) && !cohort.facilitatorIds.includes(r.personId));
	assert.deepEqual([fellow.action, fellow.also.action], ['Show my check-in code', 'Schedule a make-up']);
	// The sentence says what the week covers and who else; people are written by id for the sender to link.
	assert.match(facilitator.text, /week 3, Alignment via Written Principles, .*\d+ fellows? expected\.$/);
	assert.equal(facilitator.note, undefined);
	assert.ok(fellow.text.includes(`@[${cohort.facilitatorIds[0]}]`));
	assert.equal(named('With @[a] and @[b].', id => id.toUpperCase()), 'With A and B.');

	// Asking for cover reaches facilitators of other cohorts, never the cohort's own, and stops once someone takes it.
	const away = world.people.find(p => p.id === cohort.facilitatorIds[0]);
	const other = world.people.find(p => !cohort.facilitatorIds.includes(p.id) && world.cohorts.some(c => c.facilitatorIds.includes(p.id)));
	const threeDays = new Date(new Date(session.start).getTime() - 72 * 3600 * 1000);
	const cover = d => reminders(d, threeDays).filter(r => r.key.startsWith(`cover:${cohort.id}:3:`));
	assert.equal(cover(world).length, 0);
	let d = ACTIONS.requestCover(ctx(away, world), cohort.id, 3, true);
	assert.ok(cover(d).length);
	assert.ok(cover(d)[0].text.endsWith(`@[${away.id}] can’t make it.`));
	assert.ok(cover(d).every(r => r.action === 'I’ll cover it' && !cohort.facilitatorIds.includes(r.personId)));
	assert.equal(reminders(d, new Date(new Date(session.start).getTime() - 9 * 24 * 3600 * 1000)).filter(r => r.key.startsWith('cover:')).length, 0);
	if (cover(d).some(r => r.personId === other.id)) {
		d = ACTIONS.coverSession(ctx(other, d), cohort.id, 3, true);
		assert.equal(cover(d).length, 0);
	}
	assert.equal(cover(ACTIONS.requestCover(ctx(away, d), cohort.id, 3, false)).length, 0);
});

test('Atlas follows a cover request through, confirms make-ups, and tells an absent fellow while a session is left', () => {
	const cohort = world.cohorts.find(c => c.facilitatorIds.length && world.people.some(p => p.cohortId === c.id));
	const start = new Date(sessionOf(world, cohort.id, 3).start).getTime();
	const away = world.people.find(p => p.id === cohort.facilitatorIds[0]);
	const other = world.people.find(p => !cohort.facilitatorIds.includes(p.id) && world.cohorts.some(c => c.facilitatorIds.includes(p.id)));
	const director = { ...as('organizer'), id: 'the-director' };
	const led = world.projects.map(p => (p.tool === 'aisf' ? { ...p, leadIds: [...p.leadIds, director.id] } : p));
	let d = ACTIONS.requestCover(ctx(away, { ...world, people: [...world.people, director], projects: led }), cohort.id, 3, true);
	const at = hours => reminders(d, new Date(start - hours * 3600 * 1000));
	// Directors hear only the day before, and only while nobody has taken it.
	assert.ok(!at(72).some(r => r.key.startsWith('uncovered:')));
	assert.ok(at(20).some(r => r.key === `uncovered:${cohort.id}:3:the-director`));
	d = ACTIONS.coverSession(ctx(other, d), cohort.id, 3, true);
	assert.ok(!at(20).some(r => r.key.startsWith('uncovered:')));
	const covered = at(20).find(r => r.key.startsWith('covered:'));
	assert.equal(covered.personId, away.id);
	assert.ok(covered.text.startsWith(`@[${other.id}] is covering cohort ${cohort.id} for you`));
	// Cover that was asked for is taken once: a second facilitator is told who has it.
	const third = world.people.find(p => p.id !== other.id && !cohort.facilitatorIds.includes(p.id) && world.cohorts.some(c => c.facilitatorIds.includes(p.id)));
	if (third) assert.equal(ACTIONS.coverSession(ctx(third, d), cohort.id, 3, true), `${other.name} is already covering this session.`);

	// A make-up, until its session starts.
	const fellow = world.people.find(p => p.cohortId && p.cohortId !== cohort.id);
	d = { ...world, switches: [...world.switches, { id: 'move-1', personId: fellow.id, kind: 'makeup', week: 3, from: fellow.cohortId, to: cohort.id, reason: '', status: 'approved', at: '2026-01-01' }] };
	assert.match(at(60).find(r => r.key === 'makeup:move-1').text, new RegExp(`^You are making up week 3 with cohort ${cohort.id}: `));
	assert.ok(!at(-1).some(r => r.key === 'makeup:move-1'));

	// Absent, while another cohort still meets that week; not once a make-up is arranged.
	const mine = world.people.find(p => p.cohortId === cohort.id);
	d = { ...world, register: [...world.register.filter(r => !(r.personId === mine.id && r.week === 3)), { personId: mine.id, week: 3, status: 'absent', by: away.id }] };
	const lastOther = Math.max(...world.cohorts.filter(c => c.id !== cohort.id).map(c => new Date(sessionOf(world, c.id, 3).start).getTime()));
	assert.ok(reminders(d, new Date(lastOther - 3600 * 1000)).some(r => r.key === `absent:3:${mine.id}`));
	assert.ok(!reminders(d, new Date(lastOther + 3600 * 1000)).some(r => r.key === `absent:3:${mine.id}`));
});

test('once topics are on, Atlas tells members who picked one about a meeting on it, the day before', () => {
	const active = world.people.filter(p => p.role === 'member' && !p.id.startsWith('example-') && p.active !== false);
	const [keen, bored, host] = active;
	const fellow = world.people.find(p => p.role === 'fellow' && !p.id.startsWith('example-'));
	const people = world.people.map(p => (p === keen || p === fellow ? { ...p, interests: ['geopolitics', 'control'] } : p === bored ? { ...p, interests: ['misuse'] } : p));
	const meeting = extra => ({ id: 'meet-1', title: 'Do chip export controls work?', start: '2030-01-06T00:00:00Z', audience: 'members', source: 'portal', kind: 'meeting', createdBy: host.id,
		sections: [{ id: 's', name: 'Office', place: 'office' }], topics: ['governance', 'geopolitics'], readings: [{ title: 'Chip rules' }, { title: 'Distillation' }], ...extra });
	const due = (extra, now = '2030-01-05T01:00:00Z', on = true) => reminders({ ...world, people, events: [meeting(extra)] }, new Date(now), undefined, undefined, undefined, on).filter(r => r.key.startsWith('meeting:meet-1:'));

	const told = due({ url: 'https://luma.com/abc' });
	assert.deepEqual(told.map(r => r.personId).sort(), [keen.id, host.id].sort());
	const message = told.find(r => r.personId === keen.id);
	assert.equal(message.text, 'There’s a member meeting about governance and geopolitics tomorrow, Saturday 7:00 PM! Join us at the MAIA office (CIC) to talk about Chip rules and Distillation.');
	assert.deepEqual([message.action, message.href], ['Register here', 'https://luma.com/abc']);
	assert.match(message.note, /^“Do chip export controls work\?”\. You picked geopolitics /);
	assert.equal(due({}).find(r => r.personId === keen.id).href, '/portal/meetings/', 'with no link, they register in the portal');
	assert.match(due({}, '2030-01-05T14:00:00Z').find(r => r.personId === keen.id).text, / today, Saturday/);
	// Someone signed up already is reminded, not asked to register; and with no topics everyone is told, as before.
	const signed = due({ signups: [{ personId: keen.id, sectionId: 's', at: '1' }] });
	assert.deepEqual(signed.map(r => [r.personId, r.action]), [[keen.id, 'Open meeting']]);
	assert.ok(due({ topics: undefined }).some(r => r.personId === bored.id));
	// While topics are off, a meeting with them is announced like any other, with nothing said about picking.
	const off = due({}, undefined, false);
	assert.deepEqual(off, due({ topics: undefined }, undefined, false));
	assert.ok(off.some(r => r.personId === bored.id) && off.every(r => !/You picked/.test(r.note ?? '')));

	// Picked in the profile: only topics that exist, and nobody else is sent them.
	const d = ACTIONS.updateProfile(ctx(keen), { name: keen.name, year: keen.year, course: keen.course, interests: ['control', 'made-up'] });
	assert.deepEqual(d.people.find(p => p.id === keen.id).interests, ['control']);
	assert.equal(view(d, bored).people.find(p => p.id === keen.id).interests, undefined);
});

test('Atlas marks news and seats so the sender can tell old from new, and offers two answers where there are two', () => {
	// News carries its flag; the sender records what is already true on its first run.
	const member = world.people.find(p => p.cohortId);
	const d = { ...world, membership: [...world.membership, { id: 'app-1', personId: member.id, name: member.name, email: member.email, answers: [], status: 'approved', at: '2026-01-01', reviews: [] }] };
	const news = reminders(d).find(r => r.key === 'member:app-1');
	assert.equal(news.news, true);
	assert.equal(news.text, 'Your membership application is approved. Congratulations!');
	assert.ok(reminders(world).filter(r => r.key.startsWith('joined:')).every(r => r.news));

	// A seat: waiting is only recorded; once that record exists and they have a seat, they are told.
	const now = new Date('2030-01-01T12:00:00Z');
	const [a, b] = world.people.filter(p => !p.id.startsWith('example-'));
	const meeting = signups => ({ id: 'meet-1', title: 'Reading group', start: '2030-01-05T21:00:00Z', audience: 'members', source: 'portal', kind: 'meeting',
		sections: [{ id: 's', name: 'Office', place: 'office', capacity: 1 }], signups });
	const full = { ...world, events: [meeting([{ personId: a.id, sectionId: 's', at: '1' }, { personId: b.id, sectionId: 's', at: '2' }])] };
	const waiting = reminders(full, now).find(r => r.key === `waiting:meet-1:${b.id}`);
	assert.equal(waiting.silent, true);
	const freed = { ...world, events: [meeting([{ personId: b.id, sectionId: 's', at: '2' }])] };
	assert.ok(!reminders(freed, now).some(r => r.key.startsWith('seat:')));
	const seat = reminders(freed, now, () => freed, new Set([`waiting:meet-1:${b.id}`])).find(r => r.key === `seat:meet-1:${b.id}`);
	assert.deepEqual([seat.action, seat.also.action], ['Open meeting', 'Give up my seat']);

	// A quiet project: log, or step back.
	const nudge = reminders(world).find(r => r.kind === 'projectUpdate');
	if (nudge) {
		assert.match(nudge.text, /^You have not logged activity on .* for \d+ days\. Log your activity, or mark yourself inactive on the project\. If nothing is logged in \d+ days, you will be marked inactive\.$/);
		assert.deepEqual([nudge.action, nudge.also.action], ['Log activity', 'Mark myself inactive']);
	}
});

test('Atlas asks for the week’s form once the session is over, and tells whoever added an event how many came', () => {
	const cohort = world.cohorts.find(c => c.facilitatorIds.length && world.people.some(p => p.cohortId === c.id));
	const fellow = world.people.find(p => p.cohortId === cohort.id);
	const session = sessionOf(world, cohort.id, 3);
	const d = { ...world, forms: world.forms.filter(f => !(f.personId === fellow.id && f.week === 3)) };
	const form = at => reminders(d, new Date(at)).filter(r => r.personId === fellow.id && r.kind === 'attendanceForm');
	const end = new Date(session.end).getTime();
	assert.equal(form(new Date(session.start).getTime() - 3600 * 1000).length, 0);
	assert.equal(form(end + 30 * 60000).length, 0);
	assert.equal(form(end + 90 * 60000).length, 1);

	const organizer = as('organizer');
	const event = { id: 'social-1', title: 'Board games', start: '2030-01-05T21:00:00Z', end: '2030-01-05T23:00:00Z', audience: 'members', source: 'portal', kind: 'social', createdBy: organizer.id };
	const held = { ...world, events: [event], checkins: { 'social-1': [fellow.id, organizer.id] }, rsvps: { 'social-1': [fellow.id, organizer.id, 'x'] } };
	const after = at => reminders(held, new Date(at)).find(r => r.key === 'after:social-1');
	assert.equal(after('2030-01-05T22:00:00Z'), undefined);
	assert.equal(after('2030-01-06T00:00:00Z').text, '2 of 3 who signed up checked in at Board games.');
	assert.equal(after('2030-01-07T00:00:00Z'), undefined);
});

test('Once an event is over, the people who ran it are asked for photos', () => {
	const [lead, helper, fellow] = [{ id: 'ph-lead', name: 'Lee Lead', email: '', role: 'organizer' }, { id: 'ph-help', name: 'Hal Helper', email: '', role: 'organizer' }, { id: 'ph-fellow', name: 'Fay Fellow', email: '', role: 'fellow' }];
	const project = (id, name, leadIds, contributorIds) => ({ ...world.projects[0], id, name, status: 'active', tool: undefined, leadIds, contributorIds, inactiveIds: [], log: [] });
	const d = { ...world, people: [lead, helper, fellow], cohorts: [], register: [], switches: [], membership: [], thanks: [], projects: [project('ph-speakers', 'Speaker events', [], [helper.id, fellow.id]), project('ph-socials', 'Socials', [lead.id], [helper.id])], events: [] };
	const event = { id: 'ph-1', title: 'Board games', start: '2030-01-05T21:00:00Z', end: '2030-01-05T23:00:00Z', audience: 'members', source: 'portal', kind: 'social', projectId: 'ph-socials', createdBy: helper.id };
	const asked = (events, calendar, at = '2030-01-06T00:00:00Z') => reminders({ ...d, events }, new Date(at), undefined, undefined, calendar).filter(r => r.key.startsWith('photos:'));
	// Whoever added it and the project's lead, from its end until three days after.
	assert.deepEqual(asked([event]).map(r => r.personId).sort(), [helper.id, lead.id].sort());
	assert.ok(asked([event]).every(r => r.open), 'it goes out while other reminders are held');
	assert.equal(asked([event], [], '2030-01-05T22:00:00Z').length, 0);
	assert.equal(asked([event], [], '2030-01-09T00:00:00Z').length, 0);
	// A calendar event goes by its title; a project with no lead is everyone on it who is an organizer.
	const talk = { id: 'cal-1', title: '[Speaker Event] Ada Lovelace', start: event.start, end: event.end, audience: 'everyone', source: 'calendar' };
	const [only, ...more] = asked([], [talk]);
	assert.equal(only.personId, helper.id);
	assert.equal(more.length, 0);
	assert.notEqual(only.href, asked([event])[0].href, 'speaker events have their own folder');
	assert.equal(asked([], [{ ...talk, title: 'Rock climbing' }]).length, 0);
	// Not deadlines, nor a project's own sessions.
	assert.equal(asked([], [{ ...talk, start: '2030-01-05', end: '2030-01-06' }]).length, 0);
	assert.equal(asked([{ ...event, invite: true }]).length, 0);
});

test('Atlas says what one press in Slack does, and the change is one the portal allows that person', () => {
	const cohort = world.cohorts.find(c => c.facilitatorIds.length && world.people.some(p => p.cohortId === c.id));
	const session = sessionOf(world, cohort.id, 3);
	const threeDays = new Date(new Date(session.start).getTime() - 72 * 3600 * 1000);
	const facilitator = world.people.find(p => p.id === cohort.facilitatorIds[0]);
	// Can you run it: each answer is a press, and making it stops the question.
	const unsaid = { ...world, cohorts: world.cohorts.map(c => (c.id === cohort.id ? { ...c, confirmed: [], away: [] } : c)) };
	const asked = d => reminders(d, threeDays).find(r => r.personId === facilitator.id && r.ask === `run:${cohort.id}:3`);
	const run = asked(unsaid);
	assert.deepEqual([run.do.name, run.do.args, run.also.do.args], ['answerSession', [cohort.id, 3, 'yes'], [cohort.id, 3, 'no']]);
	assert.equal(run.also.do.then.action, 'Ask for cover');
	assert.equal(asked(ACTIONS[run.do.name](ctx(facilitator, unsaid), ...run.do.args)), undefined);
	// Cover: one press takes the session.
	const needs = ACTIONS.requestCover(ctx(facilitator, world), cohort.id, 3, true);
	const cover = reminders(needs, threeDays).find(r => r.key.startsWith(`cover:${cohort.id}:3:`));
	assert.deepEqual([cover.action, cover.do.name, cover.do.args], ['I’ll cover it', 'coverSession', [cohort.id, 3, true]]);
	const taken = ACTIONS[cover.do.name](ctx(world.people.find(p => p.id === cover.personId), needs), ...cover.do.args);
	assert.ok(taken.cohorts.find(c => c.id === cohort.id).covers.some(item => item.week === 3 && item.personId === cover.personId));
	// A quiet project: stepping back is a press, logging is not (it needs words).
	const nudge = reminders(world).find(r => r.kind === 'projectUpdate');
	if (nudge) assert.deepEqual([nudge.do, nudge.also.do.name], [undefined, 'setProjectActive']);
	// Giving up a seat asks first.
	const b = world.people.find(p => !p.id.startsWith('example-'));
	const freed = { ...world, events: [{ id: 'meet-1', title: 'Reading group', start: '2030-01-05T21:00:00Z', audience: 'members', source: 'portal', kind: 'meeting',
		sections: [{ id: 's', name: 'Office', place: 'office', capacity: 1 }], signups: [{ personId: b.id, sectionId: 's', at: '2' }] }] };
	const seat = reminders(freed, new Date('2030-01-01T12:00:00Z'), () => freed, new Set([`waiting:meet-1:${b.id}`])).find(r => r.key === `seat:meet-1:${b.id}`);
	assert.deepEqual([seat.do, seat.also.do.name, seat.also.do.confirm.title], [undefined, 'registerSection', 'Give up your seat?']);
});

test('Atlas writes exec a note on Monday when something is waiting, and welcomes a fellow to their cohort', () => {
	const exec = as('exec');
	const applicant = world.people.find(p => p.cohortId);
	const d = { ...world, membership: [{ id: 'app-9', personId: applicant.id, name: applicant.name, email: applicant.email, answers: [], status: 'pending', at: '2026-01-01', reviews: [] }],
		projects: world.projects.map(p => ({ ...p, status: p.status === 'proposed' ? 'active' : p.status })) };
	const note = at => reminders(d, new Date(at)).filter(r => r.key.startsWith('brief:'));
	// 2026-12-07 is a Monday; the day is Eastern.
	assert.equal(note('2026-12-06T18:00:00Z').length, 0);
	const monday = note('2026-12-07T15:00:00Z');
	assert.ok(monday.length && monday.every(r => world.people.find(p => p.id === r.personId).role === 'exec'));
	const mine = monday.find(r => r.personId === exec.id);
	assert.equal(mine.key, `brief:2026-12-07:${exec.id}`);
	assert.match(mine.text, /^This week at MAIA:\n• 1 member application is waiting for review\./);
	assert.deepEqual([mine.action, mine.also.action, mine.news], ['Review applications', 'Open the portal', true]);
	// Nothing waiting, no note.
	assert.equal(reminders({ ...d, membership: [], cohorts: d.cohorts.map(c => ({ ...c, away: [] })), people: d.people.map(p => ({ ...p, roleSince: undefined })) }, new Date('2026-12-07T15:00:00Z')).filter(r => r.key.startsWith('brief:')).length, 0);

	// A fellow in a cohort with a session still to come is welcomed once (news), facilitators are not.
	const cohort = world.cohorts.find(c => c.facilitatorIds.length && world.people.some(p => p.cohortId === c.id));
	const fellow = world.people.find(p => p.cohortId === cohort.id && !cohort.facilitatorIds.includes(p.id));
	const before = new Date(new Date(sessionOf(world, cohort.id, 3).start).getTime() - 72 * 3600 * 1000);
	const welcome = reminders(world, before).find(r => r.key === `welcome:${cohort.id}:${fellow.id}`);
	assert.equal(welcome.news, true);
	assert.match(welcome.text, new RegExp(`^Welcome to AISF\\. You are in cohort ${cohort.id} with @\\[${cohort.facilitatorIds[0]}\\].*Your next session is .* at .*: week 3`));
	assert.ok(!reminders(world, before).some(r => r.key.startsWith('welcome:') && cohort.facilitatorIds.includes(r.personId)));
	assert.ok(!reminders(world, new Date('2040-01-01')).some(r => r.key.startsWith('welcome:')));
});

test('Atlas lists a facilitator’s fellows who applied and wait on their feedback: once, then only when another applies', () => {
	const cohort = world.cohorts[0];
	const [facilitator] = cohort.facilitatorIds;
	const fellows = world.people.filter(p => p.cohortId === cohort.id && !cohort.facilitatorIds.includes(p.id));
	const apply = (p, at, extra = {}) => ({ id: `app-${p.id}`, personId: p.id, name: p.name, email: p.email, answers: [], status: 'pending', at, reviews: [], ...extra });
	const now = new Date('2026-11-10T15:00:00Z');
	const d = { ...world, membership: [apply(fellows[0], '2026-11-09T12:00:00Z'), apply(fellows[1], '2026-11-08T12:00:00Z'), apply(fellows[2], '2026-11-07T12:00:00Z', { context: [{ by: facilitator, ratings: {}, note: 'Engaged', at: '2026-11-08T00:00:00Z' }] })] };
	const mine = (list) => list.filter(r => r.key.startsWith(`fellowapps:${facilitator}:`));
	const [first, ...more] = mine(reminders(d, now));
	assert.equal(more.length, 0, 'one message, however many applied');
	assert.ok(first.open && first.href === '/portal/membership/?tab=fellows');
	assert.ok(first.text.includes(fellows[0].name) && first.text.includes(fellows[1].name) && !first.text.includes(fellows[2].name), 'only the ones without their feedback');
	// Told about those: nothing more the same day or later, until someone else applies.
	const sent = new Set([first.key]);
	assert.equal(mine(reminders(d, new Date(now.getTime() + 3 * 86400000), () => d, sent)).length, 0);
	const later = { ...d, membership: [...d.membership, apply(fellows[3], '2026-11-10T16:00:00Z')] };
	assert.equal(mine(reminders(later, new Date(now.getTime() + 3600000), () => later, sent)).length, 0, 'at most one a day');
	const [next] = mine(reminders(later, new Date(now.getTime() + 86400000), () => later, sent));
	assert.ok(next.key.endsWith(`app-${fellows[3].id}`) && next.text.includes(fellows[0].name) && next.text.includes(fellows[3].name), 'the whole list again, keyed by the new one');
	// Nobody outside the cohort's facilitators is told.
	assert.ok(reminders(d, now).filter(r => r.key.startsWith('fellowapps:')).every(r => cohort.facilitatorIds.includes(r.personId)));
});

test('Atlas never reminds example accounts', () => {
	const example = { ...as('fellow'), id: 'example-fellow', cohortId: world.cohorts[0].id };
	const d = { ...world, people: [...world.people, example] };
	const session = sessionOf(d, example.cohortId, 2);
	assert.ok(!reminders(d, new Date(new Date(session.start).getTime() - 3600 * 1000)).some(r => r.personId === 'example-fellow'));
});

test('dietary restrictions go to the person, Operations and exec, and Operations is sent every event', async () => {
	const { OPERATIONS, runsOperations } = await import('../src/lib/portal/model.ts');
	const d = seed();
	const who = id => d.people.find(p => p.id === id);
	const seen = (me, id) => view(d, who(me)).people.find(p => p.id === id).dietary;
	assert.ok(who('kmensah').titles.includes(OPERATIONS) && runsOperations(who('kmensah')) && runsOperations(who('mokafor')));
	assert.ok(!runsOperations(who('tlindq')));
	// An organizer without the title, a member and a fellow never learn what someone else cannot eat.
	for (const me of ['tlindq', 'praman', 'emarch']) assert.equal(seen(me, 'swhit'), undefined);
	for (const me of ['kmensah', 'mokafor', 'swhit']) assert.equal(seen(me, 'swhit'), 'Peanut allergy');
	// Operations sets up exec-only events too; another organizer is not sent them.
	const exec = { ...d.events[0], id: 'exec-only', audience: 'exec' };
	const withExec = { ...d, events: [...d.events, exec] };
	assert.ok(view(withExec, who('kmensah')).events.some(e => e.id === 'exec-only'));
	assert.ok(!view(withExec, who('tlindq')).events.some(e => e.id === 'exec-only'));
	// Anyone sets their own, and clears it.
	const act = me => ({ d, me: who(me), uid: () => 'x', now: () => '2026-12-03T12:00:00.000Z' });
	const set = ACTIONS.updateProfile(act('emarch'), { name: 'Elena Marchetti', year: 'Sophomore', course: '6-3', dietary: '  Vegan  ' });
	assert.equal(set.people.find(p => p.id === 'emarch').dietary, 'Vegan');
	const cleared = ACTIONS.updateProfile({ ...act('emarch'), d: set, me: set.people.find(p => p.id === 'emarch') }, { name: 'Elena Marchetti', year: 'Sophomore', course: '6-3', dietary: '' });
	assert.equal(cleared.people.find(p => p.id === 'emarch').dietary, undefined);
});

test('thanks always carry the sender\'s name, older ones sent without stay so, and Atlas passes them on', async () => {
	const { reminders } = await import('../src/lib/portal/atlas.ts');
	const d = seed();
	const who = id => d.people.find(p => p.id === id);
	const act = me => ({ d, me: who(me), uid: () => 'new', now: () => '2026-12-03T12:00:00.000Z' });
	// Words are required, and nobody thanks themselves.
	assert.equal(typeof ACTIONS.thank(act('emarch'), 'tlindq', ' '), 'string');
	assert.equal(typeof ACTIONS.thank(act('emarch'), 'emarch', 'Well done me'), 'string');
	const after = ACTIONS.thank(act('emarch'), 'hsato', 'Thanks for covering my session.');
	assert.deepEqual(after.thanks[0], { id: 'new', toId: 'hsato', fromId: 'emarch', text: 'Thanks for covering my session.', named: true, at: '2026-12-03T12:00:00.000Z' });
	// A page from before names were always sent cannot have its unnamed one sent with the name.
	assert.equal(typeof ACTIONS.thank(act('emarch'), 'hsato', 'Thanks for covering.', false), 'string');
	// The person thanked is told who; the sender keeps the record; nobody else is sent it, exec included.
	const seen = me => view(after, after.people.find(p => p.id === me)).thanks.filter(t => t.id === 'new');
	assert.equal(seen('hsato')[0].fromId, 'emarch');
	assert.equal(seen('emarch')[0].fromId, 'emarch');
	assert.equal(seen('mokafor').length, 0);
	// One sent without a name, from before, still does not say who.
	assert.equal(view(d, who('tlindq')).thanks.find(t => t.id === 't1').fromId, '');
	// Atlas tells the person, with the words and the name.
	const told = reminders(after, new Date('2026-12-03T12:00:00.000Z')).filter(r => r.key === 'thanks:new');
	assert.equal(told.length, 1);
	assert.equal(told[0].personId, 'hsato');
	assert.match(told[0].text, /^(?!Someone).+ thanked you: “Thanks for covering my session.”$/);
	assert.equal(told[0].href, '/portal/account/?tab=appreciation');
});

test('a membership application from the newer base shows each answer once, under the question it answers', async () => {
	const { opsApplication } = await import('../src/lib/portal/memberApps.ts');
	// The base repeats two answers in lookups named for the fellowship form's questions.
	const application = opsApplication({ id: 'rec1', createdTime: '2026-11-01T00:00:00.000Z', fields: {
		Application: 'Ada Example (ada@mit.edu) | Membership | Fall 2026', 'Applicant Email': ['ada@mit.edu'], 'Application Type': ['Membership'],
		'What They Want From MAIA': ['A research group'], 'Approaches to AI Risk': ['Interpretability'], Achievements: ['Interpretability'],
		'AI Risk Concerns': ['Loss of control'], 'AI Safety Experience': ['Took AISF'], 'Concerns About AI Risks': ['Took AISF'], 'Career Plans': ['PhD']
	} }, []);
	assert.deepEqual(application.answers.map(a => [a.label, a.text]), [
		['Why MAIA', 'A research group'], ['Approaches to AI risk', 'Interpretability'], ['Career plans', 'PhD'],
		['Risks of AI', 'Loss of control'], ['Past experience with AI safety', 'Took AISF']
	]);
	assert.equal(new Set(application.answers.map(a => a.text)).size, application.answers.length);
});

test('projects: leads change or delete the hours the portal counts on its own', async () => {
	const { activity, hours } = await import('../src/lib/portal/activity.ts');
	const project = db => db.projects.find(p => p.tool === 'aisf');
	const now = new Date('2026-11-24T12:00:00.000Z');
	const before = activity(world, project(world), now);
	const auto = before.find(entry => entry.id.startsWith('auto:'));
	assert.ok(auto);
	const lead = world.people.find(p => p.id === project(world).leadIds[0]);
	const other = world.people.find(p => onProject(project(world), p.id) && !project(world).leadIds.includes(p.id) && p.role !== 'exec');
	// Someone on the project who does not lead it can do neither.
	assert.deepEqual(project(ACTIONS.removeLogEntry(ctx(other), project(world).id, auto.id)).log, project(world).log);
	// Changed: kept in the logbook under the same id, standing in for the counted one.
	let d = ACTIONS.editLogEntry(ctx(lead), project(world).id, auto.id, { date: auto.date, hours: 1.5, text: 'ran half the session' });
	const after = activity(d, project(d), now);
	assert.equal(after.length, before.length);
	assert.deepEqual([after.find(entry => entry.id === auto.id).hours, after.find(entry => entry.id === auto.id).authorId], [1.5, auto.authorId]);
	// Deleted: gone from the activity and not counted again.
	d = ACTIONS.removeLogEntry(ctx(lead, d), project(d).id, auto.id);
	assert.equal(activity(d, project(d), now).some(entry => entry.id === auto.id), false);
	assert.equal(hours(activity(d, project(d), now)), hours(before) - auto.hours);
	assert.equal(ACTIONS.editLogEntry(ctx(lead, d), project(d).id, auto.id, { date: auto.date, hours: 3, text: 'back' }).projects.find(p => p.tool === 'aisf').log.filter(entry => !entry.hidden).length, project(world).log.length);
});

test('someone reminded about a quiet project and still silent is marked inactive, told, and can undo it', async () => {
	const { autoInactive } = await import('../src/lib/portal/actions.ts');
	const { GRACE_DAYS, daysQuiet, automatic } = await import('../src/lib/portal/projects.ts');
	const { NUDGE_DAYS } = await import('../src/lib/portal/model.ts');
	const project = world.projects.find(p => p.status === 'active' && !automatic(p) && [...p.leadIds, ...p.contributorIds].some(id => !p.inactiveIds.includes(id)));
	const person = world.people.find(p => [...project.leadIds, ...project.contributorIds].includes(p.id) && !project.inactiveIds.includes(p.id));
	const late = new Date('2028-01-01T12:00:00Z');
	const key = `${person.id} ${project.id}`;
	// Nobody is marked who was not reminded, however quiet.
	assert.equal(autoInactive(world, ids('q'), new Set(), late), undefined);
	const d = autoInactive(world, ids('q'), new Set([key]), late);
	const after = d.projects.find(p => p.id === project.id);
	assert.ok(after.inactiveIds.includes(person.id));
	assert.equal(after.inactiveIds.length, project.inactiveIds.length + 1);
	assert.match(after.log[0].text, /^was marked inactive after \d+ days without activity$/);
	assert.equal(autoInactive(d, ids('q'), new Set([key]), late), undefined);
	// Not before the reminder has had its days.
	const soon = new Date(late.getTime() - (daysQuiet(project, person.id, late) - NUDGE_DAYS - GRACE_DAYS + 1) * 24 * 3600 * 1000);
	assert.equal(autoInactive(world, ids('q'), new Set([key]), soon), undefined);
	// They are told once, with a way back; taking it starts the clock again.
	const told = reminders(d, late).find(r => r.key === `quiet:${after.log[0].id}`);
	assert.equal(told.personId, person.id);
	assert.equal(told.news, true);
	assert.deepEqual([told.action, told.do.name, told.do.args], ['Mark myself active', 'setProjectActive', [project.id, true]]);
	const back = ACTIONS.setProjectActive({ ...ctx(person, d), now: () => late.toISOString() }, project.id, true);
	const again = back.projects.find(p => p.id === project.id);
	assert.ok(!again.inactiveIds.includes(person.id));
	assert.equal(daysQuiet(again, person.id, late), 0);
	assert.equal(autoInactive(back, ids('q'), new Set([key]), late), undefined);
});

test('a Slack account is matched by address, or by a full name only one person and one account hold', async () => {
	const { slackMatch, sameName } = await import('../src/lib/portal/slackMatch.ts');
	const roster = [
		{ id: 'a', name: 'Ines Varga', email: 'ines@mit.edu' },
		{ id: 'b', name: 'Petr Dvořák', email: 'petr@mit.edu' },
		{ id: 'c', name: 'Noor Haddad', email: 'noorh@mit.edu' },
		{ id: 'd', name: 'Noor Haddad', email: 'nh2@mit.edu' },
		{ id: 'e', name: 'Hana Sato', email: 'hsato@mit.edu' },
		{ id: 'f', name: 'Maya Okafor', email: 'mokafor@mit.edu' },
		{ id: 'g', name: 'Sam Lee', email: 'sam@mit.edu' },
		{ id: 'h', name: 'Dana Wu', email: 'dana@mit.edu' }
	];
	const members = [
		{ id: 'U1', email: 'ines@gmail.com', names: ['Ines Varga'] },
		{ id: 'U2', email: 'noor@gmail.com', names: ['Noor Haddad'] },
		{ id: 'U3', email: 'hsato@mit.edu', names: ['Hana'] },
		{ id: 'U4', email: 'a@gmail.com', names: ['Maya Okafor'] },
		{ id: 'U5', email: 'b@gmail.com', names: ['Maya Okafor'] },
		{ id: 'U6', email: 'dana@mit.edu', names: ['Sam Lee'] }
	];
	const by = id => slackMatch(roster.find(p => p.id === id), roster, members);
	assert.deepEqual(by('a'), { id: 'U1', how: 'name' });
	assert.equal(by('b'), undefined);
	assert.equal(by('c'), undefined, 'two people on the roster share the name');
	assert.deepEqual(by('e'), { id: 'U3', how: 'email' });
	assert.equal(by('f'), undefined, 'two Slack accounts share the name');
	assert.equal(by('g'), undefined, 'the account is someone else’s by its address');
	assert.deepEqual(by('h'), { id: 'U6', how: 'email' });
	assert.equal(sameName('Wenjun (Alex) Zhao'), 'wenjun zhao');
	assert.equal(sameName('Dvořák'), 'dvorak');
});

test('a member application joins the first and last name the form asks for apart', async () => {
	const { memberApplication } = await import('../src/lib/portal/memberApps.ts');
	const record = fields => ({ id: 'rec1', createdTime: '2026-11-01T00:00:00.000Z', fields: { Email: 'sam@example.com', ...fields } });
	assert.equal(memberApplication(record({ Name: 'Sam', 'Last Name': 'Lee' }), []).name, 'Sam Lee');
	assert.equal(memberApplication(record({ Name: 'Mary Ann', 'Last Name': 'Lee' }), []).name, 'Mary Ann Lee');
	assert.equal(memberApplication(record({ Name: 'Sam Lee', 'Last Name': 'Lee' }), []).name, 'Sam Lee');
	// No last name given: the roster entry with the same address supplies it.
	const roster = [{ id: 'slee', name: 'Sam Lee', email: 'sam@example.com', role: 'member' }];
	assert.equal(memberApplication(record({ Name: 'Sam' }), roster).name, 'Sam Lee');
	assert.equal(memberApplication(record({ Name: 'Sam' }), []).name, 'Sam');
});

import { checkIns } from '../src/lib/portal/timeliness.ts';

test('a check-in from the Check in dialog keeps its time; a hand mark keeps an earlier one', () => {
	const organizer = as('organizer');
	const fellow = world.people.find(p => p.cohortId);
	const scanned = ACTIONS.setRegister(ctx(organizer), fellow.id, 2, 'present', true);
	assert.equal(scanned.register.find(r => r.personId === fellow.id && r.week === 2).at, '2026-11-24T12:00:00.000Z');
	const byHand = ACTIONS.setRegister(ctx(organizer, scanned), fellow.id, 2, 'makeup');
	assert.equal(byHand.register.find(r => r.personId === fellow.id && r.week === 2).at, '2026-11-24T12:00:00.000Z');
	const absent = ACTIONS.setRegister(ctx(organizer, byHand), fellow.id, 2, 'absent');
	assert.equal(absent.register.find(r => r.personId === fellow.id && r.week === 2).at, undefined);
	assert.equal(ACTIONS.setRegister(ctx(organizer), fellow.id, 3, 'present').register.find(r => r.personId === fellow.id && r.week === 3).at, undefined);
});

test('check-ins: late is counted from the start, or from the first check-in when that came later', () => {
	const cohort = world.cohorts[0];
	const fellows = world.people.filter(p => p.cohortId === cohort.id).slice(0, 2);
	assert.equal(fellows.length, 2);
	const at = (week, minutes) => new Date(Date.parse(sessionOf(world, cohort.id, week).start) + minutes * 60000).toISOString();
	// Week 1: scanning began 10 minutes in, so the first fellow is on time and the second 20 minutes after.
	const register = [
		{ personId: fellows[0].id, week: 1, status: 'present', by: 'x', at: at(1, 10) },
		{ personId: fellows[1].id, week: 1, status: 'present', by: 'x', at: at(1, 30) },
		{ personId: fellows[0].id, week: 2, status: 'present', by: 'x', at: at(2, -3) },
		{ personId: fellows[1].id, week: 2, status: 'present', by: 'x', at: at(2, 2) },
		{ personId: fellows[1].id, week: 3, status: 'present', by: 'x' }
	];
	assert.deepEqual(checkIns({ ...world, register }).map(item => Math.round(item.late)), [0, 20, 0, 2]);
});

const { dueDay, judge, promptness, standing, scored: hasScore } = await import('../src/lib/portal/promptness.ts');
test('promptness: each ask has a due date, and is on time, late, missed or excused', () => {
	const now = new Date('2027-03-10T17:00:00Z');
	// Asked Monday, March 1 in the morning, Eastern.
	const ask = (name, extra = {}) => ({ ask: name, askedAt: '2027-03-01T15:00:00Z', ...extra });
	const how = (one, away) => judge(world, one, away, now)?.outcome;
	assert.equal(dueDay(ask('brief:p-speakers:2027-03-07')), '2027-03-07');
	assert.deepEqual(['run:B:5', 'feedback:m1', 'join:p-speakers'].map(name => dueDay(ask(name))), ['2027-03-03', '2027-03-08', '2027-03-04']);
	// The whole of the due day counts, Eastern: this is 11:30 pm on March 3.
	assert.equal(how(ask('run:B:5', { answeredAt: '2027-03-04T04:30:00Z' })), 'On time');
	assert.equal(how(ask('run:B:5', { answeredAt: '2027-03-05T15:00:00Z' })), 'Late');
	assert.equal(how(ask('run:B:5', { answeredAt: '2027-03-11T15:00:00Z' })), 'Missed');
	assert.equal(how(ask('run:B:5', { lapsedAt: '2027-03-08T15:00:00Z' })), 'Missed');
	// Out of time before it was due: they never had their two days, so it is left out.
	assert.equal(how(ask('run:B:5', { lapsedAt: '2027-03-02T15:00:00Z' })), undefined);
	// Open: nothing until it is due, then late, then missed.
	const open = ask('run:B:5');
	assert.deepEqual(['2027-03-03', '2027-03-04', '2027-03-11'].map(day => judge(world, open, [], new Date(`${day}T17:00:00Z`))?.outcome), [undefined, 'Late', 'Missed']);
	// Logging hours and the fellows' weekly form do not count.
	assert.deepEqual([how(ask('log:p-speakers')), how(ask('form:3'))], [undefined, undefined]);
	// Excused by a break, days away or exec, but something done on time still counts.
	const away = [{ from: '2027-03-02', until: '2027-03-04' }];
	assert.equal(how(open, away), 'Excused');
	assert.equal(how(ask('run:B:5', { answeredAt: '2027-03-02T15:00:00Z' }), away), 'On time');
	assert.deepEqual([judge(world, ask('run:B:5', { excusedBy: 'mokafor' }), [], now)].map(one => [one.outcome, one.why, one.byExec]), [['Excused', 'By Maya Okafor', true]]);
	assert.equal(judge(world, { ask: 'join:p-speakers', askedAt: '2027-03-19T15:00:00Z' }, [], new Date('2027-04-10T17:00:00Z')).why, 'Spring break');
});

test('promptness: the score is out of 100, needs five asks, and starts over each term', () => {
	const now = new Date('2027-03-20T17:00:00Z');
	const asks = [1, 2, 3, 4, 8].map(day => ({ ask: 'run:B:5', askedAt: `2027-03-0${day}T15:00:00Z`, answeredAt: `2027-03-0${day}T18:00:00Z` }));
	asks[4].answeredAt = '2027-03-12T15:00:00Z';
	const got = promptness(world, asks, [], now);
	assert.deepEqual([got.score, got.onTime, got.late, got.missed, got.excused], [90, 4, 1, 0, 0]);
	assert.equal(promptness(world, asks.slice(0, 4), [], now).score, null);
	assert.equal(promptness(world, asks, [], new Date('2027-09-20T17:00:00Z')).asks.length, 0);
	assert.deepEqual(['fellow', 'member', 'organizer', 'exec'].map(role => hasScore({ role })), [false, false, true, true]);
});

test('promptness: Briefs, attendance and feedback are done when the portal has them, whoever did them', () => {
	const project = { ...world.projects.find(p => p.leadIds.length && p.status === 'active' && p.id === 'p-speakers') };
	const lead = project.leadIds[0];
	const ask = `brief:${project.id}:2027-03-07`;
	const having = change => ({ ...world, projects: [{ ...project, inactiveIds: [], pulse: [], ...change }] });
	assert.equal(standing(having({}), lead, ask).state, 'open');
	assert.deepEqual(standing(having({ pulse: [{ due: '2027-03-07', at: '2027-03-06T15:00:00Z', by: 'someone', text: 'x' }] }), lead, ask), { state: 'done', at: '2027-03-06T15:00:00Z' });
	assert.equal(standing(having({ inactiveIds: [lead] }), lead, ask).state, 'gone');
	const cohort = world.cohorts.find(c => c.facilitatorIds.length && world.people.some(p => p.cohortId === c.id));
	const fellow = world.people.find(p => p.cohortId === cohort.id);
	assert.equal(standing({ ...world, register: [] }, cohort.facilitatorIds[0], `mark:${cohort.id}:2`).state, 'open');
	assert.equal(standing({ ...world, register: [{ personId: fellow.id, week: 2, status: 'present', by: 'x' }] }, cohort.facilitatorIds[0], `mark:${cohort.id}:2`).state, 'done');
	const pending = { id: 'm9', personId: fellow.id, name: 'Test', status: 'pending', at: '2026-11-20', reviews: [], context: [] };
	const applied = change => ({ ...world, membership: [{ ...pending, ...change }] });
	assert.deepEqual([{}, { context: [{ by: 'x1', ratings: {}, at: '' }] }, { status: 'approved' }].map(change => standing(applied(change), 'x1', 'feedback:m9').state), ['open', 'done', 'gone']);
	// Everything else goes by whether Atlas would still remind them.
	assert.equal(standing(world, lead, 'join:p-speakers'), undefined);
});

test('Atlas keeps the first day away only when exec may know it', async () => {
	const { toKeep } = await import('../src/lib/portal/atlasMemory.ts');
	const told = { text: 'Away February 18 to 23, 2027', until: '2027-02-23', away_from: '2027-02-18' };
	assert.equal(toKeep({ ...told, share: true }, 'dm', '2027-02-10').away_from, '2027-02-18');
	assert.equal('away_from' in toKeep(told, 'dm', '2027-02-10'), false);
	assert.equal(typeof toKeep({ ...told, share: true, until: undefined }, 'dm', '2027-02-10'), 'string');
});

const { PORTAL_FORMS, asked, fileType, mayFill, money, problems } = await import('../src/lib/portal/portalForms.ts');
test('an amount of money is read as people type it', () => {
	assert.deepEqual(['42.50', '$1,234.5', '.75', ' 12 '].map(money), [42.5, 1234.5, 0.75, 12]);
	assert.deepEqual(['', '0', '-4', '1,23', '4.999', 'ten', '$', '€20', '100000'].map(money), Array(9).fill(null));
});
test('the reimbursement form asks for a PayPal address only for PayPal, and checks every answer', () => {
	const form = PORTAL_FORMS.reimbursement;
	const good = { amount: '42.50', date: '2026-12-01', event: 'Speaker Event', what: 'Boba', pay: 'Bank transfer' };
	const ids = answers => asked(form, answers).map(field => field.id);
	assert.ok(!ids(good).includes('paypal'));
	assert.deepEqual(problems(form, good, '2026-12-16'), {});
	assert.deepEqual(Object.keys(problems(form, { ...good, pay: 'PayPal' }, '2026-12-16')), ['paypal']);
	assert.deepEqual(Object.keys(problems(form, {}, '2026-12-16')), ['amount', 'date', 'event', 'what', 'pay']);
	for (const change of [{ date: '2026-12-17' }, { date: '2026-02-31' }, { event: 'Party' }, { pay: 'Cash' }]) assert.equal(Object.keys(problems(form, { ...good, ...change }, '2026-12-16')).length, 1);
});
test('every form can be answered, and only support is open to someone signed out', () => {
	const day = '2026-12-16';
	const answer = { money: '10', date: day, line: 'A', text: 'A', email: 'a@example.com', link: 'example.com/x', agree: 'yes' };
	for (const [id, form] of Object.entries(PORTAL_FORMS)) {
		const full = Object.fromEntries(form.fields.map(f => [f.id, f.options ? f.options[0] : answer[f.type] ?? '']));
		assert.deepEqual(problems(form, full, day, true), {}, id);
		assert.equal(mayFill(form, undefined), id === 'support', id);
		assert.equal(mayFill(form, 'member'), !form.draft, id);
		assert.ok(mayFill(form, 'exec'), id);
	}
	assert.ok(!mayFill(PORTAL_FORMS['member-referral'], 'fellow'));
	assert.ok(mayFill(PORTAL_FORMS.travel, 'fellow'));
});
test('the spring check-in asks the rest only of members who are staying', () => {
	const form = PORTAL_FORMS['spring-check-in'];
	const ids = answers => asked(form, answers).map(f => f.id);
	assert.deepEqual(ids({ staying: 'Leaving MAIA' }), ['staying', 'why']);
	assert.ok(['campus', 'section', 'facilitate', 'now'].every(id => ids({ staying: 'Yes' }).includes(id)));
	assert.deepEqual(Object.keys(problems(form, { staying: 'Taking the semester off' }, '2026-12-16')), []);
});
test('questions follow the answers before them, and dates and ticks are checked', () => {
	const { compute, travel, support, feedback } = PORTAL_FORMS;
	const ids = (form, answers, guest) => asked(form, answers, guest).map(f => f.id);
	assert.ok(!ids(compute, { access: 'Claude API', cost: '1,000' }).some(id => ['key', 'credit'].includes(id)));
	assert.ok(['key', 'credit'].every(id => ids(compute, { access: 'Claude API\nRunPod GPUs', cost: '1,000.50' }).includes(id)));
	assert.ok(!ids(support, {}).includes('email') && ids(support, {}, true).includes('email'));
	const requests = guest => asked(support, {}, guest).find(field => field.id === 'request').options;
	assert.ok(requests(true).includes("I can't sign in") && !requests(false).some(one => /account|sign in/.test(one)));
	for (const request of ["I can't sign in", 'Something is missing from my history']) assert.ok(ids(support, { request }).includes('involvement'));
	assert.ok(problems(support, { request: "I can't sign in" }, '2026-12-16').request && !problems(support, { request: "I can't sign in" }, '2026-12-16', true).request);
	assert.ok(!ids(support, { request: 'Something is broken' }).includes('involvement'));
	const wrong = (form, answers, ...rest) => problems(form, answers, '2026-12-16', ...rest);
	assert.ok(wrong(travel, { start: '2026-12-15' }).start && !wrong(travel, { start: '2026-12-15' }, false, '2026-12-15').start);
	assert.ok(wrong(travel, { start: '2027-01-05', end: '2027-01-04' }).end);
	assert.ok(wrong(travel, { covers: 'Accommodation\nA boat' }).covers);
	for (const link of ['javascript:alert(1)', 'nope', 'a b.com']) assert.ok(wrong(travel, { link }).link, link);
	assert.ok(!wrong(travel, { link: 'https://neurips.cc/2026' }).link);
	assert.ok(feedback.unsigned({ from: 'Anonymous' }) && feedback.unsigned({}) && !feedback.unsigned({ from: 'My name' }));
});
test('a receipt is a photo or a PDF', () => {
	assert.equal(fileType('a.PDF', ''), 'application/pdf');
	assert.equal(fileType('IMG_1.heic', ''), 'image/heic');
	assert.equal(fileType('a.html', 'text/html'), null);
	assert.equal(fileType('a.svg', 'image/svg+xml'), null);
});
import { mailings } from '../src/lib/portal/invites.ts';
test('calendar invitations follow the session and who is on its project', () => {
	const [lead, helper, joiner] = ['iv-lead', 'iv-help', 'iv-join'].map(id => ({ id, name: id, email: `${id}@example.com`, role: 'organizer' }));
	const project = { ...world.projects[0], id: 'iv', leadIds: [lead.id], contributorIds: [helper.id], inactiveIds: [], log: [] };
	const event = { id: 'iv-1', title: 'Session', start: '2030-01-05T21:00:00Z', end: '2030-01-05T22:00:00Z', audience: 'members', source: 'portal', kind: 'other', projectId: 'iv', invite: true, sequence: 0 };
	const d = { ...world, people: [lead, helper, joiner], projects: [project], events: [event] };
	const on = (...contributorIds) => ({ ...d, projects: [{ ...project, contributorIds }] });
	const sent = (before, after, now = '2030-01-01', reached = () => true) => mailings(before, after, reached, Date.parse(now)).map(m => [m.person.id, m.method, m.sequence, m.update]);
	assert.deepEqual(sent({ ...d, events: [] }, d), [[lead.id, 'REQUEST', 0, false], [helper.id, 'REQUEST', 0, false]]);
	assert.deepEqual(sent({ ...d, events: [] }, d, '2030-01-01', id => id === lead.id), [[lead.id, 'REQUEST', 0, false]]);
	assert.deepEqual(sent(d, d), []);
	assert.deepEqual(sent(d, { ...d, events: [{ ...event, location: 'Office', sequence: 1 }] }), [[lead.id, 'REQUEST', 1, true], [helper.id, 'REQUEST', 1, true]]);
	// Joining and leaving the project: only that person, and only for sessions still to come.
	assert.deepEqual(sent(d, on(helper.id, joiner.id)), [[joiner.id, 'REQUEST', 0, false]]);
	assert.deepEqual(sent(d, on()), [[helper.id, 'CANCEL', 0, false]]);
	assert.deepEqual(sent(d, on(joiner.id), '2030-02-01'), []);
	assert.deepEqual(sent(d, { ...d, events: [] }).map(m => m[1]), ['CANCEL', 'CANCEL']);
	assert.deepEqual(sent(d, { ...d, events: [{ ...event, invite: undefined }] }).map(m => m[1]), ['CANCEL', 'CANCEL']);
});

test('dietary restrictions: any number of choices from the list, and anything else as written', async () => {
	const { splitDietary, joinDietary, airtableChoices } = await import('../src/lib/portal/dietary.ts');
	// What people wrote on past forms fills the boxes where a part is exactly a choice.
	assert.deepEqual(splitDietary('vegetarian, no eggs'), { choices: ['Vegetarian'], other: 'no eggs' });
	assert.deepEqual(splitDietary('Halal; pescetarian; gluten free'), { choices: ['Pescatarian', 'Halal', 'Gluten-Free'], other: '' });
	assert.deepEqual(splitDietary('Vegetarian (no eggs)'), { choices: [], other: 'Vegetarian (no eggs)' });
	assert.deepEqual(splitDietary(undefined), { choices: [], other: '' });
	assert.equal(joinDietary(['Vegan', 'Vegetarian'], ' Peanut allergy '), 'Vegetarian, Vegan, Peanut allergy');
	assert.equal(joinDietary(['Made up'], ''), '');
	const line = joinDietary(['Kosher', 'Dairy-Free'], 'no shellfish');
	assert.equal(joinDietary(splitDietary(line).choices, splitDietary(line).other), line);
	// MAIA People's field held one choice before it held several.
	assert.deepEqual(airtableChoices('Vegan'), ['Vegan']);
	assert.deepEqual(airtableChoices('None'), []);
	assert.deepEqual(airtableChoices(['Halal', 'Kosher']), ['Halal', 'Kosher']);
});

test('joining a project is always by asking; leads make leads and the point of contact; exec answer when there are no leads', () => {
	const lead = as('organizer');
	const exec = as('exec');
	let d = ACTIONS.proposeProject(ctx(lead), { name: 'Sticker run', summary: 'Stickers around campus' });
	const id = d.projects[0].id;
	d = { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, status: 'active' } : p)) };
	const [other, third] = world.people.filter(p => p.role === 'organizer' && p.id !== lead.id);
	d = ACTIONS.askToJoin(ctx(other, d), id);
	assert.deepEqual(d.projects[0].requestIds, [other.id]);
	assert.ok(!d.projects[0].contributorIds.includes(other.id));
	d = ACTIONS.reviewJoin(ctx(lead, d), id, other.id, true);
	d = ACTIONS.setProjectRole(ctx(lead, d), id, other.id, 'lead');
	d = ACTIONS.setProjectContact(ctx(lead, d), id, other.id);
	assert.equal(d.projects[0].contactId, other.id);
	// With no leads left, exec still answers requests.
	d = { ...d, projects: d.projects.map(p => (p.id === id ? { ...p, leadIds: [], contactId: undefined } : p)) };
	d = ACTIONS.askToJoin(ctx(third, d), id);
	assert.equal(ACTIONS.reviewJoin(ctx(third, d), id, third.id, true), undefined);
	d = ACTIONS.reviewJoin(ctx(exec, d), id, third.id, true);
	assert.ok(d.projects[0].contributorIds.includes(third.id));
});

test('event attendance: marked present or absent by hand, and the host is asked until everyone invited is marked', async () => {
	const { notices } = await import('../src/lib/portal/notices.ts');
	const { absentKey, invitedTo } = await import('../src/lib/portal/events.ts');
	const host = as('organizer');
	const guests = world.people.filter(p => p.id !== host.id).slice(0, 2);
	const event = { id: 'example-mark-test', title: 'Mark test', start: '2026-11-20T23:00:00.000Z', end: '2026-11-21T01:00:00.000Z', audience: 'everyone', source: 'portal', createdBy: host.id };
	let d = { ...world, events: [...world.events, event], rsvps: { ...world.rsvps, [event.id]: guests.map(p => p.id) } };
	assert.deepEqual(invitedTo(d, event).sort(), guests.map(p => p.id).sort());
	const now = new Date('2026-11-22T12:00:00Z');
	const asked = () => notices(d, host, now).find(n => n.ask === `eventmark:${event.id}`);
	assert.ok(asked());
	d = ACTIONS.markEvent(ctx(host, d), event.id, guests[0].id, 'present');
	d = ACTIONS.markEvent(ctx(host, d), event.id, guests[1].id, 'absent');
	assert.deepEqual(d.checkins[event.id], [guests[0].id]);
	assert.deepEqual(d.checkins[absentKey(event.id)], [guests[1].id]);
	assert.equal(asked(), undefined);
	// Checking in someone marked absent moves them to present; clearing removes the mark.
	d = ACTIONS.checkIn(ctx(host, d), event.id, guests[1].id);
	assert.deepEqual(d.checkins[absentKey(event.id)], []);
	d = ACTIONS.markEvent(ctx(host, d), event.id, guests[1].id, null);
	assert.ok(!d.checkins[event.id].includes(guests[1].id));
	// Someone who doesn't run the event can't mark it.
	assert.equal(ACTIONS.markEvent(ctx(as('fellow'), d), event.id, guests[0].id, 'absent'), undefined);
});

test('A project with roles: several at once, a channel for each, and links from the projects folded into it', async () => {
	const { MOVED, automatic, channelRosters, channelsOf, countedFor, overdue, placeLine, placesOf } = await import('../src/lib/portal/projects.ts');
	const { hasPulse } = await import('../src/lib/portal/pulse.ts');
	const [lead, a, b] = world.people.filter(p => p.role === 'organizer');
	const base = world.projects.find(p => p.tool === 'aisf');
	const project = {
		...base, id: 'aisf', leadIds: [lead.id], contributorIds: [a.id], inactiveIds: [], log: [], createdAt: '2026-08-01T12:00:00.000Z',
		facts: { slack: 'team-main', slackId: 'C000000001' },
		parts: [{ id: 'facilitator', name: 'Facilitator', personIds: [a.id], slack: { name: 'facilitators', id: 'C000000002' } }, { id: 'curriculum', name: 'Curriculum', personIds: [] }]
	};
	const d = { ...world, projects: [project] };
	const of = db => db.projects[0];
	assert.deepEqual([placesOf(project, lead.id), placesOf(project, a.id), placesOf(project, b.id)], [['Lead'], ['Facilitator'], []]);
	assert.deepEqual([automatic(project), hasPulse(project), countedFor(project, a.id), countedFor(project, lead.id)], [false, true, true, false]);
	assert.deepEqual(overdue(project, new Date('2026-11-24T12:00:00Z')).map(row => row.personId), [lead.id], 'someone who only facilitates is not reminded');

	// Two roles for someone new, ticked one after the other: on the project, one note.
	let next = ACTIONS.setProjectParts(ctx(lead, d), 'aisf', b.id, ['curriculum']);
	next = ACTIONS.setProjectParts(ctx(lead, next), 'aisf', b.id, ['curriculum', 'facilitator']);
	assert.deepEqual(placesOf(of(next), b.id), ['Facilitator', 'Curriculum']);
	assert.deepEqual(of(next).contributorIds, [a.id, b.id]);
	assert.deepEqual(of(next).log.map(entry => entry.text), ['now has the roles facilitator & curriculum']);
	next = ACTIONS.setProjectParts(ctx(lead, next), 'aisf', b.id, ['lead', 'curriculum']);
	assert.deepEqual([of(next).leadIds, of(next).contributorIds, placesOf(of(next), b.id), of(next).parts[1].personIds], [[lead.id, b.id], [a.id], ['Lead'], [b.id]], 'a lead is only called Lead');
	assert.equal(placeLine({ ...of(next), leadIds: [], parts: of(next).parts.map(part => ({ ...part, personIds: [b.id] })) }, b.id), 'Facilitator & Curriculum');
	assert.equal(ACTIONS.setProjectParts(ctx(a, d), 'aisf', b.id, ['lead']), undefined, 'only leads give roles');
	assert.deepEqual(of(ACTIONS.setProjectRole(ctx(lead, next), 'aisf', b.id, null)).parts[1].personIds, []);
	assert.deepEqual(of(ACTIONS.leaveProject(ctx(a, d), 'aisf')).parts[0].personIds, []);

	// Leads are in every channel, the others in the channels of their roles, and a plain contributor in none.
	assert.deepEqual(channelsOf(project).map(channel => channel.name), ['team-main', 'facilitators']);
	assert.deepEqual(channelRosters(project).map(row => row.personIds), [[lead.id], [lead.id, a.id]]);
	assert.deepEqual(channelRosters({ ...project, parts: undefined }).map(row => row.personIds), [[lead.id, a.id]]);
	assert.equal(typeof ACTIONS.setPartChannel(ctx(lead, d), 'aisf', 'curriculum', { name: 'x', link: 'nonsense' }), 'string');
	assert.deepEqual(of(ACTIONS.setPartChannel(ctx(lead, d), 'aisf', 'curriculum', { name: 'readings', link: 'https://x.slack.com/archives/C000000003' })).parts[1].slack, { name: 'readings', id: 'C000000003' });
	assert.ok(Object.entries(MOVED).every(([from, to]) => from !== to && !(to in MOVED)));

	// A real account's change keeps the example people in their roles, and neither side is sent the other's.
	const mixed = { ...d, projects: [{ ...project, contributorIds: [a.id, 'example-x'], parts: [{ ...project.parts[0], personIds: [a.id, 'example-x'] }, project.parts[1]] }] };
	const real = side(mixed, false);
	assert.deepEqual(of(real).parts[0].personIds, [a.id]);
	assert.deepEqual([of(side(mixed, true)).parts[0].personIds, of(side(mixed, true)).parts[0].slack], [['example-x'], undefined]);
	const merged = merge(mixed, ACTIONS.setProjectParts(ctx(lead, real), 'aisf', b.id, ['facilitator']), false);
	assert.deepEqual(of(merged).parts[0].personIds.sort(), [a.id, b.id, 'example-x'].sort());
});
