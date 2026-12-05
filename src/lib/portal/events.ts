// Events added through the portal: who may add and change them, how people sign up,
// and how full each section of a meeting is.
import { EVENT_KINDS, PLACES, can } from './model.ts';
import type { Database, EventKind, EventSection, Person, PortalEvent, Project } from './model.ts';
import { onProject } from './projects.ts';

/** The projects this person can add events for: the ones they are on. Exec can add for any. */
export const eventProjects = (d: Database, person: Person): Project[] =>
	d.projects.filter(p => p.status === 'active' && (can(person.role, 'approvals') || onProject(p, person.id))).sort((a, b) => a.name.localeCompare(b.name));

/** Whoever added an event, anyone on its project, and exec can change or remove it. */
export function canEditEvent(d: Database, person: Person, event: PortalEvent): boolean {
	if (event.source !== 'portal') return false;
	const project = d.projects.find(p => p.id === event.projectId);
	return can(person.role, 'approvals') || event.createdBy === person.id || (!!project && onProject(project, person.id));
}

/** The kind an event most likely is, from the project it is added for. */
export const kindFor = (project: Project | undefined): EventKind =>
	!project ? 'other' : /member meeting|^mm\b/i.test(project.name) ? 'meeting' : /speaker|talk/i.test(project.name) ? 'speaker' : /social|bonding|game|dinner/i.test(project.name) ? 'social' : 'other';

/** The service an RSVP link goes to, for the button's wording. */
export const rsvpHost = (url = '') => (/(^|\.|\/)(lu\.ma|luma\.com)\b/i.test(url) ? 'Luma' : /partiful\.com/i.test(url) ? 'Partiful' : '');

export const sectionPlace = (section: EventSection) => (section.place === 'campus' ? section.room || PLACES.campus : PLACES.office);

/** One section's sign-ups: who has a seat, and who is waiting, both in the order they registered. */
export function seats(event: PortalEvent, section: EventSection): { in: string[]; waiting: string[] } {
	const ids = (event.signups ?? []).filter(item => item.sectionId === section.id).sort((a, b) => a.at.localeCompare(b.at)).map(item => item.personId);
	const room = section.capacity ?? Infinity;
	return { in: ids.slice(0, room), waiting: ids.slice(room) };
}

/** Where one person stands on an event with sections. */
export function signupOf(event: PortalEvent, personId: string): { section: EventSection; waiting: number } | undefined {
	const mine = (event.signups ?? []).find(item => item.personId === personId);
	const section = event.sections?.find(item => item.id === mine?.sectionId);
	if (!section) return undefined;
	return { section, waiting: seats(event, section).waiting.indexOf(personId) + 1 };
}

export const isKind = (value: unknown): value is EventKind => typeof value === 'string' && Object.hasOwn(EVENT_KINDS, value);
