// Project updates: a short summary of each project, called `pulse` in the code and the database. One is due every second
// Sunday of a semester, the first on the Sunday that ends its second week. Leads are asked for it, and anyone on the project
// can write it. Everyone who can see the project reads it, on the project and in the feed on home. One that is late is asked
// for by Atlas in the project's Slack channel, the morning after it was due.
// Dates are Eastern calendar days (YYYY-MM-DD), so they compare as text.
import { dayKey, easternIso, shortDay } from './format.ts';
import { leadsProject, listsProject, onProject } from './projects.ts';
import type { Person, PortalEvent, Project, Pulse } from './model.ts';

/** The first and last day of classes of each semester with updates, from registrar.mit.edu/calendar. Add the next one here:
 * with none ahead, nothing is due. */
export const SEMESTERS = [{ start: '2027-02-01', end: '2027-05-11' }];
/** Days between one and the next. */
const EVERY = 14;
/** Days before it is due that the writing box opens on its own. Until then a button opens it. */
export const PULSE_OPENS = 7;
/** The most one holds, in characters. */
export const PULSE_LENGTH = 1500;

const shift = (day: string, by: number) => {
	const at = new Date(day + 'T12:00:00Z');
	at.setUTCDate(at.getUTCDate() + by);
	return at.toISOString().slice(0, 10);
};
/** Every due date, in order. */
export const PULSE_DATES: string[] = SEMESTERS.flatMap(({ start, end }) => {
	// Two weeks on from the start, back to that week's Sunday.
	let at = shift(start, EVERY);
	at = shift(at, -new Date(at + 'T12:00:00Z').getUTCDay());
	const dates: string[] = [];
	for (; at <= end; at = shift(at, EVERY)) dates.push(at);
	return dates;
});

/** Whether a project writes one: every live project with someone on it, except programs people take part in and AISF facilitation, whose
 * activity the portal counts itself. */
export const hasPulse = (project: Project) => project.status === 'active' && (!project.tool || project.tool === 'applications') && project.leadIds.length + project.contributorIds.length > 0;
/** Leads, contributors and exec write it. */
export const writesPulse = (project: Project, person: Person) => hasPulse(project) && (leadsProject(project, person) || onProject(project, person.id));

/** Newest first. */
export const pulses = (project: Project): Pulse[] => [...(project.pulse ?? [])].sort((a, b) => b.due.localeCompare(a.due));

export type PulseNow = {
	/** The date of the one to write now: the last one due, if it is missing, and otherwise the next. Empty when there is none
	 * left this semester. */
	due: string;
	/** Where the time it covers starts: two weeks before. */
	since: string;
	late: boolean;
	/** Late, or due within PULSE_OPENS days, and not written. */
	open: boolean;
	written?: Pulse;
};
export function pulseNow(project: Project, now = new Date()): PulseNow {
	const today = dayKey(now);
	// A project less than a week old by a due date starts with the one after it.
	const from = shift(dayKey(project.createdAt), 7);
	const dates = PULSE_DATES.filter(date => date >= from);
	const find = (due: string) => project.pulse?.find(item => item.due === due);
	const last = dates.filter(date => date < today).pop();
	const late = !!last && !find(last);
	const due = (late ? last : dates.find(date => date >= today)) ?? '';
	if (!due) return { due, since: '', late: false, open: false };
	const written = find(due);
	return { due, since: shift(due, -EVERY), late, open: !written && (late || shift(due, -PULSE_OPENS) <= today), written };
}

/** The due dates as all-day events for the Events page, naming the projects this person leads. Everyone who sees projects gets
 * them, since everyone reads the updates. `end` keeps one in the upcoming list until its day is over. */
export function pulseEvents(projects: Project[], person: Person): PortalEvent[] {
	const mine = projects.filter(p => hasPulse(p) && p.leadIds.includes(person.id));
	return PULSE_DATES.map(due => {
		const owed = mine.filter(p => due >= shift(dayKey(p.createdAt), 7));
		return {
			id: `updates-${due}`, title: 'Project updates due', start: due, end: easternIso(due, '23:59'), audience: 'everyone', source: 'updates',
			description: owed.length ? `You write one for ${owed.map(p => p.name).join(', ')}.` : 'Each project’s leads write what got done and what’s next.',
			url: owed.length === 1 ? `/portal/projects/${owed[0].id}/#status` : '/portal/projects/?view=activity'
		};
	});
}

export type FeedItem = { project: Project; item: Pulse };
/** Every update this person can read, newest first. */
export const pulseFeed = (projects: Project[], person: Person): FeedItem[] =>
	projects.filter(p => p.status === 'active' && listsProject(p, person)).flatMap(project => (project.pulse ?? []).map(item => ({ project, item })))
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
