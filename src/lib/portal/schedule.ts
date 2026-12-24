import { TERM, weekRange } from './model';
import type { Database, Person, PortalEvent } from './model';
import { showsMeeting } from './meetings';
import { canSee, cohortSessions } from './store';

/** Everything this person can attend: portal events, their cohort sessions, and the public calendar. */
export function scheduleFor(d: Database, person: Person, calendar: PortalEvent[]): PortalEvent[] {
	const cohortIds = new Set(d.cohorts.filter(c => c.facilitatorIds.includes(person.id)).map(c => c.id));
	if (person.cohortId) cohortIds.add(person.cohortId);
	return [
		...d.events.filter(event => canSee(event.audience, person.role) && showsMeeting(event, person)),
		...[...cohortIds].flatMap(id => cohortSessions(d, id, TERM.weeks, week => weekRange(week).start)),
		...calendar.filter(event => showsMeeting(event, person))
	].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

export const AUDIENCE_LABEL = {
	everyone: 'Open to all',
	fellows: 'Fellows and members',
	members: 'Members only',
	organizers: 'Organizers only',
	exec: 'Exec only'
} as const;
