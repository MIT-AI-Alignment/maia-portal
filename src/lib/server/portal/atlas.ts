// Atlas sends the reminders worked out in lib/portal/atlas.ts as Slack direct messages, to people
// whose preferred contact is Slack (or who have not chosen one). People who chose email or text are
// left for the mailer and texting, which are not built yet. Each reminder goes once (portal.atlas_sent).
//
// Needs a Slack app named Atlas with a bot token in ATLAS_SLACK_TOKEN (scopes chat:write, users:read,
// users:read.email). Nothing is sent unless ATLAS_SEND=true: otherwise a run only says what it would send.
// ATLAS_ONLY, a comma-separated list of people's ids, limits sending to them for testing; everyone
// else's reminders stay unsent and due.
import { env } from '$env/dynamic/private';
import { load, sql } from './db.ts';
import { view } from './view.ts';
import { reminders, type Reminder } from '../../portal/atlas.ts';
import type { Person } from '../../portal/model.ts';

export type AtlasRun = {
	sending: boolean;
	/** Reminders due and not sent before, by kind. Each person gets them in one message. */
	due: Record<string, number>;
	/** Messages sent: one per person. */
	sent: number;
	/** Left for another channel, or with no Slack account found. */
	skipped: { otherChannel: number; noSlack: number; failed: number; held: number; later: number };
	/** What would go out, for checking a run before sending is switched on. */
	preview: { to: string; text: string }[];
};

const token = () => env.ATLAS_SLACK_TOKEN || '';
const only = () => (env.ATLAS_ONLY || '').split(',').map(id => id.trim()).filter(Boolean);
const origin = () => (env.PORTAL_ORIGIN || 'https://mitaialignment.org').replace(/\/$/, '');

async function slack(method: string, body: Record<string, string>) {
	const response = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body), signal: AbortSignal.timeout(8000)
	});
	return (await response.json()) as { ok: boolean; error?: string; user?: { id: string } };
}

const message = (person: Person, list: Reminder[]) => {
	const first = person.name.split(' ')[0];
	const line = (reminder: Reminder) => `${reminder.text} <${origin()}${reminder.href}|Open>`;
	return list.length === 1 ? `Hi ${first}. ${line(list[0])}` : `Hi ${first}. A few things from MAIA:\n${list.map(item => `• ${line(item)}`).join('\n')}`;
};

/** Whether Atlas can send Slack DMs at all. */
export const canMessage = () => !!token();

/** One Slack DM from Atlas to this person, found in MAIA's Slack by email. False when it was not sent, which includes anyone ATLAS_ONLY holds back. */
export async function directMessage(person: { id: string; email: string }, text: string): Promise<boolean> {
	if (!token() || (only().length && !only().includes(person.id))) return false;
	const found = await slack('users.lookupByEmail', { email: person.email }).catch(() => ({ ok: false }) as { ok: boolean; user?: { id: string } });
	if (!found.ok || !found.user?.id) return false;
	const posted = await slack('chat.postMessage', { channel: found.user.id, text }).catch(() => ({ ok: false }));
	return !!posted.ok;
}

/** How long one run keeps sending, in milliseconds: inside the five minutes its address is allowed (api/atlas). */
const BUDGET = 240_000;

export async function runAtlas({ send }: { send: boolean }): Promise<AtlasRun> {
	const started = Date.now();
	const sending = send && env.ATLAS_SEND === 'true' && !!token();
	const d = await load(sql());
	const already = new Set((await sql()<{ key: string }[]>`select key from portal.atlas_sent`).map(row => row.key));
	const due = reminders(d, new Date(), person => view(d, person)).filter(reminder => !already.has(reminder.key));
	const people = new Map(d.people.map(p => [p.id, p]));
	const run: AtlasRun = { sending, due: {}, sent: 0, skipped: { otherChannel: 0, noSlack: 0, failed: 0, held: 0, later: 0 }, preview: [] };

	// One message per person per run, listing everything due for them.
	const byPerson = new Map<string, Reminder[]>();
	for (const reminder of due) {
		run.due[reminder.kind] = (run.due[reminder.kind] ?? 0) + 1;
		byPerson.set(reminder.personId, [...(byPerson.get(reminder.personId) ?? []), reminder]);
	}
	for (const [personId, list] of byPerson) {
		const person = people.get(personId);
		if (!person) continue;
		if ((person.contact ?? 'slack') !== 'slack') {
			run.skipped.otherChannel++;
			continue;
		}
		const text = message(person, list);
		if (!sending) {
			run.preview.push({ to: person.name, text });
			continue;
		}
		if (only().length && !only().includes(person.id)) {
			run.skipped.held++;
			continue;
		}
		// Out of time for this run: nothing is recorded as sent, so the next run picks these up.
		if (Date.now() - started > BUDGET) {
			run.skipped.later++;
			continue;
		}
		const found = await slack('users.lookupByEmail', { email: person.email }).catch(() => ({ ok: false }) as { ok: boolean; user?: { id: string } });
		const channel = found.ok ? found.user?.id : undefined;
		if (!channel) {
			run.skipped.noSlack++;
			continue;
		}
		const posted = await slack('chat.postMessage', { channel, text, unfurl_links: 'false' }).catch(() => ({ ok: false }));
		if (!posted.ok) {
			run.skipped.failed++;
			continue;
		}
		for (const reminder of list) {
			await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, ${person.id}, 'slack') on conflict (key) do nothing`;
		}
		run.sent++;
		// Slack allows about one message a second.
		await new Promise(resolve => setTimeout(resolve, 1100));
	}
	return run;
}
