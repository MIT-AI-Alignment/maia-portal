// A project's activity: its logbook, plus what the portal can count on its own. For AISF
// facilitation every session held counts three hours for each facilitator who ran it.
import { sessionOf, WEEKS } from './aisf.ts';
import type { Cohort, Database, LogEntry, Project } from './model.ts';

export const SESSION_HOURS = 3;

/** Who runs a cohort's session in a week: its facilitators, without anyone away, and whoever covers it. */
export function running(cohort: Cohort, week: number): string[] {
	const away = (cohort.away ?? []).filter(item => item.week === week);
	return [...new Set([
		...cohort.facilitatorIds.filter(id => !away.some(item => item.personId === id)),
		...(cohort.covers ?? []).filter(item => item.week === week).map(item => item.personId)
	])];
}

/** Logbook entries and automatic ones, newest first. Automatic entries have ids starting "auto:". One a lead
 * changed is kept in the logbook under the same id and stands in for the counted one; one a lead deleted is kept
 * there hidden, so it is not counted again. */
export function activity(d: Database, project: Project, now = new Date()): LogEntry[] {
	// The example cohort's sessions count no hours.
	const auto = project.tool !== 'aisf' ? [] : d.cohorts.flatMap(cohort => WEEKS.flatMap(week => {
		const session = sessionOf(d, cohort.id, week);
		if (!session || (session.end ?? session.start) > now.toISOString()) return [];
		return running(cohort, week).map((authorId): LogEntry => ({
			id: `auto:${cohort.id}:${week}:${authorId}`, authorId, date: session.start.slice(0, 10), hours: SESSION_HOURS,
			text: cohort.facilitatorIds.includes(authorId) ? `facilitated ${cohort.id}, week ${week}` : `covered ${cohort.id}, week ${week}`, at: session.start
		}));
	}));
	const kept = new Set(project.log.map(entry => entry.id));
	return [...project.log.filter(entry => !entry.hidden), ...auto.filter(entry => !kept.has(entry.id))].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
}

export const isAuto = (entry: LogEntry) => entry.id.startsWith('auto:');

/** Hours in a list of entries from a date on (YYYY-MM-DD; empty for all time). */
export const hours = (entries: LogEntry[], from = '') => entries.filter(entry => entry.date >= from).reduce((sum, entry) => sum + entry.hours, 0);

/** The Monday that starts a date's week (YYYY-MM-DD in, YYYY-MM-DD out). */
export function weekStart(date: string): string {
	const day = new Date(date.slice(0, 10) + 'T12:00:00Z');
	day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
	return day.toISOString().slice(0, 10);
}

/** The Mondays of the last `count` weeks up to today, oldest first. */
export function lastWeeks(count: number, today: string): string[] {
	const monday = new Date(weekStart(today) + 'T12:00:00Z');
	return Array.from({ length: count }, (_, index) => {
		const day = new Date(monday);
		day.setUTCDate(day.getUTCDate() - (count - 1 - index) * 7);
		return day.toISOString().slice(0, 10);
	});
}

/** Hours in each of the given weeks. */
export const weekly = (entries: LogEntry[], weeks: string[]) =>
	weeks.map(week => entries.reduce((sum, entry) => sum + (weekStart(entry.date) === week ? entry.hours : 0), 0));

/** Every project's activity, newest first. Logbooks are open to everyone who can see Projects. Archived projects come with `archived`. */
export const feed = (d: Database, archived = false) =>
	d.projects.filter(project => project.status === 'active' || (archived && project.status === 'closed'))
		.flatMap(project => activity(d, project).map(entry => ({ ...entry, project })))
		.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
