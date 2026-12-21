// Sessions and events this person takes attendance at that are on now or about to start, so the
// dashboard can put a "Take attendance" button in front of them instead of leaving it a few pages in.
import type { Database, Person } from './model.ts';
import { currentWeek } from './model.ts';
import { sessionOf } from './aisf.ts';
import { onProject } from './projects.ts';
import { invitedTo } from './events.ts';

export type AttendanceNow = { key: string; title: string; start: string; end: string; place: string; here: number; of: number; href: string };

const BEFORE = 60 * 60_000; // shown from an hour before the start
const AFTER = 2 * 60 * 60_000; // until two hours after the end

export function attendanceNow(d: Database, person: Person, now = new Date()): AttendanceNow[] {
	const at = now.getTime();
	const on = (start: string, end: string) => at >= Date.parse(start) - BEFORE && at <= Date.parse(end) + AFTER;
	const week = currentWeek(now);
	// AISF: the cohorts they facilitate (unless they said they can't make it) and any they cover this week.
	const sessions = d.cohorts
		.filter(c => (c.facilitatorIds.includes(person.id) && !c.away?.some(a => a.week === week && a.personId === person.id)) || c.covers?.some(item => item.week === week && item.personId === person.id))
		.map(c => {
			const session = sessionOf(d, c.id, week);
			const end = session.end ?? session.start;
			const fellows = d.people.filter(p => p.cohortId === c.id).map(p => p.id);
			const here = d.register.filter(r => r.week === week && ['present', 'makeup'].includes(r.status) && fellows.includes(r.personId)).length;
			return {
				key: `aisf:${c.id}:${week}`, title: `AISF ${c.id}, week ${week}`, start: session.start, end, place: c.room, here, of: fellows.length,
				href: `/portal/aisf/?view=attendance&tab=fellows&cohort=${c.id}&week=${week}&scan=1`
			};
		});
	// Events on a project they are on.
	const events = d.events
		.filter(e => e.start.length > 10 && !!e.projectId && d.projects.some(p => p.id === e.projectId && onProject(p, person.id)))
		.map(e => ({
			key: `event:${e.id}`, title: e.title, start: e.start, end: e.end ?? e.start, place: e.location ?? '',
			here: invitedTo(d, e).filter(id => (d.checkins[e.id] ?? []).includes(id)).length, of: invitedTo(d, e).length,
			href: `/portal/events/?tab=checkin&event=${e.id}&scan=1`
		}));
	return [...sessions, ...events].filter(item => on(item.start, item.end)).sort((a, b) => a.start.localeCompare(b.start));
}
