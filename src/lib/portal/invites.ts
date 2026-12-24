// Who is sent what when sessions with calendar invitations change (the sending is in server/portal/invites.ts).
import { ALL_MEMBERS } from './events.ts';
import { showsMeeting } from './meetings.ts';
import { can, isExample, type Database, type Person, type PortalEvent } from './model.ts';

export type Mailing = { event: PortalEvent; person: Person; method: 'REQUEST' | 'CANCEL'; sequence: number; update: boolean };

/** Who an event's invitations go to: everyone on its project who is active there, and reachable. An event for all
 * members goes to every member the event is open to. */
export function invitees(d: Database, event: PortalEvent, reached: (id: string) => boolean): Person[] {
	if (event.projectId === ALL_MEMBERS) return d.people.filter(p => can(p.role, 'memberEvents') && opensTo(event, p) && !isExample(p.id) && reached(p.id));
	const project = d.projects.find(p => p.id === event.projectId);
	if (!project) return [];
	const ids = new Set([...project.leadIds, ...project.contributorIds].filter(id => !project.inactiveIds.includes(id)));
	return d.people.filter(p => ids.has(p.id) && !isExample(p.id) && reached(p.id));
}

const opensTo = (event: PortalEvent, person: Person) =>
	event.audience === 'organizers' ? can(person.role, 'organizerEvents') : event.audience === 'exec' ? can(person.role, 'approvals') : true;

const changed = (a: PortalEvent, b: PortalEvent) =>
	a.title !== b.title || a.start !== b.start || a.end !== b.end || a.location !== b.location || a.description !== b.description;

/**
 * What a saved change sends: invitations for events newly marked and for people new to the project, updates for
 * changed events, and cancellations for events removed or unmarked and for people who left. Someone joining or
 * leaving is written to only about sessions still to come.
 */
export function mailings(before: Database, after: Database, reached: (id: string) => boolean, now = Date.now()): Mailing[] {
	const out: Mailing[] = [];
	for (const event of after.events) {
		if (!event.invite) continue;
		const found = before.events.find(item => item.id === event.id);
		const old = found?.invite ? found : undefined;
		const was = old ? invitees(before, old, reached) : [];
		const is = invitees(after, event, reached);
		const sequence = event.sequence ?? 0;
		const ahead = Date.parse(event.end ?? event.start) > now;
		for (const person of is) {
			const had = was.some(p => p.id === person.id);
			if (!showsMeeting(event, person)) continue;
			if (!old || changed(old, event) || (!had && ahead)) out.push({ event, person, method: 'REQUEST', sequence, update: had });
		}
		if (ahead) for (const person of was) if (!is.some(p => p.id === person.id)) out.push({ event, person, method: 'CANCEL', sequence, update: false });
	}
	for (const old of before.events) {
		if (!old.invite || after.events.find(item => item.id === old.id)?.invite) continue;
		for (const person of invitees(before, old, reached)) out.push({ event: old, person, method: 'CANCEL', sequence: (old.sequence ?? 0) + 1, update: false });
	}
	return out;
}
