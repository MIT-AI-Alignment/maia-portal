// What Atlas reads from the portal's other pages: AISF feedback, fellows and applications, member meetings, hours,
// activity, the forum, meetups and Admin. Each look-up shows someone what its page shows them, from their own view cut
// down to where they asked (askAtlas.ts, `narrow`), and keeps that page's rules: who it opens for, and whose name is
// never put beside an answer.
import { feed } from './activity.ts';
import { WEEKS, WEEK_TOPICS, attended, leadsAisf, movement, sessionOf } from './aisf.ts';
import { MINIMUM_RESOLVED, standings } from './brier.ts';
import { checks, seesChecks } from './checks.ts';
import { DIETARY, splitDietary } from './dietary.ts';
import { clock, dayKey, longDay, shortDay, when, WEEKDAYS } from './format.ts';
import { facilitated, fellowWeeks, involvement } from './history.ts';
import { MEETINGS_PER_MONTH, isMeeting, lastMonths, monthRecord, seesMeetings } from './meetings.ts';
import { CARD, PAIRINGS, audienceOf, can, currentWeek, directsAisf, isExample, pollOpen, roleLabel, runsOperations, standing, tally, type Cohort, type Database, type Person, type WeeklyForm } from './model.ts';
import { signed } from './scoring.ts';
import { MEETINGS_OPEN, MEMBER_QUESTIONS, meetingsOpen, notOpen, postsOpen } from './opening.ts';
import { ROUNDS, answerOf, closing, forecasters, inRound, loose, roundBoard, settled } from './rounds.ts';
import type { Promptness } from './promptness.ts';
import { byPerson, spent, totals, type Usage } from './atlasUsage.ts';
import { TOPICS } from './topics.ts';
import type { Scope } from './askAtlas.ts';

/** What some pages show that is not part of the portal's data: read only when it is asked for (server/portal/ask.ts). */
export type Extra = { seen?: Record<string, string>; promptness?: Record<string, Promptness>; channels?: string[] | null; usage?: Usage[] };
export type Ask = { d: Database; person: Person; scope: Scope; origin: string; now: Date; name?: string; week?: number; from?: string; to?: string; extra?: Extra };

export const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);
const nameIn = (d: Database) => (id: string) => d.people.find(p => p.id === id)?.name ?? 'someone';
const average = (values: number[]) => (values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : 0);
const has = (text: string, wanted: string) => text.toLowerCase().includes(wanted);
/** Exec's own channel or a direct message: the only places these are talked about. */
const inside = (scope: Scope) => scope.kind === 'own' || scope.kind === 'exec';
const ELSEWHERE = 'That is not talked about in this channel. They can ask in a direct message.';

// --- AISF ------------------------------------------------------------------------

/** Fewest answers an average is given for, as on the Feedback page, so that no rating can be traced to one fellow. */
export const FEWEST = 3;
/** Content is the rating of the readings. Facilitation is discussion and enjoyment together, averaged for each answer. */
export const rate = { content: (f: WeeklyForm) => f.readings, facilitation: (f: WeeklyForm) => average([f.facilitation, f.session].filter(Boolean)) };
export function rated(forms: WeeklyForm[], by: keyof typeof rate): number | null {
	const values = forms.map(rate[by]).filter(Boolean);
	return values.length >= FEWEST ? Math.round(average(values) * 10) / 10 : null;
}
/** The cohorts whose feedback and fellows this person reads: every one for exec and whoever directs AISF, their own for a facilitator. */
export const readsCohorts = (d: Database, person: Person): Cohort[] =>
	d.cohorts.filter(c => !isExample(c.id) && (leadsAisf(d, person) || c.facilitatorIds.includes(person.id)));

const cohortsOf = (list: Cohort[], d: Database, wanted: string) => {
	const exact = list.filter(c => c.id.toLowerCase() === wanted);
	return exact.length ? exact : list.filter(c => c.facilitatorIds.some(id => has(nameIn(d)(id), wanted)));
};
const cohortLine = (d: Database, c: Cohort) => `${c.id} (${c.facilitatorIds.map(nameIn(d)).join(' and ') || 'no facilitator'})`;

