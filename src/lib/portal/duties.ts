// What someone has to be at soon: AISF sessions they run, cover or attend, events they said
// they are going to or registered for, and confirmed one-on-ones. Listed under the bell in
// the top right of the portal (components/DutyFlags.svelte).
import { showsMeeting } from './meetings.ts';
import { eventsOpen } from './opening.ts';
import { TERM, weekRange } from './model.ts';
import type { Database, Person, PortalEvent } from './model.ts';
import { cohortSessions } from './actions.ts';
import { sectionPlace, signupOf } from './events.ts';

export type Duty = {
	id: string;
	role: string; // "Facilitating", "Covering", "Fellow", "Going", "Registered", "One-on-one"
	icon: string;
	title: string;
	start: string;
	end?: string;
	place?: string;
	href: string;
};

export function duties(d: Database, person: Person, calendar: PortalEvent[] = [], now = new Date(), hours = 48): Duty[] {
	const from = now.getTime();
	const until = from + hours * 36e5;
	// Still going, or starting within the window.
	const soon = (start: string, end?: string) => Date.parse(end ?? start) >= from && Date.parse(start) <= until;
	const list: Duty[] = [];

	for (const cohort of d.cohorts) {
		const runs = cohort.facilitatorIds.includes(person.id);
		const attends = person.cohortId === cohort.id;
		const covers = (cohort.covers ?? []).some(a => a.personId === person.id);
		if (!runs && !attends && !covers) continue;
		cohortSessions(d, cohort.id, TERM.weeks, week => weekRange(week).start).forEach((session, index) => {
			if (!soon(session.start, session.end)) return;
			const week = index + 1;
			const covering = (cohort.covers ?? []).some(a => a.week === week && a.personId === person.id);
			const off = (cohort.away ?? []).some(a => a.week === week && a.personId === person.id);
			let role = '';
			if (covering) role = 'Covering';
			else if (runs && !off) role = 'Facilitating';
			else if (attends) role = 'Fellow';
			if (!role) return;
			list.push({
				id: session.id, role, icon: role === 'Fellow' ? 'fa-solid fa-graduation-cap' : 'fa-solid fa-chalkboard-user',
				title: `AISF week ${week}, cohort ${cohort.id}`,
				start: session.start, end: session.end, place: session.location,
				// Facilitators land on that session's attendance, ready to scan.
				href: role === 'Fellow' ? '/portal/aisf/' : `/portal/aisf/?view=attendance&tab=fellows&cohort=${cohort.id}&week=${week}`
			});
		});
	}

	const events = eventsOpen(person) ? '/portal/events/' : '/portal/';
	for (const event of [...d.events, ...calendar]) {
		if (event.source === 'aisf' || !showsMeeting(event, person) || !soon(event.start, event.end)) continue;
		const signup = signupOf(event, person.id);
		if (signup) {
			list.push({
				id: event.id, role: signup.waiting ? `Waiting list, #${signup.waiting}` : 'Registered', icon: 'fa-solid fa-user-check',
				title: event.title, start: event.start, end: event.end, place: sectionPlace(signup.section), href: events
			});
		} else if ((d.rsvps[event.id] ?? []).includes(person.id)) {
			list.push({ id: event.id, role: 'Going', icon: 'fa-solid fa-calendar-check', title: event.title, start: event.start, end: event.end, place: event.location, href: events });
		}
	}

	for (const meeting of d.meetings) {
		if (meeting.status !== 'confirmed' || !meeting.at || ![meeting.a, meeting.b].includes(person.id) || !soon(meeting.at)) continue;
		const other = d.people.find(p => p.id === (meeting.a === person.id ? meeting.b : meeting.a));
		list.push({
			id: meeting.id, role: 'One-on-one', icon: 'fa-solid fa-mug-hot', title: `One-on-one with ${other?.name ?? 'someone'}`,
			start: meeting.at, place: meeting.place, href: '/portal/meet/'
		});
	}

	return list.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}
