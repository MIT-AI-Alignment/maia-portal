// Where someone takes attendance for an event or AISF session, when it is theirs to take: from an hour before it
// starts. The Take attendance button beside an event's RSVP (EventRow.svelte) opens it.
import type { Database, Person, PortalEvent } from './model.ts';
import { runsCheckin } from './actions.ts';

const BEFORE = 60 * 60_000;

export function attendanceHref(d: Database, person: Person, event: PortalEvent, now = Date.now()): string {
	if (event.start.length === 10 || Date.parse(event.start) - BEFORE > now) return '';
	if (event.source === 'aisf') {
		const [, cohortId, week] = /^aisf-(.+)-(\d+)$/.exec(event.id) ?? [];
		const cohort = d.cohorts.find(c => c.id === cohortId);
		if (!cohort) return '';
		const n = Number(week);
		const runs = (cohort.facilitatorIds.includes(person.id) && !cohort.away?.some(a => a.week === n && a.personId === person.id)) || !!cohort.covers?.some(a => a.week === n && a.personId === person.id);
		return runs ? `/portal/aisf/?view=attendance&tab=fellows&cohort=${encodeURIComponent(cohort.id)}&week=${n}` : '';
	}
	return runsCheckin(d, person, event.id) ? `/portal/events/?tab=checkin&event=${encodeURIComponent(event.id)}` : '';
}
