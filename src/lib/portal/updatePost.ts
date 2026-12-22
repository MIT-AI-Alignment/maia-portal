// Posting a project update (pulse.ts): which one the pop-up (PostUpdate.svelte) is open for, words not posted yet, and the
// reminder leads get on the Projects page.
import { writable } from 'svelte/store';
import { dayKey, relativeDay } from './format';
import { hasPulse, pulseNow } from './pulse';
import type { Person, Project } from './model';

/** The update being written: `was` is what it said when an update already posted is being edited. */
export type Composing = { projectId: string; due: string; was: string };
export const composing = writable<Composing | null>(null);
/** Said at the bottom of the screen once one is posted. */
export const posted = writable<{ id: number; text: string } | null>(null);
/** Words typed and not posted, by project and date, kept while the portal is open so closing the pop-up loses nothing. */
export const drafts = new Map<string, string>();
export const draftKey = (c: Composing) => `${c.projectId}:${c.due}`;

export const write = (project: Project, due: string, was = '') => composing.set({ projectId: project.id, due, was });

export type Owed = { project: Project; due: string; late: boolean; /** "Due tonight", "2 days late". */ words: string };

/** How a date stands against today, in a few words. */
export function dueWords(due: string, now = new Date()): string {
	const days = Math.round((Date.parse(due) - Date.parse(dayKey(now))) / 864e5);
	if (days < 0) return days === -1 ? '1 day late' : `${-days} days late`;
	return days === 0 ? 'Due tonight' : `Due ${relativeDay(due, now).replace(/^T/, 't')}`;
}

/** The updates this person leads that are late, or due within PULSE_OPENS days. `pretend` moves the date, for trying the reminder out
 * (UpdateTrial.svelte): days from today. */
export function owedBy(projects: Project[], person: Person, pretend: number | null = null, now = new Date()): Owed[] {
	return projects.filter(p => hasPulse(p) && p.leadIds.includes(person.id) && !p.inactiveIds.includes(person.id)).flatMap(project => {
		const at = pulseNow(project, now);
		if (pretend === null ? !at.open : !at.due || !!at.written) return [];
		const shown = pretend === null ? at.due : dayKey(new Date(now.getTime() + pretend * 864e5));
		return [{ project, due: at.due, late: shown < dayKey(now), words: dueWords(shown, now) }];
	});
}