/** How fellows rated the fellowship each week, by cohort, and for one cohort what they and its facilitators wrote. */
export function aisfRatings({ d, person, scope, origin, now, name, week }: Ask): string {
	if (!inside(scope)) return ELSEWHERE;
	const cohorts = readsCohorts(d, person);
	if (!cohorts.length) return 'Weekly ratings are for facilitators, for their own cohorts, and for AISF directors and exec.';
	const wanted = name?.trim().toLowerCase();
	const chosen = wanted ? cohortsOf(cohorts, d, wanted) : cohorts;
	if (!chosen.length) return `No cohort or facilitator called that. The cohorts are ${cohorts.map(c => cohortLine(d, c)).join(', ')}.`;
	const ids = new Set(chosen.map(c => c.id));
	const forms = d.forms.filter(f => ids.has(f.cohortId));
	const weeks = WEEKS.filter(n => n <= currentWeek(now) && (!week || n === week));
	const show = (value: number | null) => value?.toFixed(1) ?? 'too few answers';
	const line = (some: WeeklyForm[]) => `content ${show(rated(some, 'content'))}, facilitation ${show(rated(some, 'facilitation'))}, ${some.length} answers`;
	const lines = [
		'Ratings are out of 7, from the form fellows fill in each week. Content is how informative the readings were. Facilitation is discussion quality and enjoyment together. An average needs three answers. Ratings and comments are shown without fellows\' names: never say or guess whose one is.',
		...weeks.map(n => `Week ${n}${WEEK_TOPICS[n] ? `, ${WEEK_TOPICS[n]}` : ''}: ${line(forms.filter(f => f.week === n))}.`),
		...(week ? [] : [`Whole term: ${line(forms)}.`])
	];
	if (chosen.length > 1) {
		lines.push('By cohort:', ...chosen.map(c => { const own = forms.filter(f => f.cohortId === c.id && (!week || f.week === week)); return `- ${cohortLine(d, c)}: ${line(own)}${week ? '' : `. Facilitation by week: ${weeks.map(n => rated(own.filter(f => f.week === n), 'facilitation')?.toFixed(1) ?? 'none').join(', ')}`}`; }));
	}
	// What people wrote, for one cohort or one week at a time: the whole term's would not fit.
	if (chosen.length === 1 || week) {
		for (const n of [...weeks].reverse()) for (const c of chosen) {
			const some = forms.filter(f => f.week === n && f.cohortId === c.id);
			const said = (label: string, pick: (f: WeeklyForm) => string | undefined) => some.map(f => pick(f)?.trim()).filter(Boolean).slice(0, 12).map(text => `  ${label}: ${cut(text!, 260)}`);
			const wrote = [...said('Biggest update', f => f.takeaway), ...said('Feedback', f => f.improve), ...said('Vibes box', f => f.vibes)];
			const thoughts = d.reflections.filter(r => r.week === n && r.cohortId === c.id).map(r =>
				`  Reflection by ${nameIn(d)(r.by)}: discussion ${r.discussion}, pacing ${r.pacing}, engagement ${r.engagement}${[r.notes, r.curriculum, r.logistics, r.vibes].filter(Boolean).map(text => `. ${cut(text!, 300)}`).join('')}`);
			if (wrote.length || thoughts.length) lines.push(`${c.id}, week ${n}:`, ...wrote, ...thoughts);
		}
	} else lines.push('What fellows wrote, and the facilitators\' reflections, come with a cohort or a facilitator as name, or with a week.');
	lines.push(`Page: ${origin}/portal/aisf/?view=feedback`);
	return lines.join('\n');
}

