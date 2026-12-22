// Counts over time for Atlas: applications, reviews, decisions, hours and attendance by day, week, month or term,
// as far back as the portal's records go. Worked out from the asker's view already cut down to where they asked
// (askAtlas.ts, `narrow`), so it can count nothing they could not look up. Used for the figures (`overTime`) and for
// graphs (`charted`), so that a graph's numbers never pass through Claude.
import type { Chart } from './atlasChart.ts';
import type { Scope } from './askAtlas.ts';
import { activity } from './activity.ts';
import { WEEKS, attended, sessionOf } from './aisf.ts';
import { FEWEST, rate, rated, readsCohorts } from './atlasPages.ts';
import { dayKey } from './format.ts';
import { can, currentWeek, directsAisf, isExample, type Database, type Person } from './model.ts';

export const MEASURES = {
	applications: 'Applications', exec_reviews: 'Exec reviews', facilitator_feedback: 'Facilitator feedback', accepted: 'Accepted', not_accepted: 'Not accepted',
	aisf_applications: 'AISF applications', aisf_attendance: 'AISF attendance', aisf_content: 'Content rating', aisf_facilitation: 'Facilitation rating', hours: 'Hours', events: 'Events', event_checkins: 'Event check-ins'
} as const;
export type Measure = keyof typeof MEASURES;
export const SPANS = ['day', 'week', 'month', 'term'] as const;
/** AISF's own weeks, which run Wednesday to Tuesday, as its pages count them. */
export const AISF_WEEK = 'aisf_week';
const RATINGS = { aisf_content: 'content', aisf_facilitation: 'facilitation' } as const;
const isRating = (measure: Measure): measure is keyof typeof RATINGS => measure in RATINGS;
/** Ratings are averages out of 7, so they are never added up or drawn on one scale with counts. */
const MIXED = 'Ratings are out of 7 and the others are counts, so they need a graph each. Call it twice, with the same by, and both go under the reply.';
export type Asked = { measures: Measure[]; by?: (typeof SPANS)[number] | typeof AISF_WEEK; from?: string; to?: string; project?: string };

const SEASONS = { Winter: 'IAP', Spring: 'SP', Summer: 'SU', Fall: 'FA' };
/** The term an application or an hour counts towards. January is IAP, and fall starts in mid August, when its applications open. */
export function semester(date: string): keyof typeof SEASONS {
	const at = date.slice(5, 10);
	return at < '02' ? 'Winter' : at < '06' ? 'Spring' : at < '08-15' ? 'Summer' : 'Fall';
}
const STARTS = { Winter: '01-01', Spring: '02-01', Summer: '06-01', Fall: '08-15' };
export const semesterName = (date: string) => { const term = semester(date); return `${term === 'Winter' ? 'IAP' : term} ${date.slice(0, 4)}`; };

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
/** The day a bucket starts: the day itself, its week's Monday, the 1st of its month, the first day of its term. */
function startOf(date: string, by: Asked['by']): string {
	if (by === 'week') return shift(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));
	if (by === 'month') return `${date.slice(0, 7)}-01`;
	if (by === 'term') return `${date.slice(0, 4)}-${STARTS[semester(date)]}`;
	return date;
}
function next(start: string, by: Asked['by']): string {
	if (by === 'day') return shift(start, 1);
	if (by === 'week') return shift(start, 7);
	// Past the end of any month or term, then back to where that one starts.
	return startOf(shift(start, by === 'month' ? 31 : { Winter: 31, Spring: 125, Summer: 80, Fall: 145 }[semester(start)]), by);
}
const written = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
const label = (start: string, by: Asked['by']) => by === 'term' ? `${SEASONS[semester(start)]}'${start.slice(2, 4)}`
	: by === 'month' ? `${written(start, { month: 'short' })} '${start.slice(2, 4)}` : written(start, { month: 'short', day: 'numeric' });

/** The first day the portal dated reviews itself. An earlier one carries the day of its application, since the bases it
 * was copied from don't say when it was given, so those are left out of counts over time. */
export const REVIEWS_DATED = '2026-12-08';

