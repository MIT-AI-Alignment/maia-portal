// Everything waiting on one person, worked out from the data: this is what the
// Notifications page lists, what the sidebar counts, and what a mailer or Slack bot
// would send. Kinds a person has switched off are left out.
import { undecidedApplications } from './aisf.ts';
import { shortDay, when } from './format.ts';
import { NUDGE_DAYS, can, currentWeek, termOver } from './model.ts';
import { activity } from './activity.ts';
import { runsAisf } from './aisf.ts';
import { canSeeProject, daysQuiet, leadsProject, onProject } from './projects.ts';
import type { Database, NoticeKind, Person } from './model.ts';

export type Notice = {
	kind: NoticeKind; text: string; note?: string; href: string; action: string;
	/** Set on notices that are only for your information: they can be put away. */
	dismiss?: string;
};

/** Where a notice belongs on the dashboard: its project by name, or a general heading. */
export function groupOf(d: Database, notice: Pick<Notice, 'href'>): string {
	const project = d.projects.find(p => notice.href === `/portal/projects/${p.id}/`);
	if (project) return project.name;
	if (notice.href.startsWith('/portal/aisf/')) return d.projects.find(p => p.tool === 'aisf')?.name ?? 'AISF';
	if (notice.href.startsWith('/portal/membership/')) return 'Member apps';
	if (notice.href.startsWith('/portal/meet/')) return 'Meetups';
	if (notice.href.startsWith('/portal/projects/')) return 'Projects';
	return 'Other';
}

export function notices(d: Database, person: Person, now = new Date()): Notice[] {
	const week = currentWeek(now);
	const over = termOver(now);
	const name = (id: string) => d.people.find(p => p.id === id)?.name ?? 'someone';
	const applications = undecidedApplications(d, person);
	const recent = new Date(now.getTime() - 7 * 864e5).toISOString();
	const all: Notice[] = [
		// Projects: your own update is due, people want to join, proposals want a decision, new ones appeared.
		...d.projects.filter(p => p.status === 'active' && onProject(p, person.id) && !p.inactiveIds.includes(person.id)).flatMap(project => {
			const quiet = daysQuiet(project, person.id, now, activity(d, project, now));
			return quiet >= NUDGE_DAYS
				? [{ kind: 'projectUpdate' as const, text: `${project.name}: log your activity`, note: `Last entry ${quiet} days ago`, href: `/portal/projects/${project.id}/`, action: 'Log activity' }] : [];
		}),
		...d.projects.filter(p => p.status === 'active' && p.requestIds.length && leadsProject(p, person)).map(project => ({
			kind: 'requests' as const, text: `${project.requestIds.length === 1 ? name(project.requestIds[0]) + ' asks' : project.requestIds.length + ' people ask'} to join ${project.name}`,
			href: `/portal/projects/${project.id}/`, action: 'Review'
		})),
		...(can(person.role, 'approvals') ? d.projects.filter(p => p.status === 'proposed').map(project => ({
			kind: 'requests' as const, text: `${name(project.proposedBy)} proposed a project: ${project.name}`, href: '/portal/projects/', action: 'Review'
		})) : []),
		...d.projects.filter(p => p.status === 'active' && p.createdAt > recent && !onProject(p, person.id) && canSeeProject(p, person)).map(project => ({
			kind: 'newProject' as const, text: `New project: ${project.name}`, note: project.open ? 'Open to join' : '', href: `/portal/projects/${project.id}/`, action: 'Open', dismiss: `project:${project.id}`
		})),
		// AISF
		...(person.cohortId && !over && !d.forms.some(f => f.personId === person.id && f.week === week)
			? [{ kind: 'attendanceForm' as const, text: `Send your week ${week} attendance and feedback form`, href: '/portal/aisf/', action: 'Fill in' }] : []),
		...(over ? [] : d.cohorts.filter(c => c.facilitatorIds.includes(person.id)).flatMap(cohort => {
			const fellows = d.people.filter(p => p.cohortId === cohort.id);
			const marked = d.register.filter(r => r.week === week && fellows.some(f => f.id === r.personId)).length;
			// Fellows who simply did not come stay unmarked, so the reminder goes once anyone is marked.
			return !marked
				? [{ kind: 'requests' as const, text: `Mark week ${week} attendance for cohort ${cohort.id}`, href: '/portal/aisf/?view=sessions', action: 'Open session' }] : [];
		})),
		// A facilitator who cannot make a session: the others are told once, and can put it away.
		...(over || !runsAisf(d, person) ? [] : d.cohorts.flatMap(cohort => (cohort.away ?? [])
			.filter(item => item.week >= week && !item.coverId && item.personId !== person.id)
			.map(item => ({
				kind: 'requests' as const, text: `${name(item.personId)} can’t facilitate ${cohort.id} in week ${item.week}`, note: 'Needs someone to cover',
				href: `/portal/aisf/?view=sessions&cohort=${cohort.id}&week=${item.week}`, action: 'Open session', dismiss: `cover:${cohort.id}-${item.week}`
			})))),
		...(applications ? [{ kind: 'requests' as const, text: can(person.role, 'approvals') ? `${applications} member ${applications === 1 ? 'application is' : 'applications are'} waiting for your review` : `${applications} of your fellows ${applications === 1 ? 'has' : 'have'} applied for membership`, href: can(person.role, 'approvals') ? '/portal/membership/' : '/portal/aisf/?view=membership', action: can(person.role, 'approvals') ? 'Review' : 'Give feedback' }] : []),
		// One-on-ones
		...d.meetings.filter(m => (m.a === person.id || m.b === person.id) && (m.status === 'open' || (m.status === 'proposed' && m.proposedBy !== person.id))).map(m => {
			const other = name(m.a === person.id ? m.b : m.a);
			return m.status === 'open'
				? { kind: 'chat' as const, text: `Find a time to meet ${other}`, href: '/portal/meet/', action: 'Propose' }
				: { kind: 'chat' as const, text: `${other} proposed a one-on-one`, note: m.at ? when(m.at) : '', href: '/portal/meet/', action: 'Reply' };
		})
	];
	return all.filter(notice => !person.muted?.includes(notice.kind) && !(notice.dismiss && person.dismissed?.includes(notice.dismiss)));
}

/** Prompts for the dashboard that are not notifications: nice to do, nobody is waiting. */
export function prompts(d: Database, person: Person, now = new Date()): Omit<Notice, 'kind'>[] {
	const mine = new Set(d.forecasts.filter(f => f.personId === person.id).map(f => f.questionId));
	return [
		...(can(person.role, 'card') && !person.card ? [{ text: 'Request card access to the MAIA office', href: '/portal/account/', action: 'Request' }] : []),
		...(!person.phone ? [{ text: 'Add your phone number to your profile', href: '/portal/account/', action: 'Add' }] : []),
		...(!person.bio?.trim() ? [{ text: 'Write a short bio so people know who you are', href: '/portal/account/', action: 'Write' }] : []),
		...d.questions.filter(q => q.outcome === undefined && q.closes > now.toISOString() && !mine.has(q.id))
			.sort((a, b) => a.closes.localeCompare(b.closes)).slice(0, 2)
			.map(q => ({ text: q.title, note: `Closes ${shortDay(q.closes)}`, href: `/portal/forecasts/#${q.id}`, action: 'Forecast' }))
	];
}
