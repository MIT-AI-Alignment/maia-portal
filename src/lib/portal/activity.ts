// A project's activity: its logbook, plus what the portal can count on its own. For AISF
// facilitation every session held counts three hours for each facilitator who ran it.
import { sessionOf, WEEKS } from './aisf.ts';
import type { Cohort, Database, LogEntry, Project } from './model.ts';

export const SESSION_HOURS = 3;

/** Who runs a cohort's session in a week: its facilitators, without anyone away, with whoever covers for them. */
export function running(cohort: Cohort, week: number): string[] {
	const away = (cohort.away ?? []).filter(item => item.week === week);
	return [...new Set([
		...cohort.facilitatorIds.filter(id => !away.some(item => item.personId === id)),
		...away.flatMap(item => (item.coverId ? [item.coverId] : []))
	])];
}

/** Logbook entries and automatic ones, newest first. Automatic entries have ids starting "auto:". */
export function activity(d: Database, project: Project, now = new Date()): LogEntry[] {
	const auto = project.tool !== 'aisf' ? [] : d.cohorts.flatMap(cohort => WEEKS.flatMap(week => {
		const session = sessionOf(d, cohort.id, week);
		if (!session || (session.end ?? session.start) > now.toISOString()) return [];
		const name = (id: string) => d.people.find(p => p.id === id)?.name ?? 'someone';
		return running(cohort, week).map((authorId): LogEntry => {
			// Someone standing in is logged as covering, with whose session it was.
			const stoodInFor = (cohort.away ?? []).filter(item => item.week === week && item.coverId === authorId).map(item => name(item.personId));
			return {
				id: `auto:${cohort.id}:${week}:${authorId}`, authorId, date: session.start.slice(0, 10), hours: SESSION_HOURS,
				text: stoodInFor.length && !cohort.facilitatorIds.includes(authorId) ? `covered ${cohort.id} for ${stoodInFor.join(' and ')}, week ${week}` : `facilitated ${cohort.id}, week ${week}`, at: session.start
			};
		});
	}));
	return [...project.log, ...auto].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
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
