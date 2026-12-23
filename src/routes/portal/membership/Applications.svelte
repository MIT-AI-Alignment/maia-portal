<script lang="ts">
	import { majorLabel } from '$lib/portal/courses';
	import { yearLabel } from '$lib/portal/studies';
	import Who from '$lib/portal/components/Who.svelte';
	import { inViewer, splitScreen } from '$lib/portal/split';
	// Membership applications, synced from the application form. Exec sees all of them: each
	// saves one decision with a comment and sees what the other reviewers said. A fellow's
	// facilitators see the application and its status and say what they know of the fellow
	// (a note, beside where they ranked them among their own fellows, which comes first: RankFellows.svelte); they are not shown reviews and do not vote.
	// Two modes, never mixed: "exec" (Member apps page, exec only) and "facilitator" (AISF's
	// Membership view, only applicants from your own cohorts, even for exec who facilitate).
	import Select from '$lib/portal/components/Select.svelte';
	import MaiaHistory from '$lib/portal/components/MaiaHistory.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import { db, decideMembership, filling, giveContext, me, peopleById, stageMembership, weighIn } from '$lib/portal/store';
	import { CONTEXT_AXES, EXEC_AXES, FINAL_DECISIONS, PERCENTILES, MAX_SCORE, REVIEW_STAGES, STANCES, TERM, can, currentWeek, type ContextAxis, type ExecAxis, type MembershipApplication, type RegisterStatus } from '$lib/portal/model';
	import RankFellows from './RankFellows.svelte';
	import { ownFellows, rankingOf, standingsOf, toRank } from '$lib/portal/ranking';
	import { WEEKS, runsAisf } from '$lib/portal/aisf';
	import { shortTerm } from '$lib/portal/history';
	import { aisfMarks } from '$lib/portal/applicantHistory';
	import { profile } from '$lib/portal/profile';
	import { decided, essayParts } from '$lib/portal/memberApps';
	import { stageOf } from '$lib/portal/reviewStage';
	import { CYCLE, isEarlier } from '$lib/portal/reviewCycle';
	import { fewSessions, needsThird } from '$lib/portal/decisionRule';
	import { shortDay } from '$lib/portal/format';
	import { answerHtml, richHtml } from '$lib/portal/rich';
	import { onMount, tick } from 'svelte';
	import { page } from '$app/stores';

	/** Which hat the reader wears here. Exec mode needs exec; anyone else always gets facilitator mode. */
	export let as: 'exec' | 'facilitator' = 'exec';

	const STATUS = { pending: 'Awaiting decision', approved: 'Accepted', declined: 'Not accepted' } as const;
	// Pill colours from Airtable's select palette, the same ones the options have in the table's rating and
	// decision columns. The five on offer first, then what older reviews and the Decision column can hold.
	// Three leave the palette so dark text stays readable: Reject is a light red for Airtable's redBright, Distance a
	// light brown for its yellowDark1 (Airtable has no brown), and Strong reject a deeper red than Reject.
	// Interview is a cool light gray for Airtable's grayLight1, darker than the plain grays below so the two stay apart.
	const COLOR: Record<string, string> = {
		'strong accept': '#93e088', accept: '#d1f7c4', indifferent: '#eeeeee', 'weak reject': '#fee2d5', reject: '#ff8a8a',
		'aisf accept': '#d0f0fd', 'aisf apply': '#9cc7ff', defer: '#ffeab6', distance: '#c9a27e', interview: '#cfd3d8',
		'weak accept': '#c2f5e9', 'strong reject': '#e85d5d',
		discuss: '#ede2fe', 'auto-aisf': '#ede2fe', 'do aisf': '#ede2fe', aisf: '#ede2fe',
		'refer to aisf (auto-approved)': '#ede2fe', '(h)aisst': '#ede2fe', 'non-local reject': '#ffdaf6', tbd: '#eeeeee', 'no decision recorded': '#eeeeee'
	};
	const color = (option: string) => COLOR[option.toLowerCase()] ?? '#eeeeee';

	$: person = $me!;
	$: isExec = can(person.role, 'approvals');
	$: exec = as === 'exec' && isExec;
	// Exec filter on where the review stands, whether they have reviewed it themselves and its decision, and can keep
	// only fellows whose facilitator has not written yet, or only flagged ones. The list opens on what is theirs to
	// review among those not finalized. Facilitators have no filters: their list is laid out by stage.
	type Filters = { cycle: 'current' | 'earlier'; stage: string; review: 'todo' | 'done' | 'any'; decision: string; waiting: boolean; split: boolean; flaggedOnly: boolean };
	const START: Filters = { cycle: 'current', stage: 'open', review: 'todo', decision: 'none', waiting: false, split: false, flaggedOnly: false };
	const ANY: Filters = { ...START, stage: 'any', review: 'any', decision: 'any' };
	let filters: Filters = { ...START };
	let order = 'newest';
	// The filters used less stay folded away. The button counts the ones in use among them.
	let more = false;
	$: hidden = (['cycle', 'stage', 'waiting', 'split', 'flaggedOnly'] as const).filter(key => filters[key] !== START[key]).length + (order !== 'newest' ? 1 : 0);
	const reset = () => { filters = { ...START }; order = 'newest'; query = ''; refilter(); };
	$: filtered = (Object.keys(START) as (keyof Filters)[]).some(key => filters[key] !== START[key]) || order !== 'newest' || !!query.trim();
	// Hide what other reviewers said, to rate without being swayed; show the résumé beside the answers (off until turned on).
	// Preferences of this browser only.
	const HIDE_KEY = 'maia-portal:hide-others-reviews';
	const SIDE_KEY = 'maia-portal:resume-beside-on';
	let hideOthers = false;
	let beside = false;
	onMount(() => {
		try { hideOthers = localStorage.getItem(HIDE_KEY) === '1'; beside = localStorage.getItem(SIDE_KEY) === '1'; } catch { /* storage refused */ }
	});
	function setHideOthers(on: boolean) {
		hideOthers = on;
		try { on ? localStorage.setItem(HIDE_KEY, '1') : localStorage.removeItem(HIDE_KEY); } catch { /* storage refused */ }
	}
	function setBeside(on: boolean) {
		beside = on;
		try { on ? localStorage.setItem(SIDE_KEY, '1') : localStorage.removeItem(SIDE_KEY); } catch { /* storage refused */ }
	}

	// How many applications each exec has reviewed this academic year (from August 1), how many in the last week,
	// and the characters in the comments of those reviews.
	const DAY = 86_400_000;
	$: yearStart = (() => { const now = new Date(); return `${now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1}-08-01`; })();
	$: weekAgo = new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10);
	$: tally = $db.people.filter(p => p.role === 'exec' && !p.id.startsWith('example-')).map(p => {
		const done = $db.membership.flatMap(m => m.reviews.filter(r => r.by === p.id && (r.at >= yearStart || m.at >= yearStart)));
		return { id: p.id, name: p.name.split(' ')[0], total: done.length, week: done.filter(r => r.at >= weekAgo).length, characters: done.reduce((sum, r) => sum + (r.note?.trim().length ?? 0), 0) };
	}).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
	let query = '';
	let open = '';

	const AXES = Object.entries(CONTEXT_AXES) as [ContextAxis, string][];
	const STANDINGS = Object.entries(PERCENTILES).map(([value, label]) => ({ value: Number(value), label }));
	const standingOf = (value = 0) => STANDINGS.find(item => item.value === value)?.label ?? '';
	$: theirs = new Set($db.cohorts.filter(c => c.facilitatorIds.includes(person.id)).map(c => c.id));
	// Exec mode lists everyone who applied; facilitator mode only the applicants from your own cohorts.
	$: mine = $db.membership.filter(m => m.personId !== person.id && (exec || theirs.has($peopleById.get(m.personId ?? '')?.cohortId ?? '')));
	// Exec see one review cycle at a time. A facilitator's list has no cycles.
	$: earlier = new Set(exec ? mine.filter(m => isEarlier(m, mine)).map(m => m.id) : []);
	$: pool = exec ? mine.filter(m => earlier.has(m.id) === (filters.cycle === 'earlier')) : mine;
	// The group a facilitator ranks: their own fellows who came to at least one session.
	$: fellows = ownFellows($db, person.id);
	$: unranked = toRank($db, person.id).length > 0;
	$: placed = (m: MembershipApplication) => standingsOf(rankingOf($db, person.id), m.personId ?? '');
	// What a facilitator has said about this fellow, and the form for saying it.
	$: said = (m: MembershipApplication) => (m.context ?? []).find(c => c.by === person.id);
	let about = '';
	const same = (m: MembershipApplication) => !!said(m) && about.trim() === (said(m)?.note ?? '');
	const tell = (m: MembershipApplication) => giveContext(m.id, about);
	// Year and course, from the roster or from their AISF application.
	$: background = (m: MembershipApplication) => {
		const p = $peopleById.get(m.personId ?? '');
		const applied = $db.applications.find(a => a.email === m.email);
		return [p?.year ? yearLabel(p.year) : applied?.year, p?.course ? majorLabel(p.course) : applied?.course].filter(Boolean).join(', ');
	};
	const fileUrl = (m: MembershipApplication, name: string) => `/portal/api/file/${m.id}/${encodeURIComponent(name)}`;
	// Every file that could be the résumé, in the order to show them: the Airtable row's first (passed through the
	// portal, which shows it in place; a demo file under the site is shown as is), then any copied from the form.
	// A file of a kind a browser cannot show (Word, say) is listed with a link instead.
	const SHOWN = /\.(pdf|png|jpe?g|txt)$/i;
	const resumes = (m: MembershipApplication) => [
		...(m.airtable?.resume ?? []).map((file, index) => ({ name: file.name, src: file.url.startsWith('/') ? file.url : `/portal/api/resume/${m.id}/${index}`, shows: SHOWN.test(file.name) || !/\.\w{2,5}$/.test(file.name) })),
		...(m.files ?? []).map(file => ({ name: file.name, src: fileUrl(m, file.name), shows: SHOWN.test(file.name) }))
	];
	let sheet = 0;
	$: matches = (m: MembershipApplication, f: Filters) =>
		(f.stage === 'any' || (f.stage === 'open' ? stageOf(m) !== 'Finalized' : stageOf(m) === f.stage)) &&
		(f.review === 'any' || (f.review === 'done') === !!own(m)) &&
		(f.decision === 'any' || (f.decision === 'none' ? !settled(m) : f.decision === 'made' ? settled(m) : finalOf(m) === f.decision)) &&
		(!f.waiting || awaited(m)) && (!f.split || needsThird(m)) && (!f.flaggedOnly || !!m.airtable?.flag);
	// Exec only: how many AISF sessions someone came to when it was 3 or fewer, so AISF accept takes the place of
	// turning them down. Not once they are accepted or their email has gone out.
	$: few = (m: MembershipApplication) => (exec && m.status === 'pending' && !m.airtable?.emailedAt && finalOf(m) !== 'Accept' ? fewSessions($db, m) : undefined);
	// Some older rows went out as accepted or not with no Decision recorded.
	const settled = (m: MembershipApplication) => !!finalOf(m) || m.status !== 'pending';
	$: named = (m: MembershipApplication) => !query.trim() || m.name.toLowerCase().includes(query.trim().toLowerCase());
	// How many each choice would show, given the other filters as they are.
	$: counted = (patch: Partial<Filters>) => pool.filter(m => named(m) && matches(m, { ...filters, ...patch })).length;
	// Only the decisions some application has, in the order they are offered, then any older ones.
	$: decisions = [...new Set([...FINAL_DECISIONS, ...pool.map(finalOf)])].filter(option => option && (option === filters.decision || pool.some(m => finalOf(m) === option)));
	// The application you have open stays put when a rating, status or decision you give it takes it out of the
	// filters, until you close it. Changing the filters themselves closes it if it no longer fits.
	async function refilter() {
		await tick();
		const m = mine.find(item => item.id === open);
		if (m && !(pool.includes(m) && matches(m, filters))) open = '';
	}
	// Earlier applications are all settled, so the usual filters would hide them: they open unfiltered.
	function recycle() {
		filters = filters.cycle === 'earlier' ? { ...ANY, cycle: 'earlier' } : { ...START };
		refilter();
	}
	// An applicant's average score over every exec and quality, or only over your own scores while others' reviews are hidden.
	$: average = (m: MembershipApplication) => {
		const given = m.reviews.filter(r => !hideOthers || r.by === person.id).flatMap(r => Object.values(r.scores ?? {}));
		return given.length ? given.reduce((sum, n) => sum + n, 0) / given.length : undefined;
	};
	let SORTS: Record<string, (a: MembershipApplication, b: MembershipApplication) => number>;
	$: SORTS = {
		newest: (a, b) => b.at.localeCompare(a.at),
		oldest: (a, b) => a.at.localeCompare(b.at),
		scores: (a, b) => (average(b) ?? 0) - (average(a) ?? 0) || b.at.localeCompare(a.at),
		fewest: (a, b) => a.reviews.length - b.reviews.length || a.at.localeCompare(b.at)
	};
	$: list = pool.filter(m => named(m) && (m.id === open || matches(m, filters))).sort(SORTS[order] ?? SORTS.newest);
	// Exec filter one list. A facilitator's list is laid out by stage: what is waiting on them first,
	// then what they have given feedback on, moving down as exec decide. An application exec decide
	// before the facilitator gets to it goes straight to its outcome.
	$: found = mine.filter(named).sort((a, b) => b.at.localeCompare(a.at));
	// Exec's own queue is split the same way: a fellow whose facilitator has not written yet waits below
	// the rest, so the applications that have everything they are going to get come first.
	$: awaited = (m: MembershipApplication) => !!cohort(m) && !(m.context ?? []).length;
	$: groups = exec ? (filters.review === 'todo' && !filters.waiting ? [
		{ label: 'Ready for your review', items: list.filter(m => !awaited(m)), empty: filtered ? 'No applications match these filters.' : 'Nothing is waiting on you.' },
		{ label: 'Waiting on facilitator feedback', items: list.filter(m => awaited(m)), empty: '' }
	].filter((group, index) => index === 0 || group.items.length) : [{ label: '', items: list, empty: 'No applications match these filters.' }]) : [
		{ label: 'Waiting for your feedback', items: found.filter(m => m.status === 'pending' && !said(m)), empty: 'Nothing is waiting on you.' },
		{ label: 'Awaiting decision', items: found.filter(m => m.status === 'pending' && said(m)), empty: '' },
		{ label: 'Accepted', items: found.filter(m => m.status === 'approved'), empty: '' },
		{ label: 'Not accepted', items: found.filter(m => m.status === 'declined'), empty: '' }
	].filter((group, index) => index === 0 || group.items.length);
	$: flags = pool.filter(m => m.airtable?.flag).length;
	$: cohort = (m: MembershipApplication) => $peopleById.get(m.personId ?? '')?.cohortId;
	$: reviewer = (id: string) => $peopleById.get(id)?.name ?? id;
	$: own = (m: MembershipApplication) => (exec ? m.reviews.find(r => r.by === person.id) : said(m));
	// Exec only: the table holds an accept or a reject whose email has not gone out, so the applicant still sees
	// "awaiting decision". The words are the table's own Status for it.
	$: held = (m: MembershipApplication) => exec && m.status === 'pending' && decided(m.airtable?.final ?? '') !== 'pending';
	const isLink = (text: string) => /^https?:\/\/\S+$/.test(text);
	// The form's Basic Info answers, shown together beside the written ones. Rows from before the form asked for
	// school, year and major fall back to the roster's year and course.
	const PROFILE = ['LinkedIn', 'GitHub'];
	$: basics = (m: MembershipApplication): [string, string][] => {
		const a = m.airtable;
		const rows: [string, string | undefined][] = [
			['School', a?.school], ['Year', a?.year], ['Major', a?.major],
			...PROFILE.map((label): [string, string | undefined] => [label, m.answers.find(answer => answer.label === label)?.text]),
			['Time to complete', a?.took]
		];
		const filled = rows.filter((row): row is [string, string] => !!row[1]);
		return filled.length && !a?.school && !a?.major && background(m) ? [['Background', background(m)], ...filled] : filled;
	};
	const percent = (n: number) => `${Math.round(n * 100)}%`;
	// The stretches of one answer that Pangram flagged.
	const flagged = (m: MembershipApplication, index: number) => (m.ai?.marks ?? []).filter(mark => mark.a === index);
	// How much of the written answers the highlights cover, to set against the share Pangram reported.
	const highlighted = (m: MembershipApplication) => {
		const length = essayParts(m).reduce((n, part) => n + part.text.length, 0);
		return length ? (m.ai?.marks ?? []).reduce((n, mark) => n + mark.e - mark.s, 0) / length : 0;
	};
	// Checks made up to December 8, 2026 could lose highlights; five points of slack covers rounding.
	const partial = (m: MembershipApplication) => !!m.ai && m.ai.ai + m.ai.assisted - highlighted(m) > 0.05;

	// Their name opens their profile, as everywhere else. Someone with no account has none, so exec get what the application says.
	const outline = (m: MembershipApplication) => [m.airtable?.school !== 'MIT' && m.airtable?.school, background(m) || [m.airtable?.year, m.airtable?.major].filter(Boolean).join(', ')].filter(Boolean).join(', ');
	function showProfile(m: MembershipApplication) {
		if (m.personId && $peopleById.has(m.personId)) profile.set({ id: m.personId, x: 0, y: 0 });
		else if (exec) profile.set({ id: '', x: 0, y: 0, applicant: { application: m.id, name: m.name, email: m.email, about: outline(m), past: m.airtable?.past ?? [] } });
	}

	// The review being written. Nothing is kept until Save.
	type Scores = Partial<Record<ExecAxis, number>>;
	let draft: { stance: string; note: string; scores: Scores } = { stance: '', note: '', scores: {} };
	const SCORED = Object.entries(EXEC_AXES) as [ExecAxis, string][];
	const SCALE = Array.from({ length: MAX_SCORE }, (_, i) => i + 1);
	function toggle(m: MembershipApplication) {
		open = open === m.id ? '' : m.id;
		sheet = 0;
		draft = { stance: m.reviews.find(r => r.by === person.id)?.stance ?? '', note: m.reviews.find(r => r.by === person.id)?.note ?? leftNote(m), scores: { ...(m.reviews.find(r => r.by === person.id)?.scores ?? {}) } };
		about = said(m)?.note ?? '';
	}
	// The comment left behind by a rating they took back.
	const leftNote = (m: MembershipApplication) => m.airtable?.withdrawn?.find(w => w.by === person.id)?.note ?? '';
	const mineOn = (m: MembershipApplication) => m.reviews.find(r => r.by === person.id);
	const unchanged = (m: MembershipApplication) => draft.stance === (mineOn(m)?.stance ?? '') && draft.note.trim() === (mineOn(m)?.note ?? '') && SCORED.every(([axis]) => draft.scores[axis] === mineOn(m)?.scores?.[axis]);
	// A fellow is scored on all three with the rating. A review from before there were scores can still be changed without them.
	const unscored = (m: MembershipApplication) => !!cohort(m) && SCORED.some(([axis]) => !draft.scores[axis]) && !(mineOn(m) && !mineOn(m)?.scores && !Object.keys(draft.scores).length);
	const onOffer = (stance: string): stance is (typeof STANCES)[number] => (STANCES as readonly string[]).includes(stance);
	const save = (m: MembershipApplication) => { if (draft.stance === '' ? mineOn(m) : onOffer(draft.stance)) weighIn(m.id, draft.stance as (typeof STANCES)[number] | '', draft.note, draft.scores); };
	// The decision, picked from a dropdown and written to Airtable as soon as it is picked.
	const finalOf = (m: MembershipApplication) => m.airtable?.final ?? '';
	const decisionOptions = (m: MembershipApplication) => {
		const current = finalOf(m);
		const listed: string[] = [...FINAL_DECISIONS];
		return [{ value: '', label: 'Not set' }, ...(current && !listed.includes(current) ? [current] : []).concat(listed).map(option => ({ value: option, label: option }))];
	};
	const decide = (m: MembershipApplication, option: string) => option !== finalOf(m) && decideMembership(m.id, option || null);
	// Where the review stands. It always has a status, so there is no empty choice.
	const stageOptions = (m: MembershipApplication) => {
		const current = stageOf(m);
		const listed: string[] = [...REVIEW_STAGES];
		return (listed.includes(current) ? listed : [current, ...listed]).map(option => ({ value: option, label: option }));
	};
	const restage = (m: MembershipApplication, option: string) => option !== stageOf(m) && stageMembership(m.id, option);

	// A link from the facilitator view (?open=<application>) opens that application here, in exec mode.
	onMount(async () => {
		const wanted = $page.url.searchParams.get('open');
		const m = wanted && mine.find(item => item.id === wanted);
		if (!m) return;
		filters = { ...ANY, cycle: earlier.has(m.id) ? 'earlier' : 'current' };
		toggle(m);
		await tick();
		document.getElementById(`app-${m.id}`)?.scrollIntoView({ block: 'start' });
	});

	// What the fellowship knows about an applicant who is a fellow: the register, standouts and weekly forms.
	const MARK: Record<RegisterStatus, string> = { present: '✓', makeup: '✓', excused: '–', absent: '–' };
	const MARK_NAME: Record<RegisterStatus, string> = { present: 'Present', makeup: 'Make-up', excused: 'Not marked', absent: 'Not marked' };
	const weeks = WEEKS.filter(n => n <= currentWeek());
	$: canFollow = !!$me && runsAisf($db, $me);
	$: record = (m: MembershipApplication) => {
		const id = m.personId;
		const cohortId = id && $peopleById.get(id)?.cohortId;
		if (!id || !cohortId) return null;
		const marks = aisfMarks($db, id, cohortId);
		return {
			cohortId, marks,
			came: weeks.filter(n => marks.get(n) === 'present' || marks.get(n) === 'makeup').length,
			makeups: weeks.filter(n => marks.get(n) === 'makeup').length,
			standouts: $db.standouts.filter(s => s.personId === id).sort((a, b) => a.week - b.week),
			facilitators: new Set($db.cohorts.find(c => c.id === cohortId)?.facilitatorIds ?? [])
		};
	};
