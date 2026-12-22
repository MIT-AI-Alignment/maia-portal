<script lang="ts">
	import { majorLabel } from '$lib/portal/courses';
	import { yearLabel } from '$lib/portal/studies';
	import Who from '$lib/portal/components/Who.svelte';
	import { splitScreen } from '$lib/portal/split';
	// Membership applications, synced from the application form. Exec sees all of them: each
	// saves one decision with a comment and sees what the other reviewers said. A fellow's
	// facilitators see the application and its status and say what they know of the fellow
	// (a rating on a few axes and a note); they are not shown reviews and do not vote.
	// Two modes, never mixed: "exec" (Member apps page, exec only) and "facilitator" (AISF's
	// Membership view, only applicants from your own cohorts, even for exec who facilitate).
	import Select from '$lib/portal/components/Select.svelte';
	import Avatar from '$lib/portal/components/Avatar.svelte';
	import { db, decideMembership, filling, giveContext, me, peopleById, stageMembership, weighIn } from '$lib/portal/store';
	import { CONTEXT_AXES, FINAL_DECISIONS, PERCENTILES, REVIEW_STAGES, STANCES, TERM, can, currentWeek, type ContextAxis, type MembershipApplication, type RegisterStatus } from '$lib/portal/model';
	import { WEEKS, runsAisf } from '$lib/portal/aisf';
	import { shortTerm } from '$lib/portal/history';
	import { decided, essayParts } from '$lib/portal/memberApps';
	import { stageOf } from '$lib/portal/reviewStage';
	import { CYCLE, isEarlier } from '$lib/portal/reviewCycle';
	import { ACCEPT_FROM, AISF_FROM, APPLY_FROM, RATING_POINTS, average, needsOpinion } from '$lib/portal/decisionRule';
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
	const START: Filters = { cycle: 'current', stage: 'open', review: 'todo', decision: 'any', waiting: false, split: false, flaggedOnly: false };
	const ANY: Filters = { ...START, stage: 'any', review: 'any' };
	let filters: Filters = { ...START };
	let order = 'newest';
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
	// The group a facilitator ranks against: their own fellows who came to at least one session.
	$: theirs = new Set($db.cohorts.filter(c => c.facilitatorIds.includes(person.id)).map(c => c.id));
	// Exec mode lists everyone who applied; facilitator mode only the applicants from your own cohorts.
	$: mine = $db.membership.filter(m => m.personId !== person.id && (exec || theirs.has($peopleById.get(m.personId ?? '')?.cohortId ?? '')));
	// Exec see one review cycle at a time. A facilitator's list has no cycles.
	$: earlier = new Set(exec ? mine.filter(m => isEarlier(m, mine)).map(m => m.id) : []);
	$: pool = exec ? mine.filter(m => earlier.has(m.id) === (filters.cycle === 'earlier')) : mine;
	$: came = new Set([...$db.register.filter(r => r.status === 'present' || r.status === 'makeup').map(r => r.personId), ...$db.forms.map(f => f.personId)]);
	$: fellows = $db.people.filter(p => p.cohortId && theirs.has(p.cohortId) && came.has(p.id)).length;
	// What a facilitator has said about this fellow, and the form for saying it.
	$: said = (m: MembershipApplication) => (m.context ?? []).find(c => c.by === person.id);
	let about: { ratings: Partial<Record<ContextAxis, number>>; note: string } = { ratings: {}, note: '' };
	// Compared axis by axis: the database hands the ratings back with their keys in another order.
	const same = (m: MembershipApplication) => AXES.every(([axis]) => about.ratings[axis] === said(m)?.ratings?.[axis]) && about.note.trim() === (said(m)?.note ?? '');
	const tell = (m: MembershipApplication) => giveContext(m.id, about.ratings as Record<string, number>, about.note);
	// Year and course, from the roster or from their AISF application.
	$: background = (m: MembershipApplication) => {
		const p = $peopleById.get(m.personId ?? '');
		const applied = $db.applications.find(a => a.email === m.email);
		return [p?.year ? yearLabel(p.year) : applied?.year, p?.course ? majorLabel(p.course) : applied?.course].filter(Boolean).join(', ');
	};
	// Earlier involvement grouped by term, in the order given (newest first). "FA'26" reads as "Fall 2026".
	const SEASONS: Record<string, string> = { IAP: 'IAP', SP: 'Spring', SU: 'Summer', FA: 'Fall' };
	const termName = (when: string) => { const [, season, year] = when.match(/^([A-Z]+)'(\d\d)$/) ?? []; return season ? `${SEASONS[season] ?? season} 20${year}` : when || 'Undated'; };
	const byTerm = (lines: { what: string; when: string; note?: string }[]) =>
		lines.reduce<{ when: string; lines: typeof lines }[]>((groups, line) => {
			const last = groups[groups.length - 1];
			if (last?.when === line.when) last.lines.push(line); else groups.push({ when: line.when, lines: [line] });
			return groups;
		}, []);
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
		(!f.waiting || awaited(m)) && (!f.split || needsOpinion(m)) && (!f.flaggedOnly || !!m.airtable?.flag);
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
	const SORTS: Record<string, (a: MembershipApplication, b: MembershipApplication) => number> = {
		newest: (a, b) => b.at.localeCompare(a.at),
		oldest: (a, b) => a.at.localeCompare(b.at),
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
		{ label: 'Ready for your review', items: list.filter(m => !awaited(m)), empty: 'Nothing is waiting on you.' },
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
	/** The average behind the decision. Nothing to show with a Strong accept, which accepts without one. */
	function lean(m: MembershipApplication) {
		const mean = m.reviews.some(r => r.stance === 'Strong accept') ? undefined : average(m);
		return mean === undefined ? '' : signed(mean, 1);
	}
	const signed = (n: number, digits = 0) => `${n > 0 ? '+' : n < 0 ? '\u2212' : ''}${Math.abs(n).toFixed(digits)}`;
	const POINTS = Object.entries(RATING_POINTS);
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

	// The review being written. Nothing is kept until Save.
	let draft: { stance: string; note: string } = { stance: '', note: '' };
	function toggle(m: MembershipApplication) {
		open = open === m.id ? '' : m.id;
		sheet = 0;
		draft = { stance: m.reviews.find(r => r.by === person.id)?.stance ?? '', note: m.reviews.find(r => r.by === person.id)?.note ?? leftNote(m) };
		about = { ratings: { ...(said(m)?.ratings ?? {}) }, note: said(m)?.note ?? '' };
	}
	// The comment left behind by a rating they took back.
	const leftNote = (m: MembershipApplication) => m.airtable?.withdrawn?.find(w => w.by === person.id)?.note ?? '';
	const mineOn = (m: MembershipApplication) => m.reviews.find(r => r.by === person.id);
	const unchanged = (m: MembershipApplication) => draft.stance === (mineOn(m)?.stance ?? '') && draft.note.trim() === (mineOn(m)?.note ?? '');
	const onOffer = (stance: string): stance is (typeof STANCES)[number] => (STANCES as readonly string[]).includes(stance);
	const save = (m: MembershipApplication) => { if (draft.stance === '' ? mineOn(m) : onOffer(draft.stance)) weighIn(m.id, draft.stance as (typeof STANCES)[number] | '', draft.note); };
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
		const marks = new Map<number, RegisterStatus>($db.register.filter(r => r.personId === id).map(r => [r.week, r.status]));
		// A weekly form names the session they came to, so it counts as attending (at another cohort's, a make-up).
		for (const f of $db.forms) {
			if (f.personId !== id) continue;
			const mark = marks.get(f.week);
			if (mark !== 'present' && mark !== 'makeup') marks.set(f.week, f.cohortId === cohortId ? 'present' : 'makeup');
		}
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
	<section class="p-card rule" aria-labelledby="rule-title">
		<h3 id="rule-title">How ratings set the decision</h3>
		<dl>
			<dt>One is enough</dt>
			<dd><span class="set"><span class="chip" style:background={color('Strong accept')}>Strong accept</span> sets the decision to Accept</span></dd>
			<dt>Otherwise, two or more are averaged</dt>
			<dd>{#each POINTS as [option, points]}<span class="set"><span class="chip" style:background={color(option)}>{option}</span> <span class="p-num">{signed(points)}</span></span>{/each}</dd>
			<dt>If two average exactly 0</dt>
			<dd>Third opinion needed, and no decision until then</dd>
			<dt>Average, if they haven't done AISF</dt>
			<dd>
				<span class="set"><span class="chip" style:background={color('Accept')}>Accept</span> {signed(ACCEPT_FROM, 1)} or more</span>
				<span class="set"><span class="chip" style:background={color('AISF accept')}>AISF accept</span> {signed(AISF_FROM, 1)} or more</span>
				<span class="set"><span class="chip" style:background={color('AISF apply')}>AISF apply</span> {signed(APPLY_FROM)} or more</span>
				<span class="set"><span class="chip" style:background={color('Reject')}>Reject</span> lower</span>
			</dd>
			<dt>Average, if they've done AISF</dt>
			<dd>
				<span class="set"><span class="chip" style:background={color('Accept')}>Accept</span> {signed(ACCEPT_FROM, 1)} or more</span>
				<span class="set"><span class="chip" style:background={color('Reject')}>Reject</span> lower</span>
			</dd>
		</dl>
		<p class="p-small p-muted">Click your rating again to clear it. Nothing is set while the status is Interviewing. You can still pick a decision yourself, and it stays. Setting a decision doesn't send the email.</p>
	</section>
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

<section class="p-card">
	<header class:stacked={exec}>
		<div class="filters">
			<input class="p-input" type="search" bind:value={query} placeholder="Search applicants" aria-label="Search applicants" />
			{#if exec}
				<Select bind:value={filters.cycle} label="Review cycle" on:change={recycle} options={[
					{ value: 'current', label: `${CYCLE.name} (${mine.length - earlier.size})` },
					{ value: 'earlier', label: `Earlier applications (${earlier.size})` }
				]} />
				<Select bind:value={filters.stage} label="Status" on:change={refilter} options={[
					{ value: 'any', label: `Any status (${counted({ stage: 'any' })})` },
					{ value: 'open', label: `Not finalized (${counted({ stage: 'open' })})` },
					...REVIEW_STAGES.map(stage => ({ value: stage, label: `${stage} (${counted({ stage })})` }))
				]} />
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
				<Select bind:value={order} label="Order" options={[
					{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'fewest', label: 'Fewest reviews first' }
				]} />
				<label class="tick p-small" title="Show only fellows whose facilitator has not given feedback yet"><input type="checkbox" bind:checked={filters.waiting} on:change={refilter} /> Waiting on facilitator feedback ({counted({ waiting: true })})</label>
				<label class="tick p-small" title="Show only applications whose two ratings average 0, so nothing is decided yet"><input type="checkbox" bind:checked={filters.split} on:change={refilter} /> Third opinion needed ({counted({ split: true })})</label>
				{#if flags}<label class="tick p-small" title="Show only applications flagged for exec review"><input type="checkbox" bind:checked={filters.flaggedOnly} on:change={refilter} /> Flagged ({counted({ flaggedOnly: true })})</label>{/if}
			{/if}
		</div>
		{#if exec}
			<div class="filters second">
				<span class="p-small p-muted">Showing {list.length} of {pool.length} {#if filtered}<button type="button" class="p-link clear" on:click={reset}>Clear filters</button>{/if}</span>
				<span class="ticks">
					<label class="tick p-small" title="Hide other reviewers' ratings and comments, so they do not sway yours"><input type="checkbox" checked={hideOthers} on:change={event => setHideOthers(event.currentTarget.checked)} /> Hide others' reviews</label>
					<label class="tick p-small" title="Show the résumé next to the answers when you open an application"><input type="checkbox" checked={beside} on:change={event => setBeside(event.currentTarget.checked)} /> Résumé side by side</label>
				</span>
			</div>
		{:else}
			<span class="p-small p-muted">Applicants from your cohorts, as their facilitator</span>
		{/if}
	</header>
	{#each groups as group (group.label)}
	{#if group.label}<h3 class="stage">{group.label}<span class="p-muted">{group.items.length}</span></h3>{/if}
	<ul class="p-list">
		{#each group.items as application (application.id)}
			{@const expanded = open === application.id}
			{@const yours = mineOn(application)}
			<li id="app-{application.id}">
				<button title="Show or hide this application" type="button" class="row" class:exec aria-expanded={expanded} on:click={() => toggle(application)}>
					<span class="who">
						<strong class="cut">{application.name}</strong>
						<span class="p-small p-muted cut">
							{[application.email, cohort(application) && `Fellow in ${cohort(application)}`, background(application)].filter(Boolean).join(', ')}<span class="narrow">, Applied {shortDay(application.at)}</span>
						</span>
					</span>
					<span class="p-small p-muted notes cut">
						{#if exec}{#if application.airtable?.flag}<span class="flag" title={application.airtable.flag}>Flagged</span>{/if}{#if (application.context ?? []).length}<span title="{(application.context ?? []).map(entry => reviewer(entry.by)).join(', ')} wrote about them as their facilitator">Facilitator feedback</span>{/if}
						{:else}{said(application) ? 'Feedback given' : ''}{/if}
					</span>
					{#if exec && hideOthers}<span class="p-small p-muted votes cut">{#if yours}<span class="chip dot" style:background={color(yours.stance)} title="You: {yours.stance}"></span>Reviewed{:else}Not reviewed by you{/if}</span>
					{:else if exec}<span class="p-small p-muted votes cut">{#each application.reviews as review}<span class="chip dot" style:background={color(review.stance)} title="{reviewer(review.by)}: {review.stance}"></span>{/each}{#if application.reviews.length}{application.reviews.length} {application.reviews.length === 1 ? 'review' : 'reviews'}{#if lean(application)}, <span class="p-num">{lean(application)}</span>{/if}{:else}No reviews{/if}</span>{/if}
					<span class="p-small p-muted applied cut" title="Date they applied">Applied {shortDay(application.at)}</span>
					<span class="p-small status cut" class:p-ok={application.status === 'approved'} class:p-bad={application.status === 'declined'} title={application.airtable?.emailedAt ? `Decision email sent ${shortDay(application.airtable.emailedAt)}` : application.status === 'pending' ? 'No decision email sent yet' : 'No decision email found'}>{held(application) ? 'Decision set, email not sent' : exec && application.status === 'pending' && !finalOf(application) ? (needsOpinion(application) ? 'Third opinion needed' : stageOf(application)) : STATUS[application.status]}{#if application.airtable?.emailedAt}<span class="p-muted emailed">, emailed {shortDay(application.airtable.emailedAt)}</span>{/if}</span>
					<i class="fa-solid fa-chevron-{expanded ? 'up' : 'down'}" aria-hidden="true"></i>
				</button>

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
									<iframe src={viewing.src} title="{viewing.name}, from {application.name}"></iframe>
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
								{#if application.airtable?.past?.length}
									<h4>With MAIA before</h4>
									<div class="past">
										{#each byTerm(application.airtable.past) as group (group.when)}
											<span class="p-small p-muted term">{termName(group.when)}</span>
											<ul>
												{#each group.lines as line}<li class="p-small"><span>{line.what}</span>{#if line.note} <span class="p-muted">{line.note}</span>{/if}</li>{/each}
											</ul>
										{/each}
									</div>
								{:else if exec}
									<p class="p-small p-muted">No earlier involvement on record in MAIA People.</p>
								{/if}
							</div>
							{#if !exec}
								<form class="box" on:submit|preventDefault={() => tell(application)}>
									<h3>Facilitator feedback</h3>
									<p class="p-small among">Where they stand among your {fellows} fellows who came to at least one session.</p>
									{#each AXES as [axis, label]}
										<div class="axis">
											<span class="p-small">{label}</span>
											<span class="five" role="radiogroup" aria-label="{label}, as a percentile of your fellows">
												{#each STANDINGS as option}<button type="button" role="radio" aria-checked={about.ratings[axis] === option.value} class:on={about.ratings[axis] === option.value} title="{option.label} of your fellows who came to at least one session" on:click={() => (about.ratings = { ...about.ratings, [axis]: option.value })}>{option.label}</button>{/each}
											</span>
										</div>
									{/each}
									<textarea class="p-input note" rows="2" bind:value={about.note} maxlength="2000" aria-label="What you know of {application.name} from the fellowship"></textarea>
									<div class="save">
										<button title="Save what you know of this fellow. The exec board reads it beside the application." type="submit" class="p-btn primary" disabled={same(application) || (!Object.keys(about.ratings).length && !about.note.trim())}>{said(application) ? 'Save changes' : 'Save feedback'}</button>
										{#if said(application) && same(application)}<span class="p-small p-ok"><i class="fa-solid fa-check" aria-hidden="true"></i> Saved</span>{/if}
									</div>
								</form>
								{#if isExec}<p class="p-small exec-link"><a class="p-link" href="/portal/membership/?open={application.id}" title="Open this application on Member apps, where exec decide">Review as exec</a></p>{/if}
							{:else}
							<form class="box" on:submit|preventDefault={() => save(application)}>
								<h3>Your exec review</h3>
								<div class="options" role="radiogroup" aria-label="Your stance on {application.name}">
									{#each STANCES as option}
										<button type="button" role="radio" class="chip" class:on={draft.stance === option} aria-checked={draft.stance === option} style:background={color(option)} title={draft.stance === option ? 'Click again to clear your rating' : undefined} on:click={() => (draft.stance = draft.stance === option ? '' : option)}>{option}</button>
									{/each}
								</div>
								{#if yours && !onOffer(yours.stance)}<p class="p-small earlier">You rated this <span class="chip" style:background={color(yours.stance)}>{yours.stance}</span> before. Pick one above to change it{#if draft.stance}, or <button type="button" class="p-link" on:click={() => (draft.stance = '')}>clear it</button>{/if}.</p>{/if}
								<textarea class="p-input" bind:value={draft.note} maxlength="2000" aria-label="Your comment on {application.name}"></textarea>
								<div class="save">
									<button title={yours && !draft.stance ? 'Take back your rating. Your comment is kept for you.' : 'Save your stance and comment. Other reviewers see them.'} type="submit" class="p-btn primary" disabled={!draft.stance ? !yours : !onOffer(draft.stance) || unchanged(application)}>{yours && !draft.stance ? 'Remove rating' : yours ? 'Save changes' : 'Save review'}</button>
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
											<p><strong><Who id={review.by} fallback={review.by} /></strong>{#if aisf?.facilitators.has(review.by)}<span class="p-small p-muted">their facilitator</span>{/if}<span class="chip" style:background={color(review.stance)}>{review.stance}</span></p>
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
								{#if application.airtable?.initial}
									<p class="p-small decisions">
										<span>Initial decision <span class="chip" style:background={color(application.airtable.initial)}>{application.airtable.initial}</span></span>
									</p>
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
	.rule { padding: 14px 16px; margin-bottom: 12px; }
	.rule dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px 20px; font-size: 14px; }
	.rule dt { margin: 0; line-height: 22px; font-weight: 400; }
	.rule dd { margin: 0; line-height: 22px; display: flex; flex-wrap: wrap; gap: 6px 18px; }
	.rule .set { display: inline-flex; align-items: center; gap: 5px; }
	.rule > p { margin: 12px 0 0; }
	.tally { display: flex; flex-wrap: wrap; gap: 10px 0; padding: 12px 6px; margin-bottom: 12px; }
	.tally > div { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: 0 6px; padding: 0 8px; border-left: 1px solid var(--maia-border); overflow-wrap: anywhere; }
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
	section.p-card:not(.tally, .rule) { container-type: inline-size; }
	.row { display: grid; grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1.5fr) 16px; align-items: center; gap: 16px; width: 100%; padding: 12px 16px; text-align: left; }
	.row:not(.exec) { grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.5fr) 16px; }
	.row:hover { background: var(--p-hover); }
	.row > i { font-size: 11px; color: var(--maia-muted); }
	.who { display: flex; flex-direction: column; min-width: 0; }
	.cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	strong { font-weight: 600; }
	.narrow { display: none; }
	.notes > span + span { margin-left: 8px; }
	.votes .dot { margin-right: 4px; vertical-align: -1px; }
	.votes .dot:last-of-type { margin-right: 8px; }
	/* Airtable-style option pills: a light fill with dark text, the same in both themes. */
	.chip { display: inline-block; padding: 1px 8px; border-radius: 9px; font-size: 13px; line-height: 20px; color: #1d1f25; white-space: nowrap; }
	.chip.dot { width: 10px; height: 10px; padding: 0; border-radius: 50%; }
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
	.box { border: 1px solid var(--maia-border); border-radius: 8px; padding: 12px 14px; }
	h3 { margin: 0 0 10px; font-size: 14px; }
	h3 span { font-weight: 400; margin-left: 4px; }
	h4 { margin: 14px 0 4px; font-size: 13px; color: var(--maia-muted); font-weight: 600; }
	.box p { margin: 0 0 6px; }
	.box p:last-child { margin-bottom: 0; }
	.stage { display: flex; align-items: baseline; gap: 8px; margin: 0; padding: 14px 16px 6px; font-size: 13.5px; font-weight: 600; }
	.stage:first-of-type { border-top: 0; }
	.stage span { font-weight: 400; margin: 0; }
	.among { color: var(--maia-muted); margin-bottom: 10px !important; }
	.axis { margin-bottom: 10px; }
	.axis > .p-small { display: block; margin-bottom: 4px; }
	.five { display: flex; flex-wrap: wrap; gap: 4px; }
	.five button { padding: 0 8px; height: 26px; border: 1px solid var(--maia-border); border-radius: 6px; font-size: 13px; color: var(--maia-muted); transition: background 120ms ease, color 120ms ease, border-color 120ms ease; }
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
	.flagged { border-color: var(--p-bad); }
	.flagged h3 { color: var(--p-bad); }
	/* A facilitator's ratings, one per line: the axis on the left, where the fellow stands on the right. */
	.box p.rating { display: flex; justify-content: space-between; gap: 12px; margin: 0 0 2px; }
	.rating strong { white-space: nowrap; }
	/* Earlier involvement: each term, then its programs with what they did on the right. */
	.contact { display: flex; flex-wrap: wrap; gap: 2px 10px; }
	.past .term { display: block; margin-top: 8px; }
	.past .term:first-child { margin-top: 0; }
	.past ul { list-style: none; margin: 2px 0 0; padding: 0; }
	/* The program keeps at least half the line; a long status wraps on its side instead of squeezing it. */
	.past li { display: flex; gap: 0 12px; padding: 1px 0 !important; }
	.past li > span:first-child { flex: 1 1 50%; min-width: 50%; overflow-wrap: anywhere; }
	.past li > span:last-child:not(:first-child) { flex: 0 1 auto; max-width: 50%; text-align: right; overflow-wrap: anywhere; }
	.box p.email-state { margin: 0; }
	/* Status and decision, half the width each. */
	.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
	.pair :global(.p-select) { width: 100%; }
	.box h3.then { margin-top: 16px; }
	.decisions { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 12px !important; color: var(--maia-muted); }
	/* One box per week, sharing the full width. */
	.weeks { list-style: none; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; margin: 8px 0; padding: 0; }
	.weeks li { display: flex; flex-direction: column; align-items: center; padding: 3px 0 !important; border: 1px solid var(--maia-border); border-radius: 6px; font-size: 13px; color: var(--maia-muted); }
	.weeks span { font-size: 11px; }
	.star { color: var(--p-warn); font-size: 11px; margin-right: 6px; }
	.weeks .present { color: var(--p-ok); }
	.weeks .makeup { color: var(--maia-accent); }
	/* On a phone the four standings share one row, the filters fill the width, and the decision gets more
	   room for its text. */
	@media (max-width: 560px) {
		.filters input[type='search'] { width: 100%; }
		.filters > :global(.p-select) { flex: 1 1 auto; }
		.pair :global(.p-select) { padding-inline: 8px; gap: 4px; }
		.rule dl { grid-template-columns: minmax(0, 1fr); gap: 4px; }
		.rule dt:not(:first-child) { margin-top: 8px; }
		.five { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
		.five button { padding: 0 2px; font-size: 12.5px; white-space: nowrap; }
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
	.viewer { display: flex; flex-direction: column; height: 75vh; margin-top: 12px; border: 1px solid var(--maia-border); border-radius: 8px; overflow: hidden; }
	/* Moved by splitScreen to the right half of the window, full height. */
	.viewer:global(.split-screen) { position: fixed; top: 0; right: 0; bottom: 0; width: 50vw; height: auto; margin: 0; z-index: 1000; border: 0; border-left: 1px solid var(--maia-border); border-radius: 0; background: var(--maia-canvas); }
	/* Open and Hide at the left of its bar there, clear of anything floating at the window's top right. */
	:global(.split-screen) .viewer-bar > :is(a, button) { order: -1; }
	.viewer-bar { display: flex; align-items: center; gap: 12px; padding: 6px 10px; border-bottom: 1px solid var(--maia-border); }
	.sheets { flex: 1; display: flex; gap: 4px; min-width: 0; overflow-x: auto; }
	.sheet { max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 2px 8px; border: 1px solid transparent; border-radius: 6px; background: none; color: var(--maia-muted); cursor: pointer; }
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
