// Project updates: a short summary of each project, called `pulse` in the code and the database because a project's `status` is
// already whether it is active or archived. One is due twice a month. Leads are asked for it, and anyone on the project can write
// it. Everyone who can see the project reads it, on the project and in the feed on home. One that is late is asked for by Atlas
// in the project's Slack channel, the morning after it was due.
// Dates are Eastern calendar days (YYYY-MM-DD), so they compare as text.
import { dayKey, easternIso, shortDay } from './format.ts';
import { leadsProject, listsProject, onProject } from './projects.ts';
import type { Person, PortalEvent, Project, Pulse } from './model.ts';

/** The days of the month one is due. */
export const PULSE_DAYS = [7, 21];
/** The first one due. */
export const PULSE_FROM = '2027-01-21';
/** Days before it is due that it is asked for: once the half of the month it is about is over. */
export const PULSE_OPENS = 5;
/** The most one holds, in characters. */
export const PULSE_LENGTH = 1500;

const shift = (day: string, by: number) => {
	const at = new Date(day + 'T12:00:00Z');
	at.setUTCDate(at.getUTCDate() + by);
	return at.toISOString().slice(0, 10);
};
const step = (day: string, by: 1 | -1) => {
	let at = day;
	while (!PULSE_DAYS.includes(Number(at.slice(8)))) at = shift(at, by);
	return at;
};
/** The first due date on or after a day, and the last one before it. */
const from = (day: string) => step(day, 1);
const before = (day: string) => step(shift(day, -1), -1);

/** The half of a month a day falls in, by its first day: the 1st to the 15th, then the 16th to the end. */
export const halfOf = (day: string) => `${day.slice(0, 8)}${Number(day.slice(8, 10)) > 15 ? '16' : '01'}`;
/** The half an update is about, the last one over by the time it is due: due on the 21st, the 1st to the 15th; due on the 7th,
 * the 16th to the end of the month before. */
export const halfFor = (due: string) => (Number(due.slice(8)) > 15 ? `${due.slice(0, 8)}01` : halfOf(shift(`${due.slice(0, 8)}01`, -1)));
/** "Nov 1–15", with the year added when it is not this year. */
export function halfName(half: string): string {
	const [year, month] = half.split('-').map(Number);
	const last = half.endsWith('01') ? 15 : new Date(Date.UTC(year, month, 0)).getUTCDate();
	return shortDay(half).replace(/\b(1|16)\b/, `$1–${last}`);
}

/** What an update is called: the half of the month it is about, or the term a recap covers. */
export const pulseName = (item: Pick<Pulse, 'due' | 'term'>) => item.term ?? halfName(halfFor(item.due));

/** Whether a project writes one: every live project with someone on it, except programs people take part in and AISF facilitation, whose
 * activity the portal counts itself. */
export const hasPulse = (project: Project) => project.status === 'active' && (!project.tool || project.tool === 'applications') && project.leadIds.length + project.contributorIds.length > 0;
/** Leads, contributors and exec write it. */
export const writesPulse = (project: Project, person: Person) => hasPulse(project) && (leadsProject(project, person) || onProject(project, person.id));

/** Newest first. */
export const pulses = (project: Project): Pulse[] => [...(project.pulse ?? [])].sort((a, b) => b.due.localeCompare(a.due));

export type PulseNow = {
	/** The date of the one to write now: the last one due, if it is missing, and otherwise the next. */
	due: string;
	/** The first day of the time it covers. */
	since: string;
	late: boolean;
	/** Late, or due within PULSE_OPENS days, and not written. */
	open: boolean;
	written?: Pulse;
};
export function pulseNow(project: Project, now = new Date()): PulseNow {
	const today = dayKey(now);
	// A project less than a week old by a due date starts with the one after it.
	const first = from([PULSE_FROM, shift(dayKey(project.createdAt), 7)].sort()[1]);
	const find = (due: string) => project.pulse?.find(item => item.due === due);
	const last = before(today);
	const late = last >= first && !find(last);
	const due = late ? last : from(today > first ? today : first);
	const written = find(due);
	return { due, since: halfFor(due), late, open: !written && (late || shift(due, -PULSE_OPENS) <= today), written };
}

/** Every due date up to the end of the next DATES_AHEAD days. */
const DATES_AHEAD = 120;
export function pulseDates(now = new Date()): string[] {
	const last = shift(dayKey(now), DATES_AHEAD);
	const dates: string[] = [];
	for (let at = from(PULSE_FROM); at <= last; at = from(shift(at, 1))) dates.push(at);
	return dates;
}

/** The due dates as all-day events for the Events page, naming the projects this person leads. Everyone who sees projects gets
 * them, since everyone reads the updates. `end` keeps one in the upcoming list until its day is over. */
export function pulseEvents(projects: Project[], person: Person, now = new Date()): PortalEvent[] {
	const mine = projects.filter(p => hasPulse(p) && p.leadIds.includes(person.id));
	return pulseDates(now).map(due => {
		const owed = mine.filter(p => due >= shift(dayKey(p.createdAt), 7));
		return {
			id: `updates-${due}`, title: 'Project updates due', start: due, end: easternIso(due, '23:59'), audience: 'everyone', source: 'updates',
			description: owed.length ? `You write one for ${owed.map(p => p.name).join(', ')}.` : 'Each project’s leads write what got done and what’s next.',
			url: owed.length === 1 ? `/portal/projects/${owed[0].id}/#status` : '/portal/projects/?view=activity'
		};
	});
}

export type FeedItem = { project: Project; item: Pulse };
/** Every update this person can read, newest first. A term's recaps are on the Updates tab, not here. */
export const pulseFeed = (projects: Project[], person: Person): FeedItem[] =>
	projects.filter(p => p.status === 'active' && listsProject(p, person)).flatMap(project => (project.pulse ?? []).filter(item => !item.term).map(item => ({ project, item })))
		.sort((a, b) => b.item.at.localeCompare(a.item.at));

/** What Atlas posts in the channel of a project whose status is late, or nothing. It @s every lead who
 * has not marked themselves inactive on the project, and nobody else. People are written as in atlas.ts (`named`). */
export function latePulse(project: Project, now = new Date()): { key: string; text: string; href: string; action: string } | undefined {
	if (!hasPulse(project)) return;
	const { due, late } = pulseNow(project, now);
	if (!late) return;
	const leads = project.leadIds.filter(id => !project.inactiveIds.includes(id)).map(id => `@[${id}]`).join(' ');
	return {
		key: `pulse:${project.id}:${due}`, href: `/portal/projects/${project.id}/#status`, action: 'Write update',
		text: `${leads ? `${leads} ` : ''}The ${shortDay(due)} update for *${project.name}* is late. Anyone on the project can write it.`
	};
}
