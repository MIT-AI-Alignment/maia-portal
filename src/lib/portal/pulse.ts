// Status: a short summary of each project, called `pulse` in the code and the database because a project's `status` is
// already whether it is active or archived. It is due twice a month and written by anyone on it. Everyone who can see the
// project reads it. One that is late is asked for by Atlas in the project's Slack channel, the morning after it was due.
// Dates are Eastern calendar days (YYYY-MM-DD), so they compare as text.
import { dayKey, shortDay } from './format.ts';
import { leadsProject, onProject } from './projects.ts';
import type { Person, Project, Pulse } from './model.ts';

/** The days of the month one is due. */
export const PULSE_DAYS = [1, 15];
/** The first one due. */
export const PULSE_FROM = '2027-01-15';
/** Days before it is due that the writing box opens on its own. Until then a button opens it. */
export const PULSE_OPENS = 7;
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
	/** The due date before it, which is where the time it covers starts. */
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
	return { due, since: before(due), late, open: !written && (late || shift(due, -PULSE_OPENS) <= today), written };
}

/** What Atlas posts in the channel of a project whose status is late, or nothing. It @s every lead who
 * has not marked themselves inactive on the project, and nobody else. People are written as in atlas.ts (`named`). */
export function latePulse(project: Project, now = new Date()): { key: string; text: string; href: string; action: string } | undefined {
	if (!hasPulse(project)) return;
	const { due, late } = pulseNow(project, now);
	if (!late) return;
	const leads = project.leadIds.filter(id => !project.inactiveIds.includes(id)).map(id => `@[${id}]`).join(' ');
	return {
		key: `pulse:${project.id}:${due}`, href: `/portal/projects/${project.id}/#status`, action: 'Write status',
		text: `${leads ? `${leads} ` : ''}The ${shortDay(due)} status for *${project.name}* is late. Anyone on the project can write it.`
	};
}