type Point = { at: string; n: number };
/** Every occurrence of one thing, with its day in Boston, or why it can't be counted here. */
function points(d: Database, person: Person, scope: Scope, measure: Measure, project: string | undefined, now: Date): Point[] | string {
	const board = scope.kind === 'own' || scope.kind === 'exec';
	const one = (at: string | undefined, n = 1): Point[] => (at ? [{ at: dayKey(at), n }] : []);
	const applications = d.membership.filter(m => !isExample(m.id) && !isExample(m.personId));
	switch (measure) {
		case 'applications': case 'exec_reviews': case 'facilitator_feedback': case 'accepted': case 'not_accepted':
			if (!board || !can(person.role, 'approvals')) return 'Membership applications are counted for exec only, in a direct message or their own channel.';
			if (measure === 'applications') return applications.flatMap(m => one(m.at));
			if (measure === 'exec_reviews') return applications.flatMap(m => m.reviews.flatMap(r => one(dayKey(r.at) >= REVIEWS_DATED ? r.at : undefined)));
			if (measure === 'facilitator_feedback') return applications.flatMap(m => (m.context ?? []).flatMap(c => one(c.at)));
			return applications.filter(m => m.status === (measure === 'accepted' ? 'approved' : 'declined')).flatMap(m => one(m.airtable?.emailedAt));
		case 'aisf_applications':
			if (!board || !directsAisf(d, person)) return 'AISF applications are counted for its directors and exec only, in a direct message or the exec channel.';
			return d.applications.filter(a => !isExample(a.id)).flatMap(a => one(a.submittedAt));
		case 'aisf_attendance':
			if (!board || !can(person.role, 'register')) return 'AISF attendance is counted for organizers only, in a direct message or the exec channel.';
			return d.cohorts.filter(c => !isExample(c.id)).flatMap(c => WEEKS.flatMap(week => { const start = sessionOf(d, c.id, week)?.start; return start && start <= now.toISOString() ? one(start, attended(d, c.id, week).size) : []; }));
		case 'aisf_content': case 'aisf_facilitation':
			if (!board || !readsCohorts(d, person).length) return 'Weekly ratings are for facilitators, for their own cohorts, and for AISF directors and exec, in a direct message or the exec channel.';
			return readsCohorts(d, person).flatMap(c => d.forms.filter(f => f.cohortId === c.id).flatMap(f => { const n = rate[RATINGS[measure]](f); return n ? one(sessionOf(d, c.id, f.week)?.start, n) : []; }));
		case 'hours': {
			const wanted = project?.trim().toLowerCase();
			const all = d.projects.filter(p => !isExample(p.id) && p.status !== 'proposed');
			const chosen = wanted ? all.filter(p => p.name.toLowerCase() === wanted) : all;
			const list = wanted && !chosen.length ? all.filter(p => p.name.toLowerCase().includes(wanted)) : chosen;
			if (wanted && list.length !== 1) return list.length ? `More than one project fits: ${list.map(p => p.name).join(', ')}. Ask which.` : 'No project called that can be seen from here.';
			return list.flatMap(p => activity(d, p, now).filter(entry => entry.hours).map(entry => ({ at: entry.date, n: entry.hours })));
		}
		case 'events': return d.events.filter(e => e.start <= now.toISOString()).flatMap(e => one(e.start));
		case 'event_checkins':
			if (!can(person.role, 'register')) return 'Check-ins are counted for organizers only.';
			return d.events.filter(e => e.start <= now.toISOString()).flatMap(e => one(e.start, d.checkins[e.id]?.length ?? 0));
		default: return `It can count ${Object.keys(MEASURES).join(', ')}.`;
	}
}

