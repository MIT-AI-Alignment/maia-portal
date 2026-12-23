// Feedback on projects and events. Anyone can leave them where they can see the project or event, with their
// name or without. Without it nothing about the writer is stored or sent on, so nobody can look it up, exec and Atlas
// included. Atlas posts each one in the team's Slack channel (server/portal/feedback.ts).
import { canSee } from './actions.ts';
import { ALL_MEMBERS, kindFor, kindOf } from './events.ts';
import { shortDay } from './format.ts';
import { EVENT_KINDS, can, isExample, type Database, type Feedback, type Person, type PortalEvent, type Project } from './model.ts';
import { heartButton } from './hearts.ts';
import { canSeeProject, channelFor, onProject } from './projects.ts';

/** A project's feedback is read by the people on it, exec and whoever signed it; an event's by everyone who can see the event. */
export function readsFeedback(d: Pick<Database, 'projects' | 'events'>, item: Feedback, person: Person): boolean {
	if (item.authorId === person.id) return true;
	if (item.projectId) return can(person.role, 'approvals') || d.projects.some(p => p.id === item.projectId && onProject(p, person.id) && canSeeProject(p, person));
	const event = d.events.find(e => e.id === item.eventId);
	return canSee(event?.kind === 'meeting' ? 'members' : event?.audience ?? item.audience ?? 'exec', person.role);
}
/** Whoever signed it, and exec, can delete it. */
export const removesFeedback = (item: Feedback, person: Person) => item.authorId === person.id || can(person.role, 'approvals');

/** An AISF session has the weekly form instead. */
export const takesComments = (event: PortalEvent) => event.source !== 'aisf' && event.source !== 'updates';

type Channelled = Pick<Project, 'id' | 'name' | 'status' | 'facts' | 'inSlack'>;
/** The channel feedback on a project goes to: that of the area it is about, or the project's own. */
export const feedbackChannel = (team: Pick<Project, 'facts' | 'parts'> | undefined, item: Pick<Feedback, 'part'>) => team && channelFor(team, item.part);
/** The project whose Slack channel hears about an event: its own, or for one without a project (from a MAIA calendar, or
 * for all members) the one that runs events of its kind, or one the title names. */
export function teamFor<P extends Channelled>(projects: P[], event: PortalEvent): P | undefined {
	const live = projects.filter(p => p.status === 'active' && (p.facts?.slackId || p.inSlack) && !isExample(p.id));
	const own = projects.find(p => p.id === event.projectId);
	if (own) return live.find(p => p.id === own.id);
	const kind = kindOf(event);
	const title = event.title.toLowerCase();
	const label = EVENT_KINDS[kind].toLowerCase();
	return live.find(p => title.includes(p.name.toLowerCase()))
		?? (kind === 'other' ? undefined : live.find(p => p.name.toLowerCase().includes(label)) ?? live.find(p => kindFor(p) === kind));
}

/** What the feedback box says about Slack before anything is sent: which team's channel gets it (its name only for whoever is
 * sent it), or undefined when none does. An event of a project this person is not sent says nothing. */
export function heardBy<P extends Channelled>(projects: P[], about: { projectId?: string; event?: PortalEvent }): P | undefined {
	if (about.event) return about.event.projectId && about.event.projectId !== ALL_MEMBERS && !projects.some(p => p.id === about.event!.projectId) ? undefined : teamFor(projects, about.event);
	return projects.find(p => p.id === about.projectId && (p.facts?.slackId || p.inSlack));
}

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** The Slack message for one. The words go in as plain text, so nothing in them can mention people or draw a link.
 * `hearts` adds the heart button, for where Slack can tell the portal it was pressed. */
export function feedbackMessage(item: Feedback, about: { name: string; start?: string; area?: string }, author: string | undefined, origin: string, hearts = false) {
	const what = `*${escaped(about.name)}*${about.area ? ` ${escaped(about.area.toLowerCase())}` : ''}${about.start ? ` (${shortDay(about.start)})` : ''}`;
	const who = author && `*${escaped(author)}*`;
	const head = who ? `${who} left feedback on ${what}` : `Anonymous feedback on ${what}`;
	const url = item.projectId ? `${origin}/portal/projects/${encodeURIComponent(item.projectId)}/#feedback` : `${origin}/portal/events/?comments=${encodeURIComponent(item.eventId!)}`;
	return {
		text: `${head.replace(/\*/g, '')}: ${escaped(item.text)}`,
		blocks: [
			{ type: 'section', text: { type: 'mrkdwn', text: head } },
			{ type: 'section', text: { type: 'plain_text', text: item.text, emoji: true } },
			{ type: 'actions', block_id: 'r0', elements: [...(hearts ? [heartButton(`feedback:${item.id}`)] : []), { type: 'button', text: { type: 'plain_text', text: item.projectId ? 'Open project' : 'Open event' }, action_id: 'open:0:0', url }] }
		]
	};
}