const MARK = { present: 'came', makeup: 'make-up', absent: 'absent', excused: 'excused' } as const;
/** Fellows and how they came: the term across cohorts, one cohort, or one fellow. */
export function aisfFellows({ d, person, scope, origin, now, name }: Ask): string {
	if (!inside(scope)) return ELSEWHERE;
	const cohorts = readsCohorts(d, person);
	if (!cohorts.length) return 'Fellows\' attendance is for facilitators, for their own cohorts, and for AISF directors and exec.';
	const who = nameIn(d);
	const weeks = WEEKS.filter(n => n <= currentWeek(now) && cohorts.some(c => (sessionOf(d, c.id, n)?.start ?? '9') <= now.toISOString()));
	const ids = new Set(cohorts.map(c => c.id));
	const fellows = d.people.filter(p => p.cohortId && ids.has(p.cohortId) && !isExample(p.id));
	const came = new Map(weeks.map(n => [n, new Set(d.cohorts.flatMap(c => [...attended(d, c.id, n)]))]));
	const total = (p: Person) => weeks.filter(n => came.get(n)!.has(p.id)).length;
	const wanted = name?.trim().toLowerCase();
	const standouts = (some: Set<string>) => d.standouts.filter(s => some.has(s.personId)).sort((a, b) => a.week - b.week).map(s => `${who(s.personId)}, week ${s.week}${s.note ? `: ${cut(s.note, 300)}` : ''} (marked by ${who(s.by)})`);
	const page = `Page: ${origin}/portal/aisf/?view=attendance`;
	const inCohort = wanted ? cohortsOf(cohorts, d, wanted) : [];
	const named = wanted ? fellows.filter(p => has(p.name, wanted)) : [];
	if (wanted && !inCohort.length) {
		if (!named.length) return 'No fellow, cohort or facilitator called that can be seen from here.';
		return [...named.slice(0, 6).map(p => [
			`${p.name}, cohort ${p.cohortId}: came to ${total(p)} of ${weeks.length} weeks. ${weeks.map(n => {
				const entry = d.register.find(r => r.personId === p.id && r.week === n);
				return `Week ${n} ${came.get(n)!.has(p.id) ? (d.forms.some(f => f.personId === p.id && f.week === n && f.cohortId !== p.cohortId) ? 'make-up' : 'came') : entry && entry.status !== 'present' ? MARK[entry.status] : 'did not come'}`;
			}).join(', ')}.`,
			...standouts(new Set([p.id])).map(line => `Stood out: ${line}`)
		].join('\n')), page].join('\n');
	}
	const mark = (p: Person) => `${p.name} ${total(p)} of ${weeks.length}`;
	if (inCohort.length) return [...inCohort.map(c => {
		const own = fellows.filter(p => p.cohortId === c.id);
		const moves = weeks.flatMap(n => { const { joining, elsewhere } = movement(d, c.id, n); return [...joining.map(s => `week ${n}, ${who(s.personId)} joined from ${s.from}`), ...elsewhere.map(s => `week ${n}, ${who(s.personId)} went to ${s.to}`)]; });
		return [
			`${cohortLine(d, c)}, ${WEEKDAYS[c.day]}s ${clock(c.time)}, ${c.room}, ${c.track}, ${own.length} fellows: ${own.map(mark).join('; ')}.`,
			`Came by week: ${weeks.map(n => attended(d, c.id, n).size || 'nobody marked').join(', ')}.`,
			...(moves.length ? [`Make-ups: ${moves.join('; ')}.`] : []),
			...(c.away?.length ? [`Facilitators away: ${c.away.map(a => `${who(a.personId)}, week ${a.week}${a.cover ? ', asked for cover' : ''}`).join('; ')}.`] : []),
			...(c.covers?.length ? [`Covered by: ${c.covers.map(a => `${who(a.personId)}, week ${a.week}`).join('; ')}.`] : []),
			...standouts(new Set(own.map(p => p.id))).map(line => `Stood out: ${line}`)
		].join('\n');
	}), page].join('\n');
	const last = weeks.at(-1) ?? 0;
	const drifting = weeks.length >= 3 ? fellows.filter(p => total(p) && !came.get(last)!.has(p.id) && !came.get(last - 1)!.has(p.id)) : [];
	const waiting = directsAisf(d, person) ? d.switches.filter(s => s.status === 'pending') : [];
	return [
		`${fellows.length} fellows in ${cohorts.length} cohorts, ${weeks.length} weeks held.`,
		`Came each week: ${weeks.map(n => `week ${n} ${fellows.filter(p => came.get(n)!.has(p.id)).length}`).join(', ')}.`,
		`Came every week: ${fellows.filter(p => total(p) === weeks.length).length}. At least three weeks in four: ${fellows.filter(p => total(p) >= Math.ceil(weeks.length * 0.75)).length}. Never came: ${fellows.filter(p => !total(p)).length}.`,
		`Came at least once, then missed the last two weeks: ${drifting.length}${drifting.length ? ` (${drifting.slice(0, 40).map(p => `${p.name}, ${p.cohortId}`).join('; ')})` : ''}.`,
		`Marked as standing out: ${standouts(new Set(fellows.map(p => p.id))).length} times. Ask about one cohort or fellow to see them.`,
		...(waiting.length ? [`Cohort changes waiting for an answer: ${waiting.map(s => `${who(s.personId)}, ${s.from} to ${s.to}`).join('; ')}.`] : []),
		page
	].join('\n');
}

