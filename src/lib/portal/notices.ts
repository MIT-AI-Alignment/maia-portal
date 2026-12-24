// Everything waiting on one person, worked out from the data: this is what the
// Notifications page lists, what the sidebar counts, and what a mailer or Slack bot
// would send.
import { loose, roundsDue } from './rounds.ts';
import { undecidedApplications } from './aisf.ts';
import { shortDay, when } from './format.ts';
import { NUDGE_DAYS, can, currentWeek, termOver, weekRange } from './model.ts';
import { activity } from './activity.ts';
import { WEEKS, sessionOf } from './aisf.ts';
import { GRACE_DAYS, countedFor, canSeeProject, daysQuiet, lastWrote, leadsProject, onProject } from './projects.ts';
import { marksAttendance, unmarked } from './events.ts';
import type { Database, NoticeKind, Person } from './model.ts';

/** What a button in a message does without opening the portal: one of the portal's own changes, made as the
 * person who pressed it. `done` is what the message says in the buttons' place afterwards, `then` a page worth
 * opening next, and `confirm` asks first where the change gives something up. */
export type Deed = {
	name: 'answerSession' | 'coverSession' | 'setProjectActive' | 'respondMeeting' | 'registerSection'; args: unknown[]; done: string;
	then?: { action: string; href: string };
	confirm?: { title: string; text: string; yes: string; no: string };
};

export type Notice = {
	kind: NoticeKind; text: string; note?: string; href: string; action: string;
	/** How a message words it, where the list's short line would read oddly on its own. */
	say?: string;
	/** Where a message offers two answers instead of the one action: what each button says and opens. */
	choices?: { action: string; href: string; do?: Deed }[];
	/** Set where the person is asked to do something: what it is, the same for as long as it stays open. The
	 * record of how soon they did it (promptness.ts) goes by this. `until` is when the chance runs out. */
	ask?: string;
	until?: string;
	/** What tells this time from the last where the words would be the same, so one checked before counts as new. */
	since?: string;
	/** Set on notices that are only for your information: they can be put away. */
	dismiss?: string;
};

/** Where someone chooses the address their one-time calendar invites go to. */
const INVITES = '/portal/account/#invites';

/** What is kept (`person.dismissed`) once someone has checked a notice: opened it, or pressed its bubble. It goes by the words,
 * so "3 applications" is new again after "2 applications". The notice itself stays until what it asks for is done. */
