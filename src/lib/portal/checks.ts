// Things that should be true of the portal's records, worked out fresh each time so
// someone can see at a glance what is missing or miswired. Shown on /portal/checks/.
import { can, isExample, type Database, type Person } from './model.ts';
import { channelsOf } from './projects.ts';
import type { Finding } from './attendanceSync.ts';
import { shortDay } from './format.ts';

export type Check = { state: 'ok' | 'bad' | 'unknown'; what: string; detail: string; href?: string };

/** Only exec see the checks. */
export const seesChecks = (person: Person | undefined) => !!person && can(person.role, 'roles');

/** `channels` is every channel name in the MAIA Slack, or null when the portal cannot ask Slack. */
export function checks(d: Database, channels: string[] | null): Check[] {
	const people = new Map(d.people.map(p => [p.id, p]));
	const active = d.projects.filter(p => p.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
	return [
		...active.flatMap((project): Check[] => {
			const href = `/portal/projects/${project.id}/`;
			const leads = project.leadIds.filter(id => people.has(id));
			return [
				leads.length
					? { state: 'ok', what: `${project.name} has a lead`, detail: leads.map(id => people.get(id)!.name).join(', '), href }
					: { state: 'bad', what: `${project.name} has no lead`, detail: 'An exec can add one from the project’s People list.', href },
				...(!channelsOf(project).length ? [{ state: 'bad', what: `${project.name} has no Slack channel`, detail: 'A lead can set it with Edit details on the project’s Overview.', href } satisfies Check] : []),
				...channelsOf(project).map(({ name }): Check => (!channels
					? { state: 'unknown', what: `${project.name} uses #${name}`, detail: 'Not checked against Slack. The MAIA portal has no Slack connection yet.', href }
					: channels.includes(name)
						? { state: 'ok', what: `${project.name} uses #${name}`, detail: 'The channel exists in Slack.', href }
						: { state: 'bad', what: `#${name} is not a channel in Slack`, detail: `Set for ${project.name}. It may be misspelled or archived, or private without Atlas in it.`, href }))
			];
		}),
		...memberApplicationChecks(d),
		...heldBackChecks(d),
		...d.cohorts.filter(c => !c.facilitatorIds.some(id => people.has(id))).map((c): Check => ({ state: 'bad', what: `Cohort ${c.id} has no facilitator`, detail: 'Nobody can take its attendance.', href: `/portal/aisf/?view=attendance&cohort=${c.id}` })),
		...d.people.filter(p => p.titles?.length && !can(p.role, 'card')).map((p): Check => ({ state: 'bad', what: `${p.name} has a title without being an organizer`, detail: p.titles!.join(', '), href: '/portal/people/' }))
	];
}

/** Whether the portal and the Membership Applications table in Airtable agree. Reviews are written to the table
 * as they are saved and again by the scheduled sync, so one that stays here means the portal cannot write there. */
function memberApplicationChecks(d: Database): Check[] {
	const href = '/portal/membership/';
	const waiting = d.membership.reduce((sum, m) => sum + m.reviews.filter(review => review.pending).length, 0);
	const outside = d.membership.filter(m => !m.airtable?.row && !isExample(m.id)).length;
	return [
		waiting
			? { state: 'bad', what: `${waiting} exec ${waiting === 1 ? 'review has' : 'reviews have'} not reached Airtable`, detail: 'Saved in the portal and sent again every ten minutes. If this stays, the portal’s access to the Membership Applications table needs a look.', href }
			: { state: 'ok', what: 'Every exec review is in Airtable', detail: 'Reviews saved in the portal are in the reviewers’ columns of the Membership Applications table.', href },
		...(outside ? [{ state: 'bad', what: `${outside} membership ${outside === 1 ? 'application is' : 'applications are'} not in Airtable`, detail: 'Sent from the portal’s account page, or no longer in the Membership Applications table. Exec reviews of these stay in the portal.', href } satisfies Check] : [])
	];
}

const SEASONS: Record<string, string> = { FA: 'Fall', SP: 'Spring', SU: 'Summer', IAP: 'Winter' };
const termName = (when: string) => { const [, season, year] = when.match(/^([A-Z]+)'?(\d\d)$/) ?? []; return season ? `${SEASONS[season] ?? season} 20${year}` : when || 'undated'; };

/** Earlier involvement left off a membership application because it may be someone else's: the term is before an
 * undergraduate's time (to fix in MAIA People), or the line was matched by name and nobody has confirmed it. */
function heldBackChecks(d: Database): Check[] {
	return d.membership.flatMap(m => (m.airtable?.pastFlagged ?? []).map((line): Check => ({
		state: /^Before/.test(line.why) ? 'bad' : 'unknown',
		what: `${m.name}: ${line.what}, ${termName(line.when)}${line.note ? ` (${line.note})` : ''}`,
		detail: `${line.why} Left off their application.`,
		href: '/portal/membership/'
	})));
}

/** What the daily attendance check left for a person to settle. Null when it has not run or could not be read. */
export function attendanceChecks(last: { at: string; findings: Finding[] } | null | undefined, now = new Date()): Check[] {
	if (!last) return [{ state: 'unknown', what: 'Attendance records', detail: 'No daily check on file yet.' }];
	const late = now.getTime() - Date.parse(last.at) > 2 * 864e5;
	return [
		...(late ? [{ state: 'bad', what: 'The daily attendance check has stopped', detail: `It last finished on ${shortDay(last.at)}.` } satisfies Check] : []),
		...last.findings.map((one): Check => ({ state: 'bad', ...one })),
		...(!late && !last.findings.length ? [{ state: 'ok', what: 'Attendance and MAIA IDs agree everywhere', detail: 'The portal and MAIA People have the same AISF sessions, and every row about a person has their MAIA ID.' } satisfies Check] : [])
	];
}