/** AISF measures by its own weeks, up to the latest one held. */
function byAisfWeek(d: Database, person: Person, measures: Measure[], now: Date) {
	const cohorts = readsCohorts(d, person), ids = new Set(cohorts.map(c => c.id));
	const weeks = WEEKS.filter(week => week <= currentWeek(now) && cohorts.some(c => (sessionOf(d, c.id, week)?.start ?? '9') <= now.toISOString()));
	return {
		labels: weeks.map(week => `Week ${week}`),
		series: measures.map(measure => ({ name: MEASURES[measure], values: weeks.map(week => (isRating(measure)
			? rated(d.forms.filter(f => f.week === week && ids.has(f.cohortId)), RATINGS[measure])
			// A held week with nobody marked has not had its attendance taken yet.
			: new Set(cohorts.flatMap(c => [...attended(d, c.id, week)])).size || null)) })),
		first: cohorts.map(c => dayKey(sessionOf(d, c.id, 1)?.start ?? now)).sort()[0]
	};
}

/** What was asked for, counted into buckets. Without dates it covers everything on record up to today. */
export function counted(d: Database, person: Person, scope: Scope, asked: Asked, now = new Date()): { by: NonNullable<Asked['by']>; labels: string[]; series: { name: string; values: (number | null)[] }[]; first: string; open: boolean } | string {
	const measures = [...new Set(Array.isArray(asked.measures) ? asked.measures : [])];
	if (!measures.length || measures.length > 4) return 'Ask for one to four measures.';
	if (measures.some(isRating) && !measures.every(isRating)) return MIXED;
	const got: { name: string; list: Point[]; since: string; mean: boolean }[] = [];
	for (const measure of measures) {
		const list = points(d, person, scope, measure, asked.project, now);
		if (typeof list === 'string') return list;
		got.push({ name: MEASURES[measure], list, since: measure === 'exec_reviews' ? REVIEWS_DATED : '', mean: isRating(measure) });
	}
	const ofAisf = measures.every(measure => measure === 'aisf_attendance' || isRating(measure));
	if (asked.by === AISF_WEEK && !ofAisf) return 'Only AISF attendance and ratings go by AISF week. Leave by out, or use week.';
	if (ofAisf && !asked.from && !asked.to && (!asked.by || asked.by === AISF_WEEK || asked.by === 'week')) {
		const weekly = byAisfWeek(d, person, measures, now);
		if (!weekly.labels.length || !weekly.series.some(one => one.values.some(Boolean))) return 'There is nothing of that kind on record yet.';
		return { by: AISF_WEEK, ...weekly, open: false };
	}
	const date = (value?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && !Number.isNaN(Date.parse(value!)) ? value! : undefined);
	if ((asked.from && !date(asked.from)) || (asked.to && !date(asked.to))) return 'Dates are written YYYY-MM-DD.';
	const today = dayKey(now);
	const first = got.flatMap(one => one.list.filter(p => p.n).map(p => p.at)).sort()[0];
	if (!first) return 'There is nothing of that kind on record yet.';
	const from = date(asked.from) && asked.from! > first ? asked.from! : first;
	const to = date(asked.to) && asked.to! < today ? asked.to! : today;
	if (from > to) return `Nothing is on record then. The records start on ${first}.`;
	const days = (Date.parse(to) - Date.parse(from)) / 864e5 + 1;
	// No more buckets than a graph can hold: a finer one than that is made coarser.
	const fits = { day: 62, week: 62 * 7, month: 62 * 30, term: Infinity };
	const natural = days <= 31 ? 'day' : days <= 210 ? 'week' : days <= 1100 ? 'month' : 'term';
	const wantedBy = SPANS.find(span => span === asked.by) ?? natural;
	const by = SPANS.slice(SPANS.indexOf(wantedBy)).find(span => days <= fits[span])!;
	const starts: string[] = [];
	for (let at = startOf(from, by); at <= to; at = next(at, by)) starts.push(at);
	const series = got.map(({ name, list, since, mean }) => {
		const sums = new Map<string, number>(), counts = new Map<string, number>();
		for (const p of list) if (p.at >= from && p.at <= to) { const start = startOf(p.at, by); sums.set(start, (sums.get(start) ?? 0) + p.n); counts.set(start, (counts.get(start) ?? 0) + 1); }
		if (mean) return { name, values: starts.map(start => ((counts.get(start) ?? 0) >= FEWEST ? Math.round((sums.get(start)! / counts.get(start)!) * 10) / 10 : null)) };
		// Nothing is known before `since`, which is not the same as none.
		return { name, values: starts.map((start, i) => (since && (starts[i + 1] ?? shift(today, 1)) <= since ? null : Math.round((sums.get(start) ?? 0) * 10) / 10)) };
	});
	return { by, labels: starts.map(start => label(start, by)), series, first, open: to === today && by !== 'day' && next(starts[starts.length - 1], by) > shift(today, 1) };
}

