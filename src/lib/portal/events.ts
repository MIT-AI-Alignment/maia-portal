// Events added through the portal: who may add and change them, how people sign up,
// and how full each section of a meeting is.
import { EVENT_KINDS, PLACES, can, isExample } from './model.ts';
import type { Database, EventKind, EventSection, Person, PortalEvent, Project } from './model.ts';
import { meetingsOpen } from './opening.ts';
import { canSeeProject, onProject } from './projects.ts';

/** Stands in for a project on an event meant for every member rather than one project. Organizers and exec can
 * add these; its invitations go to every member who can come (invites.ts). */
export const ALL_MEMBERS = 'all-members';
export const addsForAll = (person: Person) => can(person.role, 'organizerEvents');
/** Whether this person can add any event: for a project they are on, or for all members. */
export const addsEvents = (d: Database, person: Person) => addsForAll(person) || eventProjects(d, person).length > 0;

/** The projects this person can add events for: the ones they are on. Exec can add for any. */
export const eventProjects = (d: Database, person: Person): Project[] =>
	d.projects.filter(p => p.status === 'active' && canSeeProject(p, person) && (can(person.role, 'approvals') || onProject(p, person.id))).sort((a, b) => a.name.localeCompare(b.name));

/** The project a member meeting goes under, whoever adds it: Member meetings. With more than one live (a term's each),
 * one this person is on, else the newest. */
export const meetingProject = (d: Pick<Database, 'projects'>, person?: Person): Project | undefined =>
	d.projects.filter(p => p.status === 'active' && kindFor(p) === 'meeting')
		.sort((a, b) => Number(!!person && onProject(b, person.id)) - Number(!!person && onProject(a, person.id)) || b.createdAt.localeCompare(a.createdAt))[0];

/** Whoever added an event, anyone on its project, and exec can change or remove it. */
export function canEditEvent(d: Database, person: Person, event: PortalEvent): boolean {
	// An example account is shown the real member meetings (view.ts) and can change none of them.
	if (event.source !== 'portal' || (isExample(person.id) && !isExample(event.createdBy))) return false;
	if (event.kind === 'meeting' && !meetingsOpen(person)) return false;
	const project = d.projects.find(p => p.id === event.projectId);
	return can(person.role, 'approvals') || event.createdBy === person.id || (!!project && onProject(project, person.id) && canSeeProject(project, person));
}

/** The kind an event most likely is, from the project it is added for. */
export const kindFor = (project: Pick<Project, 'name'> | undefined): EventKind =>
	!project ? 'other' : /member meeting|^mm\b/i.test(project.name) ? 'meeting' : /speaker|talk/i.test(project.name) ? 'speaker' : /social|bonding|game|dinner/i.test(project.name) ? 'social' : 'other';

/** An event's kind. One from a MAIA calendar carries none, so it is read from the title. */
export const kindOf = (event: PortalEvent): EventKind => event.kind ?? kindFor({ name: event.title });

/** Where this year's event photos go in MAIA's shared drive: the MAIA Photos 2026-27 folder, where speaker events
 * have a folder of their own. Change both when the next year's folders are made. */
const PHOTOS = 'https://drive.google.com/drive/folders/1OcwfQbum5z6DNokn3uKAwBrFc6jt3zMB';
const SPEAKER_PHOTOS = 'https://drive.google.com/drive/folders/1bdpdMCW3YRo5fRBoZvwoNjAbNQxGOx1D';
export const photoFolder = (event: PortalEvent) => (kindOf(event) === 'speaker' ? SPEAKER_PHOTOS : PHOTOS);

/** Whether an event is one to photograph: not an AISF session, a project's own working session (the ones that send
 * invitations), or an all-day entry such as a deadline. */
export const takesPhotos = (event: PortalEvent) => event.source !== 'aisf' && !event.invite && event.start.length > 10;

/** Who ran an event: whoever added it, and the leads of its project, or everyone on the project while it has no lead.
 * An event from a MAIA calendar names no project, so it counts as the project that runs its kind (speaker events,
 * socials, member meetings); one whose title says none of these has nobody. */
export function organizersOf(d: Pick<Database, 'people' | 'projects'>, event: PortalEvent): string[] {
	const kind = kindOf(event);
	const projects = d.projects.filter(p => p.status === 'active' && !isExample(p.id)
		&& (event.source === 'calendar' ? kind !== 'other' && kindFor(p) === kind : p.id === event.projectId));
	const ran = new Set([event.createdBy, ...projects.flatMap(p => (p.leadIds.length ? p.leadIds : p.contributorIds.filter(id => !p.inactiveIds.includes(id))))]);
	return d.people.filter(p => ran.has(p.id) && can(p.role, 'organizerEvents')).map(p => p.id);
}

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

/** Who was marked as not at an event. Kept in the check-ins under this key, beside who came, so marking
 * someone absent needs no table of its own. */
export const absentKey = (eventId: string) => `absent:${eventId}`;

/** Who still has no mark, present or absent, on an event they were invited to. */
export const unmarked = (d: Pick<Database, 'people' | 'projects' | 'rsvps' | 'checkins'>, event: PortalEvent) =>
	invitedTo(d, event).filter(id => !(d.checkins[event.id] ?? []).includes(id) && !(d.checkins[absentKey(event.id)] ?? []).includes(id));

/** Who is asked to mark an event's attendance once it is over: whoever added it, and its project's leads. */
export const marksAttendance = (d: Pick<Database, 'projects'>, event: PortalEvent, personId: string) => {
	const leads = d.projects.find(p => p.id === event.projectId)?.leadIds ?? [];
	return event.createdBy === personId || leads.includes(personId);
};

/** Who is invited to an event, so its check-in lists only them: the people with a seat in a section, everyone on
 * the event's project (or every member it is open to, for an all-members event) when it sends invitations, and
 * otherwise whoever said they are going. Anyone else checked in is shown as having joined. */
export function invitedTo(d: Pick<Database, 'people' | 'projects' | 'rsvps'>, event: PortalEvent): string[] {
	const ids = new Set<string>();
	for (const section of event.sections ?? []) for (const id of seats(event, section).in) ids.add(id);
	if (event.invite && event.projectId === ALL_MEMBERS) {
		for (const p of d.people) if (can(p.role, 'memberEvents') && (event.audience === 'organizers' ? can(p.role, 'organizerEvents') : event.audience === 'exec' ? can(p.role, 'approvals') : true)) ids.add(p.id);
	} else if (event.invite) {
		const project = d.projects.find(p => p.id === event.projectId);
		if (project) for (const id of [...project.leadIds, ...project.contributorIds]) if (!project.inactiveIds.includes(id)) ids.add(id);
	}
	for (const id of d.rsvps[event.id] ?? []) ids.add(id);
	return [...ids].filter(id => d.people.some(p => p.id === id));
}
