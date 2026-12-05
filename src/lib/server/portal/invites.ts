// Calendar invitations for sessions added in the portal. An event marked `invite` sends everyone on its
// project an email invitation (iCalendar, METHOD:REQUEST), which Gmail, Google Calendar, Outlook and Apple
// Calendar show with Yes / No / Maybe and put on the person's calendar. Changing the event sends an update
// under the same UID with a higher SEQUENCE; deleting it, or unticking invitations, sends a cancellation.
// Each goes to the person's `inviteEmail`, else their sign-in address. Needs RESEND_API_KEY and
// PORTAL_MAIL_FROM, and nobody PORTAL_ONLY holds back is sent one (gate.ts).
import { env } from '$env/dynamic/private';
import { isExample, type Database, type Person, type PortalEvent } from '../../portal/model.ts';
import { reached } from './gate.ts';

const DOMAIN = 'portal.mitaialignment.org';
const origin = () => (env.PORTAL_ORIGIN || `https://${DOMAIN}`).replace(/\/$/, '');
const sender = () => env.PORTAL_MAIL_FROM?.match(/<([^>]+)>/)?.[1] ?? env.PORTAL_MAIL_FROM ?? '';

/** Who an event's invitations go to: everyone on its project who is active there, and reachable. */
export function invitees(d: Database, event: PortalEvent): Person[] {
	const project = d.projects.find(p => p.id === event.projectId);
	if (!project) return [];
	const ids = new Set([...project.leadIds, ...project.contributorIds].filter(id => !project.inactiveIds.includes(id)));
	return d.people.filter(p => ids.has(p.id) && !isExample(p.id) && reached(p.id));
}

// iCalendar text: commas, semicolons, backslashes and new lines escaped; lines folded at 75 octets.
const esc = (value: string) => value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function fold(line: string) {
	const bytes = new TextEncoder().encode(line);
	if (bytes.length <= 75) return line;
	const out: string[] = [];
	let current = '';
	for (const char of line) {
		if (new TextEncoder().encode(current + char).length > (out.length ? 74 : 75)) {
			out.push(current);
			current = '';
		}
		current += char;
	}
	return [...out, current].join('\r\n ');
}

/** The invitation (or cancellation) for one person. */
export function ics(event: PortalEvent, person: Person, to: string, method: 'REQUEST' | 'CANCEL', sequence: number) {
	const end = event.end ?? new Date(Date.parse(event.start) + 3600e3).toISOString();
	const link = `${origin()}/portal/events/`;
	const description = [event.description, `In the MAIA portal: ${link}`].filter(Boolean).join('\n\n');
	return [
		'BEGIN:VCALENDAR', 'PRODID:-//MAIA//Portal//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', `METHOD:${method}`,
		'BEGIN:VEVENT',
		`UID:${event.id}@${DOMAIN}`, `SEQUENCE:${sequence}`, `DTSTAMP:${stamp(new Date().toISOString())}`,
		`DTSTART:${stamp(event.start)}`, `DTEND:${stamp(end)}`,
		`SUMMARY:${esc(event.title)}`,
		...(event.location ? [`LOCATION:${esc(event.location)}`] : []),
		`DESCRIPTION:${esc(description)}`, `URL:${link}`,
		`ORGANIZER;CN=MAIA:mailto:${sender()}`,
		`ATTENDEE;CN=${esc(person.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${to}`,
		`STATUS:${method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
		'END:VEVENT', 'END:VCALENDAR', ''
	].map(fold).join('\r\n');
}

const base64 = (value: string) => btoa(String.fromCharCode(...new TextEncoder().encode(value)));

const when = (event: PortalEvent) =>
	new Date(event.start).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

async function send(event: PortalEvent, person: Person, method: 'REQUEST' | 'CANCEL', sequence: number, update: boolean) {
	const to = person.inviteEmail || person.email;
	if (!to) return false;
	const subject = `${method === 'CANCEL' ? 'Cancelled' : update ? 'Updated invitation' : 'Invitation'}: ${event.title}, ${when(event)}`;
	const text = method === 'CANCEL'
		? `${event.title} on ${when(event)} has been cancelled.`
		: `You're invited to ${event.title}, ${when(event)} (Eastern)${event.location ? ` at ${event.location}` : ''}.\n\n${event.description ? `${event.description}\n\n` : ''}Answer in your calendar. Change where these invitations go on the Notifications tab of your MAIA portal account: ${origin()}/portal/account/?tab=notifications`;
	const response = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
		body: JSON.stringify({
			from: env.PORTAL_MAIL_FROM, to, subject, text,
			attachments: [{ filename: 'invite.ics', content: base64(ics(event, person, to, method, sequence)), content_type: `text/calendar; charset=utf-8; method=${method}` }]
		})
	});
	if (!response.ok) console.error('Calendar invitation failed', response.status, await response.text().catch(() => ''));
	return response.ok;
}

const changed = (a: PortalEvent, b: PortalEvent) =>
	a.title !== b.title || a.start !== b.start || a.end !== b.end || a.location !== b.location || a.description !== b.description;

/** After a change is saved: invitations for events newly marked, updates for changed ones, cancellations for the rest. */
export async function sendInvites(before: Database, after: Database) {
	if (!env.RESEND_API_KEY || !env.PORTAL_MAIL_FROM) return;
	const jobs: (() => Promise<boolean>)[] = [];
	for (const event of after.events) {
		if (!event.invite) continue;
		const old = before.events.find(item => item.id === event.id);
		if (old?.invite && !changed(old, event)) continue;
		for (const person of invitees(after, event)) jobs.push(() => send(event, person, 'REQUEST', event.sequence ?? 0, !!old?.invite));
	}
	for (const old of before.events) {
		if (!old.invite) continue;
		const now = after.events.find(item => item.id === old.id);
		if (now?.invite) continue;
		for (const person of invitees(before, old)) jobs.push(() => send(old, person, 'CANCEL', (old.sequence ?? 0) + 1, false));
	}
	// One at a time, under the mail service's rate limit.
	for (const job of jobs) {
		await job().catch(problem => console.error('Calendar invitation failed', problem));
		await new Promise(resolve => setTimeout(resolve, 550));
	}
}