/** Sessions held with nobody marked, which make a week's attendance look lower than it was. */
function unmarked(d: Database, person: Person, now: Date): string[] {
	const missing = readsCohorts(d, person).flatMap(c => WEEKS.filter(week => (sessionOf(d, c.id, week)?.start ?? '9') <= now.toISOString() && !attended(d, c.id, week).size).map(week => `${c.id} week ${week}`));
	return missing.length ? [`Nobody is marked at ${missing.join(', ')}. That usually means attendance was not taken, so a dip there may not be real: say so if the answer rests on it, and never call it a drop.`] : [];
}
const sum = (values: (number | null)[]) => Math.round(values.reduce<number>((all, n) => all + (n ?? 0), 0) * 10) / 10;
/** What the counts leave out or can mislead about. */
const cautions = (asked: Asked, undated: number) => [
	...(asked.measures.some(isRating) ? ['Ratings are averages out of 7 over every answer, not known when fewer than three answered. Content is how informative the readings were. Facilitation is discussion quality and enjoyment together.'] : []),
	...(asked.measures.includes('exec_reviews') ? [`Reviews are dated from ${REVIEWS_DATED} on. ${undated ? `Another ${undated} were given before that and nobody recorded which day, so they are left out: say so, and never say there were no reviews then. ` : ''}A review made in Airtable counts on the day the portal first read it, so the many on Dec 13 and 14, 2026 may have been given earlier.`] : []),
	...(asked.measures.some(m => m === 'accepted' || m === 'not_accepted') ? ['Accepted and not accepted count on the day the decision email went out.'] : []),
	...(asked.measures.includes('applications') ? ['The portal holds membership applications from Fall 2026 on. Counts for earlier terms are in a document in the shared drive.'] : [])
];

export function overTime(d: Database, person: Person, scope: Scope, asked: Asked, now = new Date()): string {
	const got = counted(d, person, scope, asked, now);
	if (typeof got === 'string') return got;
	return [
		`By ${got.by === AISF_WEEK ? 'week of AISF' : got.by}${got.by === 'week' ? ', each named by its Monday' : ''}${got.open ? `. The last ${got.by} is not over yet` : ''}. Records start on ${got.first}.`,
		...got.series.map(one => `${one.name}${asked.measures.some(isRating) ? '' : `, ${sum(one.values)} in all`}: ${got.labels.map((name, i) => `${name} ${one.values[i] ?? 'not known'}`).join(', ')}.`),
		...(asked.measures.includes('aisf_attendance') ? unmarked(d, person, now) : []),
		...cautions(asked, d.membership.filter(m => !isExample(m.id) && !isExample(m.personId)).flatMap(m => m.reviews).filter(r => dayKey(r.at) < REVIEWS_DATED).length)
	].join('\n');
}

/** The same as a graph to draw, with what Claude should know about it. */
export function charted(d: Database, person: Person, scope: Scope, asked: Asked & { title: string; kind?: Chart['kind'] }, now = new Date()): { chart: Chart; told: string } | string {
	const got = counted(d, person, scope, asked, now);
	if (typeof got === 'string') return got;
	const labels = got.open && got.by !== 'term' ? [...got.labels.slice(0, -1), `This ${got.by}`] : got.labels;
	const ratings = asked.measures.some(isRating);
	const kind = ratings ? 'line' : asked.kind ?? (labels.length > 10 || got.by === AISF_WEEK ? 'line' : 'bars');
	// Attendance added up over weeks counts the same fellow many times, so only true counts carry a total.
	const totals = !ratings && !asked.measures.includes('aisf_attendance');
	return { chart: { kind, title: asked.title, labels, series: got.series, ...(ratings ? { outOf7: true } : {}), totals, open: got.open }, told: overTime(d, person, scope, asked, now) };
}
