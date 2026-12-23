// Feedback on a project or event (lib/portal/feedback.ts), posted by Atlas in the team's Slack channel as soon as it is
// saved. PORTAL_ONLY does not hold it back: it is one person's own message, not a reminder. Nothing here is told who wrote
// one that was sent without a name, and nothing about the writer is logged.
import { env } from '$env/dynamic/private';
import { feedbackChannel, feedbackMessage, teamFor } from '$lib/portal/feedback';
import type { Database, Feedback, PortalEvent, Role } from '$lib/portal/model';
import { areaOf } from '$lib/portal/projects';
import { alert } from './atlas';
import { calendarsFor } from './calendars';

/** An event on MAIA's Google calendars as this role may see it: the browser says which one, and what it is comes from the calendar. */
export const calendarEvent = async (role: Role | null, id: string): Promise<PortalEvent | undefined> =>
	(await calendarsFor(fetch, role, true)).calendar.find(event => event.id === id);

/** Posts one. `event` is given for an event that is not the portal's own. */
export async function postFeedback(d: Database, item: Feedback, event = d.events.find(e => e.id === item.eventId)) {
	const team = item.projectId ? d.projects.find(p => p.id === item.projectId) : event && teamFor(d.projects, event);
	const { id: channel, name: called } = feedbackChannel(team, item) ?? {};
	if (!env.ATLAS_SLACK_TOKEN || !team || !channel) return;
	const origin = (env.PORTAL_ORIGIN || 'https://portal.mitaialignment.org').replace(/\/$/, '');
	const { text, blocks } = feedbackMessage(item, event ? { name: event.title, start: event.start } : { name: team.name, area: areaOf(team, item.part)?.name }, d.people.find(p => p.id === item.authorId)?.name, origin, !!env.ATLAS_SIGNING_SECRET);
	const posted: { ok: boolean; error?: string } = await fetch('https://slack.com/api/chat.postMessage', {
		method: 'POST', headers: { authorization: `Bearer ${env.ATLAS_SLACK_TOKEN}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ channel, text, blocks: JSON.stringify(blocks), unfurl_links: 'false' }), signal: AbortSignal.timeout(8000)
	}).then(response => response.json()).catch(problem => ({ ok: false, error: String(problem) }));
	if (posted.ok) return;
	console.error('Feedback was not posted to Slack', team.id, posted.error);
	await alert(`Feedback on ${event?.title ?? team.name} was saved in the portal but could not be posted in #${called}.`).catch(() => {});
}
