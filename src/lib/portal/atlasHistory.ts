// Counts over time for Atlas: applications, reviews, decisions, hours and attendance by day, week, month or term,
// as far back as the portal's records go. Worked out from the asker's view already cut down to where they asked
// (askAtlas.ts, `narrow`), so it can count nothing they could not look up. Used for the figures (`overTime`) and for
// graphs (`charted`), so that a graph's numbers never pass through Claude.
import type { Chart } from './atlasChart.ts';
import type { Scope } from './askAtlas.ts';
import { activity } from './activity.ts';
import { WEEKS, attended, sessionOf } from './aisf.ts';
import { dayKey } from './format.ts';
import { can, directsAisf, isExample, type Database, type Person } from './model.ts';

export const MEASURES = {
	applications: 'Applications', exec_reviews: 'Exec reviews', facilitator_feedback: 'Facilitator feedback', accepted: 'Accepted', not_accepted: 'Not accepted',
	aisf_applications: 'AISF applications', aisf_attendance: 'AISF attendance', hours: 'Hours', events: 'Events', event_checkins: 'Event check-ins'
} as const;
export type Measure = keyof typeof MEASURES;
export const SPANS = ['day', 'week', 'month', 'term'] as const;
export type Asked = { measures: Measure[]; by?: (typeof SPANS)[number]; from?: string; to?: string; project?: string };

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

/** What was asked for, counted into buckets. Without dates it covers everything on record up to today. */
export function counted(d: Database, person: Person, scope: Scope, asked: Asked, now = new Date()): { by: NonNullable<Asked['by']>; labels: string[]; series: { name: string; values: (number | null)[] }[]; first: string; open: boolean } | string {
	const measures = [...new Set(Array.isArray(asked.measures) ? asked.measures : [])];
	if (!measures.length || measures.length > 4) return 'Ask for one to four measures.';
	const got: { name: string; list: Point[]; since: string }[] = [];
	for (const measure of measures) {
		const list = points(d, person, scope, measure, asked.project, now);
		if (typeof list === 'string') return list;
		got.push({ name: MEASURES[measure], list, since: measure === 'exec_reviews' ? REVIEWS_DATED : '' });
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
	const by = SPANS.slice(SPANS.indexOf(SPANS.includes(asked.by!) ? asked.by! : natural)).find(span => days <= fits[span])!;
	const starts: string[] = [];
	for (let at = startOf(from, by); at <= to; at = next(at, by)) starts.push(at);
	const series = got.map(({ name, list, since }) => {
		const sums = new Map<string, number>();
		for (const p of list) if (p.at >= from && p.at <= to) { const start = startOf(p.at, by); sums.set(start, (sums.get(start) ?? 0) + p.n); }
		// Nothing is known before `since`, which is not the same as none.
		return { name, values: starts.map((start, i) => (since && (starts[i + 1] ?? shift(today, 1)) <= since ? null : Math.round((sums.get(start) ?? 0) * 10) / 10)) };
	});
	return { by, labels: starts.map(start => label(start, by)), series, first, open: to === today && by !== 'day' && next(starts[starts.length - 1], by) > shift(today, 1) };
}

const sum = (values: (number | null)[]) => Math.round(values.reduce<number>((all, n) => all + (n ?? 0), 0) * 10) / 10;
/** What the counts leave out or can mislead about. */
const cautions = (asked: Asked, undated: number) => [
	...(asked.measures.includes('exec_reviews') ? [`Reviews are dated from ${REVIEWS_DATED} on. ${undated ? `Another ${undated} were given before that and nobody recorded which day, so they are left out: say so, and never say there were no reviews then. ` : ''}A review made in Airtable counts on the day the portal first read it, so the many on Dec 13 and 14, 2026 may have been given earlier.`] : []),
	...(asked.measures.some(m => m === 'accepted' || m === 'not_accepted') ? ['Accepted and not accepted count on the day the decision email went out.'] : []),
	...(asked.measures.includes('applications') ? ['The portal holds membership applications from Fall 2026 on. Counts for earlier terms are in a document in the shared drive.'] : [])
];

export function overTime(d: Database, person: Person, scope: Scope, asked: Asked, now = new Date()): string {
	const got = counted(d, person, scope, asked, now);
	if (typeof got === 'string') return got;
	return [
		`By ${got.by}${got.by === 'week' ? ', each named by its Monday' : ''}${got.open ? `. The last ${got.by} is not over yet` : ''}. Records start on ${got.first}.`,
		...got.series.map(one => `${one.name}, ${sum(one.values)} in all: ${got.labels.map((name, i) => `${name} ${one.values[i] ?? 'not known'}`).join(', ')}.`),
		...cautions(asked, d.membership.filter(m => !isExample(m.id) && !isExample(m.personId)).flatMap(m => m.reviews).filter(r => dayKey(r.at) < REVIEWS_DATED).length)
	].join('\n');
}

/** The same as a graph to draw, with what Claude should know about it. */
export function charted(d: Database, person: Person, scope: Scope, asked: Asked & { title: string; kind?: Chart['kind'] }, now = new Date()): { chart: Chart; told: string } | string {
	const got = counted(d, person, scope, asked, now);
	if (typeof got === 'string') return got;
	const labels = got.open && got.by !== 'term' ? [...got.labels.slice(0, -1), `This ${got.by}`] : got.labels;
	const kind = asked.kind ?? (labels.length > 10 ? 'line' : 'bars');
	return { chart: { kind, title: asked.title, labels, series: got.series, totals: true, open: got.open }, told: overTime(d, person, scope, asked, now) };
}