export function checkedKey(notice: Pick<Notice, 'text' | 'ask' | 'dismiss' | 'since'>): string {
	let a = 0xdeadbeef, b = 0x41c6ce57;
	for (const char of [notice.ask ?? notice.dismiss ?? '', notice.since ?? '', notice.text].join('|')) {
		const code = char.codePointAt(0)!;
		a = Math.imul(a ^ code, 2654435761);
		b = Math.imul(b ^ code, 1597334677);
	}
	return `seen:${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}
/** Whether this person has yet to check it. Home's number, in the sidebar and on the bell, counts these. */
export const unchecked = (person: Person, notice: Notice) => !person.dismissed?.includes(checkedKey(notice));

/** Where a notice belongs on home: its project by name, or a general heading. */
export function groupOf(d: Database, notice: Pick<Notice, 'href'>): string {
	const project = d.projects.find(p => notice.href === `/portal/projects/${p.id}/`);
	if (project) return project.name;
	if (notice.href.startsWith('https://calendar.google.com/') || notice.href === INVITES) return 'Your calendar';
	if (notice.href.startsWith('/portal/aisf/')) return d.projects.find(p => p.tool === 'aisf')?.name ?? 'AISF';
	if (notice.href.startsWith('/portal/membership/')) return 'Applications';
	if (notice.href.startsWith('/portal/meet/')) return 'Meetups';
	if (notice.href.startsWith('/portal/projects/')) return 'Projects';
	return 'Other';
}

/** Thank-yous this person sent in the last two months that whoever they thanked has hearted, until they have seen it. */
export const newlyHearted = (d: Database, person: Person, now = new Date()) => {
	const since = new Date(now.getTime() - 60 * 864e5).toISOString();
	return d.thanks.filter(t => t.fromId === person.id && t.at > since && d.hearts?.[`thanks:${t.id}`]?.includes(t.toId) && !person.dismissed?.includes(`hearted:${t.id}`));
};

/** Thank-yous this person was sent in the last two months, until they have opened Received on their Appreciation tab. */
export const newlyThanked = (d: Pick<Database, 'thanks'>, person: Person, now = new Date()) => {
	const since = new Date(now.getTime() - 60 * 864e5).toISOString();
	return d.thanks.filter(t => t.toId === person.id && t.at > since && !person.dismissed?.includes(`thanked:${t.id}`));
};
/** Notices about appreciation ask for nothing, so they are kept apart from what is to do. */
export const aboutThanks = (notice: { kind?: NoticeKind }) => notice.kind === 'thanks' || notice.kind === 'hearted';
const cut = (text: string) => (text.length > 80 ? `${text.slice(0, 78).replace(/\s+\S*$/, '')}…` : text);

export function notices(d: Database, person: Person, now = new Date()): Notice[] {
	const week = currentWeek(now);
	const over = termOver(now);
	const name = (id: string) => d.people.find(p => p.id === id)?.name ?? 'someone';
	const applications = undecidedApplications(d, person);
	const recent = new Date(now.getTime() - 7 * 864e5).toISOString();
	const all: Notice[] = [
		// Projects: your own update is due, people want to join, proposals want a decision, new ones appeared.
		...d.projects.filter(p => p.status === 'active' && onProject(p, person.id) && canSeeProject(p, person) && !countedFor(p, person.id) && !p.inactiveIds.includes(person.id)).flatMap(project => {
			const quiet = daysQuiet(project, person.id, now, activity(d, project, now));
			return quiet >= NUDGE_DAYS
				? [{ kind: 'projectUpdate' as const, text: `${project.name}: log your activity`, note: `Last entry ${quiet} days ago`, href: `/portal/projects/${project.id}/`, action: 'Log activity', ask: `log:${project.id}`, since: lastWrote(project, person.id, activity(d, project, now)),
					say: `You have not logged activity on ${project.name} for ${quiet} days. Log your activity, or mark yourself inactive on the project. If nothing is logged in ${GRACE_DAYS} days, you will be marked inactive.`,
					choices: [{ action: 'Log activity', href: `/portal/projects/${project.id}/` },
						{ action: 'Mark myself inactive', href: `/portal/projects/${project.id}/`, do: { name: 'setProjectActive' as const, args: [project.id, false], done: `You are marked inactive on ${project.name}.` } }] }] : [];
		}),
		...d.projects.filter(p => p.status === 'active' && p.requestIds.length && canSeeProject(p, person) && leadsProject(p, person)).map(project => ({
			kind: 'requests' as const, text: `${project.requestIds.length === 1 ? name(project.requestIds[0]) + ' asks' : project.requestIds.length + ' people ask'} to join ${project.name}`,
			href: `/portal/projects/${project.id}/`, action: 'Review', ask: `join:${project.id}`
		})),
		...(can(person.role, 'approvals') ? d.projects.filter(p => p.status === 'proposed').map(project => ({
			kind: 'requests' as const, text: `${name(project.proposedBy)} proposed a project: ${project.name}`, href: '/portal/projects/', action: 'Review', ask: `proposal:${project.id}`
		})) : []),
		...d.projects.filter(p => p.status === 'active' && p.createdAt > recent && !onProject(p, person.id) && canSeeProject(p, person)).map(project => ({
			kind: 'newProject' as const, text: `New project: ${project.name}`, note: '', href: `/portal/projects/${project.id}/`, action: 'Open', dismiss: `project:${project.id}`
		})),
		// Events they host or lead, over in the last week, with someone invited still not marked present or absent.
		...d.events.filter(e => e.start.length > 10 && (e.end ?? e.start) < now.toISOString() && (e.end ?? e.start) > recent && marksAttendance(d, e, person.id) && unmarked(d, e).length).map(e => ({
			kind: 'requests' as const, text: `Mark who came to ${e.title}`, note: `${unmarked(d, e).length} not marked`,
			href: `/portal/events/?tab=checkin&event=${encodeURIComponent(e.id)}`, action: 'Take attendance', ask: `eventmark:${e.id}`
		})),
		// AISF
		...(person.cohortId && !over && !d.forms.some(f => f.personId === person.id && f.week === week)
			? [{ kind: 'attendanceForm' as const, text: `Send your week ${week} attendance and feedback form`, href: '/portal/aisf/', action: 'Fill in', ask: `form:${week}`, until: weekRange(week).end.toISOString() }] : []),
		...(over ? [] : d.cohorts.filter(c => c.facilitatorIds.includes(person.id)).flatMap(cohort => {
			const fellows = d.people.filter(p => p.cohortId === cohort.id);
			const marked = d.register.filter(r => r.week === week && fellows.some(f => f.id === r.personId)).length;
			// Fellows who simply did not come stay unmarked, so the reminder goes once anyone is marked.
			return !marked
				? [{ kind: 'requests' as const, text: `Mark week ${week} attendance for cohort ${cohort.id}`, href: `/portal/aisf/?view=attendance&tab=fellows&cohort=${cohort.id}&week=${week}`, action: 'Take attendance', ask: `mark:${cohort.id}:${week}`, until: weekRange(week).end.toISOString() }] : [];
		})),
		// A facilitator's own sessions in the coming week that they have not said they can or cannot run.
		// Arranging cover happens on Slack; this is what a reminder bot would send.
		...d.cohorts.filter(c => c.facilitatorIds.includes(person.id)).flatMap(cohort => WEEKS
			.filter(w => {
				const start = new Date(sessionOf(d, cohort.id, w).start).getTime();
				const said = [...(cohort.confirmed ?? []), ...(cohort.away ?? [])].some(item => item.week === w && item.personId === person.id);
				return !said && start > now.getTime() && start - now.getTime() < 7 * 864e5;
			})
			.map(w => ({
				kind: 'requests' as const, text: `Say whether you can run ${cohort.id} on ${shortDay(sessionOf(d, cohort.id, w).start)}`,
				href: `/portal/aisf/?view=attendance&tab=facilitators&week=${w}`, action: 'Answer', ask: `run:${cohort.id}:${w}`, until: sessionOf(d, cohort.id, w).start,
				say: `Can you run cohort ${cohort.id} on ${shortDay(sessionOf(d, cohort.id, w).start)}? It is week ${w}${sessionOf(d, cohort.id, w).location ? `, in ${sessionOf(d, cohort.id, w).location}` : ''}.`,
				choices: [
					{ action: 'I can run it', href: `/portal/aisf/?view=attendance&tab=facilitators&week=${w}`, do: { name: 'answerSession' as const, args: [cohort.id, w, 'yes'], done: 'You said you can run it.' } },
					{ action: 'I can’t make it', href: `/portal/aisf/?view=attendance&tab=facilitators&week=${w}`,
						do: { name: 'answerSession' as const, args: [cohort.id, w, 'no'], done: 'You said you can’t make it.', then: { action: 'Ask for cover', href: `/portal/aisf/?view=attendance&tab=facilitators&week=${w}` } } }
				]
			}))),
		...(applications ? [{ kind: 'requests' as const, text: can(person.role, 'approvals') ? `${applications} member ${applications === 1 ? 'application is' : 'applications are'} waiting for your review` : `${applications} of your fellows ${applications === 1 ? 'has' : 'have'} applied for membership`, href: can(person.role, 'approvals') ? '/portal/membership/' : '/portal/membership/?tab=fellows', action: can(person.role, 'approvals') ? 'Review' : 'Give feedback' }] : []),
		// One-on-ones
		...d.meetings.filter(m => (m.a === person.id || m.b === person.id) && (m.status === 'open' || (m.status === 'proposed' && m.proposedBy !== person.id))).map(m => {
			const other = name(m.a === person.id ? m.b : m.a);
			return m.status === 'open'
				? { kind: 'chat' as const, text: `Find a time to meet ${other}`, href: '/portal/meet/', action: 'Propose', ask: `meet:${m.id}` }
				: { kind: 'chat' as const, text: `${other} proposed a one-on-one`, note: m.at ? when(m.at) : '', href: '/portal/meet/', action: 'Reply', ask: `reply:${m.id}`,
					say: `${other} proposed a one-on-one${m.at ? `: ${when(m.at)}` : ''}.`,
					choices: [{ action: 'Accept', href: '/portal/meet/', do: { name: 'respondMeeting' as const, args: [m.id, true], done: `You accepted${m.at ? `: ${when(m.at)}` : ''}.` } }, { action: 'Suggest another time', href: '/portal/meet/' }] };
		}),
		// Last, since nobody is waiting. Seeing them on the page puts them away (ThanksView.svelte).
		...newlyThanked(d, person, now).map(t => ({
			kind: 'thanks' as const, text: `${t.named && t.fromId ? name(t.fromId) : 'Someone'} sent you appreciation`, note: cut(t.text),
			href: '/portal/account/?tab=appreciation&pane=received', action: 'See', dismiss: `thanked:${t.id}`
		})),
		...newlyHearted(d, person, now).map(t => ({
			kind: 'hearted' as const, text: `${name(t.toId)} hearted your appreciation`, note: cut(t.text),
			href: '/portal/account/?tab=appreciation&pane=given', action: 'See', dismiss: `hearted:${t.id}`
		}))
	];
	return all.filter(notice => !(notice.dismiss && person.dismissed?.includes(notice.dismiss)));
}

/** The MAIA calendars someone has not added or put away, and the address their invites go to. Google does not
 * say whether a calendar was added, so pressing Add puts its line away. */
export function calendarPrompts(d: Database, person: Person, calendars: { key: string; name: string; addUrl: string }[]): Omit<Notice, 'kind'>[] {
	const invited = d.projects.some(p => p.status === 'active' && onProject(p, person.id));
	return [
		...calendars.map(c => ({ text: `Add ${c.name} to your Google Calendar`, href: c.addUrl, action: 'Add', dismiss: `calendar:${c.key}` })),
		...(invited && !person.inviteEmail ? [{ text: 'Choose which email gets your one-time calendar invites', note: `now ${person.email}`, href: INVITES, action: 'Choose', dismiss: 'calendar:invites' }] : [])
	].filter(item => !person.dismissed?.includes(item.dismiss));
}

/** Prompts for home that are not notifications: nice to do, nobody is waiting. */
export function prompts(d: Database, person: Person, now = new Date()): Omit<Notice, 'kind'>[] {
	const mine = new Set(d.forecasts.filter(f => f.personId === person.id).map(f => f.questionId));
	return [
		...(can(person.role, 'card') && !person.card ? [{ text: 'Request card access to the MAIA office', href: '/portal/account/', action: 'Request' }] : []),
		...(!person.course.trim() ? [{ text: 'Add your major to your profile', href: '/portal/account/', action: 'Add' }] : []),
		...(!person.phone ? [{ text: 'Add your phone number', href: '/portal/account/#contact', action: 'Add' }] : []),
		...(!person.bio?.trim() ? [{ text: 'Write a short bio so people know who you are', href: '/portal/account/', action: 'Write' }] : []),
		...roundsDue(d, person, now).map(({ at: _at, ...line }) => line),
		...loose(d.questions).filter(q => q.outcome === undefined && q.closes > now.toISOString() && !mine.has(q.id))
			.sort((a, b) => a.closes.localeCompare(b.closes)).slice(0, 2)
			.map(q => ({ text: q.title, note: `Closes ${shortDay(q.closes)}`, href: `/portal/forum/?tab=forecasts#${q.id}`, action: 'Forecast' }))
	];
}