/** AISF applications, for whoever directs AISF: how the round stands, or one applicant in full. */
export function aisfApplications({ d, person, scope, origin, name }: Ask): string {
	if (!inside(scope)) return ELSEWHERE;
	if (!directsAisf(d, person)) return 'AISF applications are for its directors and exec.';
	const list = d.applications.filter(a => !isExample(a.id));
	const page = `Page: ${origin}/portal/membership/?tab=aisf`;
	const wanted = name?.trim().toLowerCase();
	const who = (id: string) => d.people.find(p => p.id === id)?.name ?? id;
	if (wanted) {
		const found = list.filter(a => has(a.name, wanted));
		if (!found.length) return `Nobody called that applied to AISF this term. ${page}`;
		if (found.length > 4) return `${found.length} fit: ${found.slice(0, 20).map(a => a.name).join(', ')}. Ask which.`;
		return [...found.map(a => [
			`${a.name}, ${a.year}, course ${a.course || 'not given'}${a.detail?.university ? `, ${a.detail.university}` : ''}: applied ${shortDay(a.submittedAt)} for the ${a.track.toLowerCase()} track. Decision: ${a.decision ?? 'none'}${a.cohortId ? `, cohort ${a.cohortId}` : ''}.`,
			...(a.detail?.previous ? [`Applied before: ${cut(a.detail.previous, 100)}`] : []),
			...(a.detail?.reviews?.length ? [`Stances: ${a.detail.reviews.map(r => `${who(r.by)}: ${r.stance}`).join('; ')}.`] : []),
			...(a.detail?.scores?.length ? [`Scores: ${a.detail.scores.map(s => `${s.label} ${s.value}`).join(', ')}.`] : []),
			...(a.detail?.ai?.length ? [`Automated reads: ${a.detail.ai.map(r => `${r.by}: ${r.verdict ?? ''} ${cut(r.note ?? '', 200)}`.trim()).join('; ')}`] : []),
			...(a.detail?.notes ? [`Notes: ${cut(a.detail.notes, 600)}`] : []),
			...(a.detail?.answers ?? []).filter(one => one.text).slice(0, 14).map(one => `${cut(one.label, 120)}: ${cut(one.text, 600)}`)
		].join('\n')), page].join('\n\n');
	}
	const by = (pick: (a: (typeof list)[number]) => string) => [...list.reduce((all, a) => all.set(pick(a), (all.get(pick(a)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([key, n]) => `${key} ${n}`).join(', ');
	const before = list.filter(a => /^y/i.test(a.detail?.previous ?? ''));
	const tracks = [...new Set(list.map(a => a.track))];
	return [
		`${list.length} AISF applications${list.length ? `, ${longDay(list.map(a => a.submittedAt).sort()[0])} to ${longDay(list.map(a => a.submittedAt).sort().at(-1)!)}` : ''}.`,
		`Decisions: ${by(a => a.decision ?? 'no decision')}.`,
		...tracks.map(track => { const some = list.filter(a => a.track === track); return `${track}: ${some.length} applied, ${some.filter(a => a.decision === 'Accept').length} accepted.`; }),
		`Applied before: ${before.length}, of whom ${before.filter(a => a.decision === 'Accept').length} accepted this time.`,
		`By year: ${cut(by(a => a.year || 'not given'), 700)}.`, `By course: ${cut(by(a => a.course || 'not given'), 700)}.`, page
	].join('\n');
}

// --- People ----------------------------------------------------------------------

/** One person, as their profile card shows them to the asker. */
export function profile({ d, person, scope, now, extra }: Ask, p: Person): string {
	const organizer = can(person.role, 'register');
	const line = [`${p.name}: ${roleLabel(p.role, standing(p))}`, p.titles?.join(', '), p.year, p.course && `course ${p.course}`, p.contactEmail || p.email].filter(Boolean).join(', ');
	if (!inside(scope)) return line;
	const mine = scope.kind === 'own';
	const months = lastMonths(2, now).map(month => monthRecord(d, p.id, month, d.events, now));
	const leads = organizer ? d.projects.filter(one => one.status === 'active' && one.leadIds.includes(p.id)) : [];
	const helps = organizer ? d.projects.filter(one => one.status === 'active' && one.contributorIds.includes(p.id)) : [];
	const big = d.people.find(one => one.id === p.bigId);
	const littles = d.people.filter(one => one.bigId === p.id);
	const reads = readsCohorts(d, person).some(c => c.id === p.cohortId);
	const weeks = reads ? fellowWeeks(d, p, now).filter(w => w.at && w.at <= now.toISOString()) : [];
	const came = weeks.filter(w => w.status === 'present' || w.status === 'makeup' || attended(d, w.cohortId, w.week).has(p.id)).length;
	const past = (p.history ?? []).filter(item => item.status || item.sessions);
	const prompt = extra?.promptness?.[p.id];
	return [
		line,
		...(p.bio ? [`Bio${p.bioAt ? ` (updated ${longDay(p.bioAt)})` : ''}: ${cut(p.bio.replace(/\s+/g, ' '), 500)}`] : []),
		`Involvement: ${involvement(d, p).map(item => `${item.what}${item.when ? ` (${item.when})` : ''}`).join('; ') || 'none on record'}.`,
		...(leads.length ? [`Leads: ${leads.map(one => one.name).join(', ')}.`] : []), ...(helps.length ? [`Contributes to: ${helps.map(one => one.name).join(', ')}.`] : []),
		...(weeks.length ? [`AISF this term, cohort ${p.cohortId}: came to ${came} of ${weeks.length} weeks.`] : []),
		...(organizer ? facilitated(d, p, now).map(one => `Ran ${one.sessions} sessions of AISF cohort ${one.cohortId}${one.own ? '' : ' as cover'}.`) : []),
		...(past.length ? [`Earlier AISF: ${past.map(item => `${item.when ?? ''} ${item.what}${item.cohort ? `, ${item.cohort}` : ''}${item.status ? `, ${item.status}` : ''}${item.sessions ? `, ${item.sessions} sessions` : ''}`.trim()).join('; ')}.`] : []),
		...(p.role === 'member' && standing(p) === 'active' && meetingsOpen(person) && (organizer || p.id === person.id) ? [`Member meetings: ${months.map(m => `${m.month}: ${m.attended} of ${m.held} held`).join(', ')}. Members are expected at ${MEETINGS_PER_MONTH} a month.`] : []),
		...(big ? [`Their Big: ${big.name}.`] : []), ...(littles.length ? [`Their Littles: ${littles.map(one => one.name).join(', ')}.`] : []),
		...(mine && p.phone ? [`Phone: ${p.phone}`] : []), ...(mine && p.dietary ? [`Dietary needs: ${p.dietary}`] : []), ...(mine && p.card ? [`Office card: ${CARD[p.card]}`] : []),
		...(extra?.seen ? [`Last on the portal: ${extra.seen[p.id] ? longDay(extra.seen[p.id]) : 'never'}.`] : []),
		...(prompt ? [`Promptness: ${prompt.score ?? 'not enough to go on'}${prompt.score === null ? '' : ' of 100'}.`] : [])
	].join('\n');
}

/** Member meetings: what is coming, what was held and who came, and how members stand against two a month. */
export function memberMeetings({ d, person, scope, origin, now }: Ask): string {
	if (!inside(scope)) return ELSEWHERE;
	if (!seesMeetings(person)) return (MEETINGS_OPEN ? 'The member meetings page is for active members and up.' : 'Member meetings are for exec only for now.');
	const all = d.events.filter(isMeeting).sort((a, b) => a.start.localeCompare(b.start));
	const at = now.toISOString();
	const organizer = can(person.role, 'register');
	const held = all.filter(e => e.start < at).reverse();
	const months = lastMonths(4, now);
	const lines = [
		`Coming: ${all.filter(e => e.start >= at).slice(0, 8).map(e => `${e.title}, ${when(e.start, e.end)}`).join('; ') || 'none scheduled'}.`,
		`Held: ${held.length}${held.length ? `. ${held.slice(0, 12).map(e => `${shortDay(e.start)} ${e.title}${organizer ? `, ${d.checkins[e.id]?.length ?? 0} checked in` : ''}`).join('; ')}` : ''}.`,
		`Members are expected at ${MEETINGS_PER_MONTH} a month.`
	];
	if (scope.kind === 'own') lines.push(`The asker: ${months.map(month => { const m = monthRecord(d, person.id, month, all, now); return `${month} ${m.attended} of ${m.held}`; }).join(', ')}.`);
	if (organizer) {
		const members = d.people.filter(p => p.role === 'member' && standing(p) === 'active' && !isExample(p.id));
		for (const month of months.slice(0, 2)) {
			const rows = members.map(p => ({ p, m: monthRecord(d, p.id, month, all, now) }));
			const count = rows[0]?.m.held ?? 0;
			const behind = rows.filter(row => row.m.behind);
			lines.push(`${month}: ${count} held, ${members.length} active members, ${rows.filter(row => row.m.met).length} came to ${MEETINGS_PER_MONTH} or more, ${behind.length} are behind${behind.length && behind.length <= 40 ? ` (${behind.map(row => `${row.p.name} ${row.m.attended}`).join(', ')})` : ''}.`);
		}
		if (held.length && !held.some(e => d.checkins[e.id]?.length)) lines.push('Nobody was checked in at any of them, so who came is not known.');
	}
	return [...lines, `Page: ${origin}/portal/meetings/`].join('\n');
}

/** Who is coming to one event or came to it, for organizers, who take its attendance. */
export function eventPeople(d: Database, person: Person, id: string, now: Date): string {
	const who = nameIn(d);
	const names = (ids: string[] = []) => `${ids.length}${ids.length ? ` (${ids.slice(0, 60).map(who).join(', ')})` : ''}`;
	const event = d.events.find(e => e.id === id);
	if (!event || !can(person.role, 'register')) return '';
	return [
		...(d.rsvps[id]?.length ? [`Said they are going: ${names(d.rsvps[id])}.`] : []),
		...(event.sections ?? []).map(section => `Signed up for ${section.name}: ${names((event.signups ?? []).filter(one => one.sectionId === section.id).map(one => one.personId))}.`),
		...(event.start <= now.toISOString() ? [d.checkins[id]?.length ? `Checked in: ${names(d.checkins[id])}.` : 'No check-ins are recorded.'] : []),
		...(event.topics?.length ? [`Topics: ${event.topics.map(one => TOPICS[one]?.label ?? one).join(', ')}`] : []),
		...(event.readings?.length ? [`Readings: ${event.readings.map(one => `${one.title}${one.url ? ` ${one.url}` : ''}`).join('; ')}`] : [])
	].join('\n');
}

// --- Projects together -----------------------------------------------------------

const inPeriod = (date: string, { from, to }: Ask) => (!from || date >= from) && (!to || date <= to);
const period = ({ from, to }: Ask) => (from || to ? ` from ${from ?? 'the start'} to ${to ?? 'today'}` : ' on record');

/** Hours by person and by project, over every project that can be seen from here. */
export function hours(ask: Ask): string {
	const { d, origin, name } = ask;
	const who = nameIn(d);
	const wanted = name?.trim().toLowerCase();
	const entries = feed(d, true).filter(e => e.hours && !isExample(e.project.id) && inPeriod(e.date, ask) && (!wanted || has(who(e.authorId), wanted)));
	if (!entries.length) return `No hours${period(ask)}${wanted ? ' for anyone of that name' : ''} in the projects that can be seen from here.`;
	const people = new Map<string, Map<string, number>>(), projects = new Map<string, number>();
	for (const e of entries) {
		const own = people.get(e.authorId) ?? new Map<string, number>();
		people.set(e.authorId, own.set(e.project.name, (own.get(e.project.name) ?? 0) + e.hours));
		projects.set(e.project.name, (projects.get(e.project.name) ?? 0) + e.hours);
	}
	const sum = (some: Map<string, number>) => [...some.values()].reduce((all, n) => all + n, 0);
	const sorted = (some: Map<string, number>) => [...some].sort((a, b) => b[1] - a[1]);
	const rows = [...people].sort((a, b) => sum(b[1]) - sum(a[1]));
	return [
		`${sum(projects)} hours${period(ask)}, ${shortDay(entries.at(-1)!.date)} to ${shortDay(entries[0].date)}. AISF facilitation counts three hours for each session run.`,
		...(wanted ? [] : [`By project: ${sorted(projects).map(([one, n]) => `${one} ${n}`).join(', ')}.`]),
		`By person: ${rows.slice(0, 50).map(([id, own]) => `${who(id)} ${sum(own)} (${sorted(own).map(([one, n]) => `${one} ${n}`).join(', ')})`).join('; ')}${rows.length > 50 ? `; and ${rows.length - 50} more` : ''}.`,
		`Page: ${origin}/portal/projects/`
	].join('\n');
}

/** What people wrote in the logbooks lately, across projects. */
export function recentActivity(ask: Ask): string {
	const { d, origin, name, now } = ask;
	const who = nameIn(d);
	const wanted = name?.trim().toLowerCase();
	const since = ask.from ?? dayKey(new Date(now.getTime() - 14 * 864e5));
	const entries = feed(d, true).filter(e => !isExample(e.project.id) && inPeriod(e.date, { ...ask, from: since }) && (!wanted || has(who(e.authorId), wanted) || has(e.project.name, wanted)));
	return [
		`${entries.length} entries since ${shortDay(since)}${entries.length > 40 ? ', the newest 40 listed' : ''}.`,
		...entries.slice(0, 40).map(e => `- ${e.date}, ${e.project.name}, ${who(e.authorId)}${e.hours ? `, ${e.hours} h` : ''}: ${cut(e.text, 200)}`), `Page: ${origin}/portal/projects/`
	].join('\n');
}

// --- Forum and meetups -----------------------------------------------------------

/** Posts, polls and forecasts, or one post with its comments. Who picked what in a poll is never known here, and nobody's
 * own probability is given. */
export function forum({ d, person, scope, origin, now, name }: Ask): string {
	if (!inside(scope)) return ELSEWHERE;
	const all = postsOpen(person);
	const who = nameIn(d);
	const wanted = name?.trim().toLowerCase();
	const about = (id: string) => ({ comments: d.comments.filter(c => c.postId === id), notes: d.annotations.filter(a => a.postId === id && a.note) });
	if (wanted && all) {
		const post = d.posts.find(p => has(p.title, wanted));
		if (post) {
			const { comments, notes } = about(post.id);
			return [
				`${post.title}, posted by ${who(post.authorId)} on ${shortDay(post.createdAt)}${post.byline ? `, written by ${post.byline}` : ''}. ${origin}/portal/forum/${post.id}/`,
				cut(post.paragraphs.join('\n'), 4000),
				...comments.slice(0, 40).map(c => `Comment by ${who(c.authorId)}: ${cut(c.body, 400)}`), ...notes.slice(0, 20).map(a => `Note by ${who(a.authorId)}: ${cut(a.note!, 300)}`)
			].join('\n');
		}
	}
	const at = now.toISOString();
	const fits = (title: string) => !wanted || has(title, wanted);
	const polls = d.polls.filter(p => fits(p.title)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15);
	const questions = loose(d.questions).filter(q => fits(q.title)).sort((a, b) => a.closes.localeCompare(b.closes));
	const board = wanted ? [] : standings(d.people.map(p => p.id), loose(d.questions), d.forecasts, MINIMUM_RESOLVED).slice(0, 5);
	// A round: never what anyone forecast. The leaders once every question has its answer.
	const feedbackOn = (set: string) => {
		const list = d.feedback.filter(f => f.setId === set);
		return list.length ? [`Feedback on this set, ${list.length} in all:`, ...list.slice(0, 15).map(f => `- ${f.at}, ${f.authorId ? who(f.authorId) : 'anonymous'}: ${cut(f.text, 500)}`)] : [];
	};
	const rounds = ROUNDS.flatMap(round => {
		const asked = inRound(d.questions, round.id), shown = asked.filter(q => fits(q.title));
		if (!shown.length) return [];
		const closed = Date.parse(round.closes) < now.getTime(), scored = asked.filter(settled).length;
		const top = scored ? roundBoard(round.id, d.questions, d.forecasts).slice(0, 5) : [];
		return [
			`${round.name}, a forecast set: ${asked.length} questions, everyone answers all of them. ${closed ? `Closed ${shortDay(round.closes)}` : `Closes ${closing(round)}, and answers can be changed until this forecast set closes`}. ${forecasters(round.id, d.questions, d.forecasts).length} people have started, ${scored} questions have their answer.`,
			...shown.map(q => `- ${q.title} ${settled(q) ? `Answer: ${answerOf(q)}` : `Known by ${shortDay(q.settles ?? q.closes)}`}`),
			...feedbackOn(round.id),
			...(top.length ? [`Leaders: ${top.map(row => `${row.rank}. ${who(row.personId)}, ${signed(row.points)} points`).join('; ')}.`] : [])
		];
	});
	if (!all) return ['Posts and polls are not open yet. Forecast sets are.', ...rounds, `Page: ${origin}/portal/forum/?tab=forecasts`].join('\n');
	const posts = d.posts.filter(p => fits(p.title)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	return [
		`Posts: ${posts.length}`, ...posts.slice(0, 15).map(p => `- ${p.title}, by ${who(p.authorId)}, ${shortDay(p.createdAt)}, ${about(p.id).comments.length} comments. ${origin}/portal/forum/${p.id}/`),
		`Polls: ${polls.length}. Answers are counted without names.`, ...polls.map(p => { const votes = tally(p); return `- ${p.title} (${pollOpen(p, at) ? 'open' : 'closed'}, for ${audienceOf(p).label.toLowerCase()}): ${p.options.map((option, i) => `${option} ${votes[i]}`).join(', ')}`; }),
		...rounds, ...(MEMBER_QUESTIONS ? [`Forecasts members asked: ${questions.length}`] : []), ...(MEMBER_QUESTIONS ? questions : []).slice(-30).map(q => `- ${q.title}: ${q.outcome === undefined ? `closes ${shortDay(q.closes)}` : `resolved ${q.outcome ? 'yes' : 'no'}`}, ${d.forecasts.filter(f => f.questionId === q.id).length} forecasts`),
		...(MEMBER_QUESTIONS && board.length ? [`Best forecasters: ${board.map((row, i) => `${i + 1}. ${who(row.personId)}`).join(', ')}.`] : []), `Page: ${origin}/portal/forum/`
	].join('\n');
}

/** One-on-ones, pairing rounds and Big/Little. The asker's own one-on-ones and thanks only in a direct message. */
export function meetups({ d, person, scope, origin, now }: Ask): string {
	if (!inside(scope)) return ELSEWHERE;
	if (notOpen(person, '/portal/meet/')) return 'Meetups are not open to them yet.';
	const who = nameIn(d);
	const live = d.people.filter(p => !isExample(p.id));
	const families = live.filter(p => live.some(one => one.bigId === p.id));
	const lines = [
		`Opted in to weekly pairing: ${live.filter(p => p.pairUp).length}. To group dinners: ${live.filter(p => p.dinners).length}.`,
		...d.rounds.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6).map(round => {
			const pairs = d.meetings.filter(m => m.roundId === round.id);
			return `- ${PAIRINGS[round.kind]}, ${shortDay(round.at)}: ${round.tables ? `${round.tables.length} tables` : `${pairs.length} pairs${pairs.length && pairs.length <= 25 ? ` (${pairs.map(m => `${who(m.a)} and ${who(m.b)}`).join('; ')})` : ''}, ${pairs.filter(m => m.status === 'confirmed').length} booked`}`;
		}),
		`Big/Little: ${families.map(p => `${p.name} has ${live.filter(one => one.bigId === p.id).map(one => one.name).join(', ')}`).join('; ') || 'no matches yet'}. Waiting for a Big: ${live.filter(p => p.wantsBig && !p.bigId).map(p => p.name).join(', ') || 'nobody'}. Willing to be one: ${live.filter(p => p.canBig).map(p => p.name).join(', ') || 'nobody'}.`
	];
	if (scope.kind === 'own') {
		const mine = d.meetings.filter(m => (m.a === person.id || m.b === person.id) && m.status !== 'declined');
		lines.push(`The asker's own one-on-ones: ${mine.map(m => `${who(m.a === person.id ? m.b : m.a)}, ${m.status}${m.at ? `, ${when(m.at)}` : ''}${m.place ? `, ${m.place}` : ''}${m.at && m.at < now.toISOString() ? ' (past)' : ''}`).join('; ') || 'none'}.`);
		lines.push(`Thanks they received: ${d.thanks.filter(t => t.toId === person.id).map(t => `"${cut(t.text, 300)}"${t.fromId ? ` from ${who(t.fromId)}` : ', no name given'}`).join('; ') || 'none'}.`);
	}
	return [...lines, `Page: ${origin}/portal/meet/`].join('\n');
}

// --- Admin -----------------------------------------------------------------------

/** Food for whoever orders it, from the programs' Operations tabs, and for exec what Admin holds: the setup checks, logins, promptness and what Atlas costs. */
export function admin({ d, person, scope, origin, extra, name }: Ask): string {
	if (!inside(scope)) return ELSEWHERE;
	if (!runsOperations(person)) return 'Admin is for exec and Operations.';
	const live = d.people.filter(p => !isExample(p.id) && !p.name.includes('@'));
	const wanted = name?.trim().toLowerCase();
	const lines: string[] = [];
	const eats = (some: Person[]) => { const needs = some.map(p => splitDietary(p.dietary)); return [...DIETARY.map(choice => ({ choice, n: needs.filter(one => one.choices.includes(choice)).length })).filter(one => one.n).map(one => `${one.choice} ${one.n}`), ...(needs.some(one => one.other) ? [`something else ${needs.filter(one => one.other).length}`] : [])].join(', ') || 'none recorded'; };
	// Whose need it is stays in a direct message: `narrow` takes these out of exec's channel.
	if (scope.kind === 'own') {
		const active = live.filter(p => standing(p) === 'active');
		lines.push(`Dietary needs of ${active.length} active people: ${eats(active)}.`, ...d.cohorts.filter(c => !isExample(c.id)).map(c => `- ${c.id}, ${WEEKDAYS[c.day]}s ${clock(c.time)}: ${eats(live.filter(p => p.cohortId === c.id || c.facilitatorIds.includes(p.id)))}`));
		const cards = live.filter(p => p.card);
		if (cards.length) lines.push(`Office cards: ${Object.entries(CARD).map(([key, label]) => { const some = cards.filter(p => p.card === key); return some.length ? `${label}: ${key === 'active' ? some.length : some.map(p => p.name).join(', ')}` : ''; }).filter(Boolean).join('. ')}.`);
	} else lines.push('Dietary needs and office cards are looked up in a direct message.');
	if (seesChecks(person)) {
		const found = checks(d, extra?.channels ?? null);
		const bad = found.filter(one => one.state === 'bad'), unsure = found.filter(one => one.state === 'unknown');
		lines.push(`Checks: ${bad.length} need fixing, ${unsure.length} not known, ${found.length - bad.length - unsure.length} fine.`, ...[...bad, ...unsure].slice(0, 25).map(one => `- ${one.what}. ${cut(one.detail, 200)}`));
	}
	if (extra?.seen) {
		const seen = live.filter(p => extra.seen![p.id] && (!wanted || has(p.name, wanted))).sort((a, b) => extra.seen![b.id].localeCompare(extra.seen![a.id]));
		lines.push(`Been on the portal: ${seen.length} people. Latest: ${seen.slice(0, 40).map(p => `${p.name} ${shortDay(extra.seen![p.id])}`).join(', ')}.`);
	}
	if (extra?.promptness) {
		const rows = live.filter(p => typeof extra.promptness![p.id]?.score === 'number' && (!wanted || has(p.name, wanted))).sort((a, b) => extra.promptness![b.id].score! - extra.promptness![a.id].score!);
		lines.push(`Promptness this term out of 100, from how often organizers and exec do what is asked of them by its due date (exec only, organizers are not told they have one): ${rows.slice(0, 60).map(p => `${p.name} ${extra.promptness![p.id].score}`).join(', ') || 'nobody has enough to go on'}.`);
	}
	if (extra?.usage) {
		const { asked, left, cost } = totals(extra.usage);
		const names = new Map(live.map(p => [p.id, p.name]));
		lines.push(asked.prompts + left.prompts
			? `What Atlas cost in API fees over the last 30 days (counted since December 22, 2026): ${spent(cost)} for ${asked.prompts} prompts, ${spent(asked.average)} each on average${left.prompts ? `, with ${spent(left.cost)} of it for ${left.prompts} messages in #exec-atlas it read and left alone` : ''}. By person: ${byPerson(extra.usage).map(one => `${names.get(one.personId ?? '') ?? 'someone'} ${one.prompts} for ${spent(one.cost)}`).join(', ') || 'nobody'}. Each one is on ${origin}/portal/operations/?tab=atlas`
			: 'What Atlas costs is counted since December 22, 2026, and nothing is counted yet.');
	}
	return [...lines, `Page: ${origin}/portal/operations/ (food: ${origin}/portal/aisf/?view=operations and ${origin}/portal/meetings/?view=operations)`].join('\n');
}