</script>

{#if exec}
	<section class="p-card tally" aria-label="Reviews this academic year">
		{#each tally as t (t.id)}
			<div title="{t.total} reviewed since {yearStart.slice(0, 4)}-08-01, {t.week} in the last 7 days. {t.characters.toLocaleString('en-US')} characters in their comments">
				<span class="p-small p-muted">{t.name}</span>
				<strong>{t.total}</strong>{#if t.week}<span class="p-small up">+{t.week}</span>{/if}
				<span class="p-small p-muted characters">{t.characters.toLocaleString('en-US')} chars</span>
			</div>
		{/each}
	</section>
{/if}

{#if !exec}<RankFellows />{/if}

<section class="p-card">
	<header class:stacked={exec}>
		<div class="filters">
			<input class="p-input" type="search" bind:value={query} placeholder="Search applicants" aria-label="Search applicants" />
			{#if exec}
				<Select bind:value={filters.review} label="Your review" on:change={refilter} options={[
					{ value: 'any', label: `Reviewed or not (${counted({ review: 'any' })})` },
					{ value: 'todo', label: `Not reviewed by me (${counted({ review: 'todo' })})` },
					{ value: 'done', label: `Reviewed by me (${counted({ review: 'done' })})` }
				]} />
				<Select bind:value={filters.decision} label="Decision" on:change={refilter} options={[
					{ value: 'any', label: `Any decision (${counted({ decision: 'any' })})` },
					{ value: 'none', label: `No decision yet (${counted({ decision: 'none' })})` },
					{ value: 'made', label: `Decision made (${counted({ decision: 'made' })})` },
					...decisions.map(decision => ({ value: decision, label: `${decision} (${counted({ decision })})` }))
				]} />
				<button type="button" class="p-btn small" aria-expanded={more} on:click={() => (more = !more)}>{more ? 'Fewer filters' : hidden ? `More filters (${hidden})` : 'More filters'}</button>
				{#if more}
					<Select bind:value={filters.cycle} label="Review cycle" on:change={recycle} options={[
						{ value: 'current', label: `${CYCLE.name} (${mine.length - earlier.size})` },
						{ value: 'earlier', label: `Earlier applications (${earlier.size})` }
					]} />
					<Select bind:value={filters.stage} label="Status" on:change={refilter} options={[
						{ value: 'any', label: `Any status (${counted({ stage: 'any' })})` },
						{ value: 'open', label: `Not finalized (${counted({ stage: 'open' })})` },
						...REVIEW_STAGES.map(stage => ({ value: stage, label: `${stage} (${counted({ stage })})` }))
					]} />
					<Select bind:value={order} label="Order" options={[
						{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'fewest', label: 'Fewest reviews first' }, { value: 'scores', label: 'Highest scores first' }
					]} />
					<label class="tick p-small" title="Show only fellows whose facilitator has not given feedback yet"><input class="p-check" type="checkbox" bind:checked={filters.waiting} on:change={refilter} /> Waiting on facilitator feedback ({counted({ waiting: true })})</label>
					<label class="tick p-small" title="Show only applications that need a third rating before anything is decided"><input class="p-check" type="checkbox" bind:checked={filters.split} on:change={refilter} /> Third rating needed ({counted({ split: true })})</label>
					{#if flags}<label class="tick p-small" title="Show only applications flagged for exec review"><input class="p-check" type="checkbox" bind:checked={filters.flaggedOnly} on:change={refilter} /> Flagged ({counted({ flaggedOnly: true })})</label>{/if}
				{/if}
			{/if}
		</div>
		{#if exec}
			<div class="filters second">
				<span class="p-small p-muted">Showing {list.length} of {pool.length} {#if filtered}<button type="button" class="p-link clear" on:click={reset}>Clear filters</button>{/if}</span>
				<span class="ticks">
					<label class="tick p-small" title="Hide other reviewers' ratings and comments, so they do not sway yours"><input class="p-check" type="checkbox" checked={hideOthers} on:change={event => setHideOthers(event.currentTarget.checked)} /> Hide others' reviews</label>
					<label class="tick p-small" title="Show the résumé next to the answers when you open an application"><input class="p-check" type="checkbox" checked={beside} on:change={event => setBeside(event.currentTarget.checked)} /> Résumé side by side</label>
				</span>
			</div>
		{:else}
			<span class="p-small p-muted">Applicants from your cohorts, as their facilitator</span>
		{/if}
	</header>
	{#each groups as group (group.label)}
	{#if group.label}<h2 class="stage">{group.label}<span class="p-muted">{group.items.length}</span></h2>{/if}
	<ul class="p-list">
		{#each group.items as application (application.id)}
			{@const expanded = open === application.id}
			{@const yours = mineOn(application)}
			<li id="app-{application.id}">
				<!-- The whole row opens the application for a pointer; the chevron does for a keyboard. -->
				<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
				<div class="row" class:exec on:click={() => toggle(application)}>
					<span class="who">
						<Avatar id={application.personId ?? application.id} name={application.name} />
						<button type="button" class="p-who name cut" aria-haspopup="dialog" title="Profile" on:click|stopPropagation={() => showProfile(application)}>{application.name}</button>
						<span class="p-small p-muted cut">
							{[application.email, cohort(application) && `Fellow in ${cohort(application)}`, background(application)].filter(Boolean).join(', ')}<span class="narrow">, Applied {shortDay(application.at)}</span>
						</span>
					</span>
					<span class="p-small p-muted notes cut">
						{#if exec}{#if few(application)}<span class="few" title="AISF accept if turned down">{few(application)} AISF {few(application) === 1 ? 'session' : 'sessions'}</span>{/if}{#if application.airtable?.flag}<span class="flag" title={application.airtable.flag}>Flagged</span>{/if}{#if (application.context ?? []).length}<span title="{(application.context ?? []).map(entry => reviewer(entry.by)).join(', ')} wrote about them as their facilitator">Facilitator feedback</span>{/if}
						{:else}{said(application) ? 'Feedback given' : ''}{/if}
					</span>
					{#if exec && hideOthers}<span class="p-small p-muted votes cut">{#if yours}<span class="chip dot" style:--tone={color(yours.stance)} title="You: {yours.stance}"></span>Reviewed{:else}Not reviewed by you{/if}</span>
					{:else if exec}<span class="p-small p-muted votes cut">{#each application.reviews as review}<span class="chip dot" style:--tone={color(review.stance)} title="{reviewer(review.by)}: {review.stance}"></span>{/each}{#if application.reviews.length}{application.reviews.length} {application.reviews.length === 1 ? 'review' : 'reviews'}{:else}No reviews{/if}</span>{/if}
					<span class="p-small p-muted applied cut" title="Date they applied">Applied {shortDay(application.at)}</span>
					<span class="p-small status cut" class:p-ok={application.status === 'approved'} class:p-bad={application.status === 'declined'} title={application.airtable?.emailedAt ? `Decision email sent ${shortDay(application.airtable.emailedAt)}` : application.status === 'pending' ? 'No decision email sent yet' : 'No decision email found'}>{held(application) ? 'Decision set, email not sent' : exec && application.status === 'pending' && !finalOf(application) ? (needsThird(application) ? 'Third rating needed' : stageOf(application)) : STATUS[application.status]}{#if application.airtable?.emailedAt}<span class="p-muted emailed">, emailed {shortDay(application.airtable.emailedAt)}</span>{/if}</span>
					<button type="button" class="expand" title="{expanded ? 'Hide' : 'Show'} this application" aria-label="{expanded ? 'Hide' : 'Show'} {application.name}’s application" aria-expanded={expanded} on:click|stopPropagation={() => toggle(application)}><i class="fa-solid fa-chevron-{expanded ? 'up' : 'down'}" aria-hidden="true"></i></button>
				</div>

				{#if expanded}
					{@const aisf = record(application)}
					{@const others = application.reviews.filter(r => r.by !== person.id)}
					{@const files = resumes(application)}
					{@const viewing = beside && files.some(file => file.shows) ? files[sheet] ?? files[0] : null}
					<div class="detail" class:split={!!viewing}>
						{#if viewing}
							<div class="viewer" use:splitScreen>
								<div class="viewer-bar">
									<span class="sheets">
										{#each files as file, index}<button type="button" class="sheet p-small" class:on={file === viewing} title={file.name} on:click={() => (sheet = index)}>{file.name}</button>{/each}
									</span>
									<a class="p-link p-small" href={viewing.src} target="_blank" rel="noreferrer" title="Open in a new tab">Open</a>
									<button type="button" class="p-link p-small" title="Stop showing résumés beside the answers" on:click={() => setBeside(false)}>Hide</button>
								</div>
								{#if viewing.shows}
									<iframe src={inViewer(viewing.src, viewing.name)} title="{viewing.name}, from {application.name}"></iframe>
								{:else}
									<p class="p-small p-muted unshown">This file cannot be shown here. <a class="p-link" href={viewing.src} target="_blank" rel="noreferrer">Download {viewing.name}</a></p>
								{/if}
							</div>
						{/if}
						<dl>
							{#if $filling && !application.answers.length}<dd class="p-muted" role="status">Loading answers</dd>{/if}
							{#each application.answers as answer, index}
								{#if !PROFILE.includes(answer.label)}
								<dt>{answer.label}</dt>
								<dd>{#if isLink(answer.text)}<a class="p-link" href={answer.text} target="_blank" rel="noreferrer">{answer.text}</a>{:else}<div class="answer p-answer">{@html answerHtml(answer.text, flagged(application, index))}</div>{/if}</dd>
								{/if}
							{/each}
						</dl>

						<div class="aside">
							{#if exec && application.airtable?.flag}
								<div class="box flagged">
									<h3>Flagged for exec review</h3>
									<p class="p-small">{application.airtable.flag}</p>
								</div>
							{/if}
							<div class="box">
								<h3>Basic info</h3>
								<p class="p-small contact"><a class="p-link" href="mailto:{application.email}" title="Email {application.name}">{application.email}</a>{#if application.airtable?.maiaId}<span class="p-muted" title="MAIA ID">{application.airtable.maiaId}</span>{/if}</p>
								{#if basics(application).length}
									<dl class="basics">{#each basics(application) as [label, value]}<dt>{label}</dt><dd>{#if isLink(value)}<a class="p-link" href={value} target="_blank" rel="noreferrer">{value.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>{:else}{value}{/if}</dd>{/each}</dl>
								{:else if background(application)}<p class="p-small">{background(application)}</p>{/if}
								{#if application.airtable?.interests?.length}
									<h4>Interest and availability</h4>
									<dl class="basics">{#each application.airtable.interests as [label, value]}<dt>{label}</dt><dd>{value}</dd>{/each}</dl>
								{/if}
								{#each application.airtable?.resume ?? [] as file}<p class="p-small"><a class="p-link" href={file.url} target="_blank" rel="noreferrer" title="Open the résumé they uploaded">{file.name}</a></p>{/each}
								{#each application.files ?? [] as file}<p class="p-small"><a class="p-link" href={fileUrl(application, file.name)} target="_blank" rel="noreferrer" title="Open this file">{file.name}</a></p>{/each}
								{#if !beside && files.some(file => file.shows)}<p class="p-small"><button type="button" class="p-link" on:click={() => setBeside(true)}><i class="fa-solid fa-table-columns" aria-hidden="true"></i> Show the résumé side by side</button></p>{/if}
								{#if exec}
									<h4>With MAIA before</h4>
									<MaiaHistory application={application.id} personId={application.personId} past={application.airtable?.past ?? []} />
								{/if}
							</div>
							{#if !exec}
								<form class="box" on:submit|preventDefault={() => tell(application)}>
									<h3>Facilitator feedback</h3>
									{#if unranked}
										<p class="p-small among">Rank your {fellows.length} fellows before you give feedback on any of them.</p>
										<div class="save"><button type="button" class="p-btn primary" on:click={() => document.getElementById('rank-fellows')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Go to the ranking</button></div>
									{:else}
									{@const place = placed(application)}
									{#if Object.keys(place).length}
										<p class="p-small among">Where you ranked them among your {fellows.length} fellows.</p>
										{#each AXES as [axis, label]}<p class="p-small rating"><span>{label}</span><strong>{standingOf(place[axis])}</strong></p>{/each}
									{:else}<p class="p-small among">Not ranked: they came to no sessions.</p>{/if}
									<textarea class="p-input note" rows="2" bind:value={about} maxlength="2000" aria-label="What you know of {application.name} from the fellowship"></textarea>
									<div class="save">
										<button title="Save what you know of this fellow. The exec board reads it beside the application." type="submit" class="p-btn primary" disabled={same(application) || (!Object.keys(place).length && !about.trim())}>{said(application) ? 'Save changes' : 'Save feedback'}</button>
										{#if said(application) && same(application)}<span class="p-small p-ok"><i class="fa-solid fa-check" aria-hidden="true"></i> Saved</span>{/if}
									</div>
									{/if}
								</form>
								{#if isExec}<p class="p-small exec-link"><a class="p-link" href="/portal/membership/?open={application.id}" title="Open this application on Member apps, where exec decide">Review as exec</a></p>{/if}
							{:else}
							<form class="box" on:submit|preventDefault={() => save(application)}>
								<h3>Your exec review</h3>
								<div class="options" role="radiogroup" aria-label="Your stance on {application.name}">
									{#each STANCES as option}
										<button type="button" role="radio" class="chip" class:on={draft.stance === option} aria-checked={draft.stance === option} style:--tone={color(option)} title={draft.stance === option ? 'Click again to clear your rating' : undefined} on:click={() => (draft.stance = draft.stance === option ? '' : option)}>{option}</button>
									{/each}
								</div>
								{#if yours && !onOffer(yours.stance)}<p class="p-small earlier">You rated this <span class="chip" style:--tone={color(yours.stance)}>{yours.stance}</span> before. Pick one above to change it{#if draft.stance}, or <button type="button" class="p-link" on:click={() => (draft.stance = '')}>clear it</button>{/if}.</p>{/if}
								{#if cohort(application)}
									{#each SCORED as [axis, label]}
										<div class="score">
											<span class="p-small">{label}</span>
											<span class="five" role="radiogroup" aria-label="{label}, from 1 to {MAX_SCORE}">
												{#each SCALE as n}<button type="button" role="radio" aria-checked={draft.scores[axis] === n} class:on={draft.scores[axis] === n} on:click={() => (draft.scores = { ...draft.scores, [axis]: n })}>{n}</button>{/each}
											</span>
										</div>
									{/each}
									<p class="p-small p-muted scale">1 is low, {MAX_SCORE} is high.</p>
								{/if}
								<textarea class="p-input" bind:value={draft.note} maxlength="2000" aria-label="Your comment on {application.name}"></textarea>
								<div class="save">
									<button title={yours && !draft.stance ? 'Take back your rating. Your comment is kept for you.' : 'Save your stance and comment. Other reviewers see them.'} type="submit" class="p-btn primary" disabled={!draft.stance ? !yours : !onOffer(draft.stance) || unchanged(application) || unscored(application)}>{yours && !draft.stance ? 'Remove rating' : yours ? 'Save changes' : 'Save review'}</button>
									{#if yours && draft.stance && unchanged(application)}<span class="p-small p-ok"><i class="fa-solid fa-check" aria-hidden="true"></i> Saved</span>{/if}
								</div>
							</form>

							<div class="box">
								<div class="pair">
									<div>
										<h3>Status</h3>
										<Select label="Review status of {application.name}" value={stageOf(application)} options={stageOptions(application)} on:change={event => restage(application, String(event.detail))} />
									</div>
									<div>
										<h3>Decision</h3>
										<Select label="Decision on {application.name}" placeholder="Not set" value={finalOf(application)} options={decisionOptions(application)} on:change={event => decide(application, String(event.detail))} />
									</div>
								</div>
								{#if few(application)}<p class="p-small few">Came to {few(application)} AISF {few(application) === 1 ? 'session' : 'sessions'}: AISF accept if turned down</p>{/if}
								<h3 class="then">Decision email</h3>
								<p class="email-state" class:p-ok={!!application.airtable?.emailedAt} class:p-muted={!application.airtable?.emailedAt}>{#if application.airtable?.emailedAt}<i class="fa-solid fa-check" aria-hidden="true"></i> Sent {shortDay(application.airtable.emailedAt)}{:else}Not sent{/if}</p>
							</div>

							<div class="box">
								<h3>Other reviews {#if !hideOthers}<span class="p-muted">{others.length}</span>{/if}</h3>
								{#if hideOthers}
									<p class="p-small p-muted">Hidden. <button type="button" class="p-link" on:click={() => setHideOthers(false)}>Show others' reviews</button></p>
								{:else}
								{#each others as review}
									<div class="review">
										<Avatar id={review.by} name={reviewer(review.by)} small />
										<div>
											<p><strong><Who id={review.by} fallback={review.by} /></strong>{#if aisf?.facilitators.has(review.by)}<span class="p-small p-muted">their facilitator</span>{/if}<span class="chip" style:--tone={color(review.stance)}>{review.stance}</span></p>
											{#if review.scores}{#each SCORED.filter(([axis]) => review.scores?.[axis]) as [axis, label]}<p class="p-small rating"><span>{label}</span><strong>{review.scores[axis]}/{MAX_SCORE}</strong></p>{/each}{/if}
											{#if review.note}<div class="p-small p-answer">{@html answerHtml(review.note)}</div>{/if}
										</div>
									</div>
								{:else}
									<p class="p-small p-muted">Nobody else has reviewed this one yet.</p>
								{/each}
								{/if}
								{#if application.airtable?.notes}
									<h4>Notes in Airtable</h4>
									<div class="p-small p-rich">{@html richHtml(application.airtable.notes)}</div>
								{/if}
								{#if application.airtable?.interview}
									<h4>Interview notes</h4>
									<div class="p-small p-rich">{@html richHtml(application.airtable.interview)}</div>
								{/if}
							</div>

							{#if aisf || (application.context ?? []).length}
							<div class="box">
								<h3>Facilitator feedback <span class="p-muted">{(application.context ?? []).length}</span></h3>
								{#each application.context ?? [] as entry}
									<div class="review">
										<Avatar id={entry.by} name={reviewer(entry.by)} small />
										<div>
											<p><strong><Who id={entry.by} fallback={entry.by} /></strong></p>
											{#each AXES.filter(([axis]) => entry.ratings[axis]) as [axis, label]}<p class="p-small rating"><span>{label}</span><strong>{standingOf(entry.ratings[axis])}</strong></p>{/each}
											{#if entry.note}<div class="p-small p-answer">{@html answerHtml(entry.note)}</div>{/if}
										</div>
									</div>
								{:else}
									<p class="p-small p-muted">No facilitator has written about them yet.</p>
								{/each}
							</div>
							{/if}
							{/if}

							{#if aisf}
							<div class="box">
								<h3>{#if canFollow}<a class="p-link" href="/portal/aisf/?view=attendance&cohort={aisf.cohortId}" title="This cohort’s attendance">AISF {shortTerm(TERM.label)}</a>{:else}AISF {shortTerm(TERM.label)}{/if}</h3>
								<p class="p-small">{aisf.cohortId} with {#each [...aisf.facilitators] as id, i (id)}{i ? ', ' : ''}<Who {id} />{/each}</p>
								<p class="p-small">Attended <strong>{aisf.came}</strong> {aisf.came === 1 ? 'session' : 'sessions'}{#if aisf.makeups}, {aisf.makeups} as a make-up{/if}.</p>
								<ol class="weeks" aria-label="Attendance by week">
									{#each weeks as n}
										{@const value = aisf.marks.get(n)}
										<li class={value ?? ''} title="Week {n}: {value ? MARK_NAME[value] : 'Not marked'}"><span class="p-muted">W{n}</span>{value ? MARK[value] : '–'}</li>
									{/each}
								</ol>
								{#each aisf.standouts as standout}
									<p class="p-small"><i class="fa-solid fa-star star" aria-hidden="true"></i><strong>Stood out in week {standout.week}</strong>{#if $peopleById.has(standout.by)}, marked by <Who id={standout.by} />{/if}{#if standout.note}: “{standout.note}”{/if}</p>
								{:else}
									<p class="p-small p-muted">No facilitator has marked them as standing out.</p>
								{/each}
							</div>
							{/if}

							<div class="box">
								<h3>AI detection</h3>
								{#if application.ai}
									<p class="p-small"><strong>{percent(application.ai.ai)} AI-written</strong>{#if application.ai.assisted}, {percent(application.ai.assisted)} AI-assisted{/if}</p>
									<p class="p-small p-muted">Pangram: {application.ai.label}, {shortDay(application.ai.at)}</p>
									{#if application.ai.marks?.length}<p class="p-small">In the answers: <mark class="ai">AI-written</mark> <mark class="assisted">AI-assisted</mark></p>{/if}
									{#if partial(application)}<p class="p-small p-muted">Only {percent(highlighted(application))} is highlighted. This check did not keep where the rest is.</p>{/if}
								{:else}
									<p class="p-small p-muted">Not checked by Pangram yet.</p>
								{/if}
							</div>
						</div>
					</div>
				{/if}
			</li>
		{:else}
			<li class="p-muted none">{group.empty}</li>
		{/each}
	</ul>
	{/each}
</section>

<style>
	/* The exec tally spans the card: every exec gets an equal share of the width, centred in it. */
	.tally { display: flex; flex-wrap: wrap; gap: 10px 0; padding: 12px 6px; margin-bottom: 12px; }
	.tally > div { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 6px; padding: 0 8px; border-left: 1px solid var(--maia-border); overflow-wrap: anywhere; }
	.tally > div:first-child { border-left: 0; }
	.tally strong { font-variant-numeric: tabular-nums; }
	.tally .characters { flex-basis: 100%; text-align: center; font-variant-numeric: tabular-nums; }
	.tally .up { color: var(--p-ok); font-variant-numeric: tabular-nums; }
	/* On a phone, four to a row with the name above its count. */
	@media (max-width: 700px) {
		.tally > div { flex: 1 1 22%; border-left: 0; padding: 0 4px; }
		.tally > div > span:first-child { flex-basis: 100%; text-align: center; }
	}
	.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.tick { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
	button.p-link { background: none; border: 0; padding: 0; font: inherit; cursor: pointer; }
	.clear { margin-left: 10px; }
	.filters input[type='search'] { width: 220px; }
	li { padding: 0 !important; }
	.none { padding: 14px 16px !important; }
	/* One shared set of columns on every row, each a share of the width, so the columns line up down the list
	   and narrow together. Every cell keeps to one line and cuts long text short; the full text is in its tooltip. */
	section.p-card:not(.tally) { container-type: inline-size; }
	.row { display: grid; grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1.5fr) 16px; align-items: center; gap: 16px; width: 100%; padding: 12px 16px; text-align: left; }
	.row:not(.exec) { grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.5fr) 16px; }
	.row:hover { background: var(--p-hover); }
	.row { cursor: pointer; }
	.expand { display: grid; place-items: center; width: 28px; height: 28px; margin: 0 -6px; border-radius: var(--p-radius); font-size: 11px; color: var(--maia-muted); }
	/* Only as wide as the name, so the rest of the row still opens the application. */
	.name { justify-self: start; max-width: 100%; font-weight: 600; }
	.who { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 10px; align-items: center; min-width: 0; }
	.who > :global(.p-avatar) { grid-row: span 2; width: 30px; height: 30px; font-size: 11.5px; }
	.cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	strong { font-weight: 600; }
	.narrow { display: none; }
	.notes > span + span { margin-left: 8px; }
	.votes .dot { margin-right: 4px; vertical-align: -1px; }
	.votes .dot:last-of-type { margin-right: 8px; }
	/* Airtable-style option pills: a light fill with dark text, the same in both themes. */
	/* The rating's own colour, mixed with the page so it reads in both themes. */
	.chip { display: inline-block; padding: 1px 8px; border-radius: var(--p-radius); font-size: 13px; line-height: 20px; white-space: nowrap; color: var(--maia-ink); background: color-mix(in srgb, var(--tone) 60%, transparent); }
	:global(.dark) .chip { color: color-mix(in srgb, var(--tone) 80%, var(--maia-ink)); background: color-mix(in srgb, var(--tone) 24%, transparent); }
	.chip.dot { width: 10px; height: 10px; padding: 0; border-radius: 50%; background: color-mix(in srgb, var(--tone) 82%, var(--maia-ink)); }
	:global(.dark) .chip.dot { background: var(--tone); }
	.detail { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(300px, 1fr); gap: 28px; padding: 6px 16px 20px; align-items: start; }
	dl { margin: 0; }
	dt { font-size: 13px; font-weight: 600; color: var(--maia-muted); margin-top: 12px; }
	dd { margin: 2px 0 0; overflow-wrap: anywhere; }
	.basics { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 14px; margin: 8px 0; font-size: 14px; }
	.basics dt, .basics dd { margin: 0; }
	.basics dt { font-weight: 400; }
	.basics a { word-break: break-all; }
	/* Paragraphs of an answer sit apart by the same gap, however many blank lines were typed. */
	.answer :global(p) { margin: 0 0 10px; }
	.answer :global(p:last-child) { margin-bottom: 0; }
	mark, .answer :global(mark) { color: inherit; border-radius: 3px; padding: 1px 0; }
	/* Orange for AI-written, a paler amber for AI-assisted. */
	mark.ai, .answer :global(mark.ai) { background: color-mix(in srgb, #f97316 42%, transparent); }
	mark.assisted, .answer :global(mark.assisted) { background: color-mix(in srgb, #f59e0b 22%, transparent); text-decoration: underline dashed color-mix(in srgb, #f59e0b 80%, transparent); text-underline-offset: 3px; }
	.box mark { padding: 1px 6px; }
	.aside { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
	.box { border: 1px solid var(--maia-border); border-radius: var(--p-radius); padding: 12px 14px; }
	h3 { margin: 0 0 10px; font-size: 14px; }
	h3 span { font-weight: 400; margin-left: 4px; }
	h4 { margin: 14px 0 4px; font-size: 13px; color: var(--maia-muted); font-weight: 600; }
	.box p { margin: 0 0 6px; }
	.box p:last-child { margin-bottom: 0; }
	.stage { display: flex; align-items: center; gap: 8px; margin: 0; padding: 14px 16px 6px; }
	.stage:first-of-type { border-top: 0; }
	.stage span { font-weight: 400; margin: 0; }
	.among { color: var(--maia-muted); margin-bottom: 10px !important; }
	.score { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; margin-bottom: 6px; }
	.box p.scale { margin: 0 0 10px; }
	.five { display: flex; flex-wrap: wrap; gap: 4px; }
	.five button { min-width: 30px; padding: 0 8px; height: 26px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); font-size: 13px; color: var(--maia-muted); transition: background 120ms ease, color 120ms ease, border-color 120ms ease; }
	.five button:hover { border-color: var(--maia-accent); color: var(--maia-ink); }
	.five button.on { background: var(--maia-accent); border-color: var(--maia-accent); color: #fff; }
	.options { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
	.options .chip { opacity: 0.55; border: 2px solid transparent; line-height: 22px; transition: opacity 120ms ease, border-color 120ms ease; }
	.options .chip:hover { opacity: 0.85; }
	.options .chip.on { opacity: 1; border-color: var(--maia-ink); font-weight: 600; }
	.earlier { margin: -2px 0 10px; }
	textarea { min-height: 72px; }
	/* The facilitator's note: the same 13px as the labels beside it, whatever the design's input size,
	   two lines tall to start, growing as they write. */
	.box textarea.note { font-size: 13px; line-height: 1.45; padding: 6px 10px; min-height: calc(2 * 1.45em + 14px); max-height: 240px; field-sizing: content; }
	.exec-link { margin: -4px 0 0; }
	.save { display: flex; align-items: center; gap: 12px; margin-top: 10px; }
	.review { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; padding: 8px 0; }
	.review:first-of-type { border-top: 0; padding-top: 0; }
	.review p:first-child { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
	.said { white-space: pre-wrap; overflow-wrap: anywhere; }
	.flag { color: var(--p-bad); font-weight: 600; }
	.few { font-weight: 600; color: var(--maia-ink); }
	.flagged { border-color: var(--p-bad); }
	.flagged h3 { color: var(--p-bad); }
	/* A facilitator's ratings, one per line: the axis on the left, where the fellow stands on the right. */
	.box p.rating { display: flex; justify-content: space-between; gap: 12px; margin: 0 0 2px; }
	.rating strong { white-space: nowrap; }
	.contact { display: flex; flex-wrap: wrap; gap: 2px 10px; }
	.box p.email-state { margin: 0; }
	/* Status and decision, half the width each. */
	.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
	.pair :global(.p-select) { width: 100%; }
	.box h3.then { margin-top: 16px; }
	/* One box per week, sharing the full width. */
	.weeks { list-style: none; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; margin: 8px 0; padding: 0; }
	.weeks li { display: flex; flex-direction: column; align-items: center; padding: 3px 0 !important; border: 1px solid var(--maia-border); border-radius: var(--p-radius); font-size: 13px; color: var(--maia-muted); }
	.weeks span { font-size: 11px; }
	.star { color: var(--p-warn); font-size: 11px; margin-right: 6px; }
	.weeks .present { color: var(--p-ok); }
	.weeks .makeup { color: var(--maia-accent); }
	/* On a phone the filters fill the width, and the decision gets more
	   room for its text. */
	@media (max-width: 560px) {
		.filters input[type='search'] { width: 100%; }
		.filters > :global(.p-select) { flex: 1 1 auto; }
		.pair :global(.p-select) { padding-inline: 8px; gap: 4px; }
	}
	/* Narrower, the applied date moves under the name, then the notes and reviews go too. */
	@container (max-width: 820px) {
		.row.exec { grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 1.5fr) minmax(0, 1.5fr) 16px; }
		.row:not(.exec) { grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 1.5fr) 16px; }
		.applied { display: none; }
		.narrow { display: inline; }
	}
	@container (max-width: 600px) {
		.row.exec, .row:not(.exec) { grid-template-columns: minmax(0, 1fr) fit-content(45%) 16px; gap: 12px; }
		.notes, .votes, .emailed { display: none; }
	}
	/* With the résumé beside them, the answers and the review boxes share the left column and the résumé
	   keeps to the right, held in view while the left side scrolls. */
	.detail.split { grid-template-columns: minmax(0, 1fr); }
	.viewer { display: flex; flex-direction: column; height: 75vh; margin-top: 12px; border: 1px solid var(--maia-border); border-radius: var(--p-radius); overflow: hidden; }
	/* Moved by splitScreen to the right half of the window, full height. */
	.viewer:global(.split-screen) { position: fixed; top: 0; right: 0; bottom: 0; width: 50vw; height: auto; margin: 0; z-index: 1000; border: 0; border-left: 1px solid var(--maia-border); border-radius: 0; background: var(--maia-canvas); }
	/* Open and Hide at the left of its bar there, clear of anything floating at the window's top right. */
	:global(.split-screen) .viewer-bar > :is(a, button) { order: -1; }
	.viewer-bar { display: flex; align-items: center; gap: 12px; padding: 6px 10px; border-bottom: 1px solid var(--maia-border); }
	.sheets { flex: 1; display: flex; gap: 4px; min-width: 0; overflow-x: auto; }
	.sheet { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 2px 8px; border: 1px solid transparent; border-radius: var(--p-radius); background: none; color: var(--maia-muted); cursor: pointer; }
	.sheet.on { border-color: var(--maia-border); color: var(--maia-ink); font-weight: 600; }
	.viewer-bar a { white-space: nowrap; }
	.viewer iframe { flex: 1; width: 100%; border: 0; background: #fff; }
	.unshown { padding: 16px; }
	/* Exec's header: the filters on one line, the count and the two switches on the line beneath. */
	header.stacked { flex-direction: column; align-items: stretch; }
	.filters.second { justify-content: space-between; margin-top: 8px; }
	.ticks { display: inline-flex; flex-wrap: wrap; gap: 6px 16px; }
	@media (max-width: 900px) {
		.detail, .detail.split { grid-template-columns: 1fr; gap: 8px; }
	}
</style>
