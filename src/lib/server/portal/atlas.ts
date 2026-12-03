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
import { NEWS, named, reminders, type Reminder } from '../../portal/atlas.ts';
import type { Person } from '../../portal/model.ts';
import type { Ask } from '../../portal/responsiveness.ts';

export type AtlasRun = {
	sending: boolean;
	/** Reminders due and not sent before, by kind. Each person gets them in one message. */
	due: Record<string, number>;
	/** Messages sent: one per person. */
	sent: number;
	/** Left for another channel, or with no Slack account found. */
	skipped: { otherChannel: number; noSlack: number; failed: number; held: number; later: number };
	/** What would go out, for checking a run before sending is switched on. */
	preview: { to: string; text: string; notes: string[]; buttons: string[] }[];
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

/** The message as plain text: what a notification and a screen reader get, each reminder with its link. */
const message = (person: Person, list: Reminder[], name: (id: string) => string) => {
	const first = person.name.split(' ')[0];
	const line = (reminder: Reminder) => named(`${reminder.text} <${origin()}${reminder.href}|${reminder.action}>`, name);
	return list.length === 1 ? `Hi ${first}. ${line(list[0])}` : `Hi ${first}. A few things from MAIA:\n${list.map(item => `• ${line(item)}`).join('\n')}`;
};

/** The same message as Slack shows it. Each reminder is its sentence across the full width, what is worth knowing
 * beside it in small grey text (a context block), then its buttons in a row. The buttons are links to the portal
 * page that deals with the reminder, so Atlas needs no address of its own for Slack to call. None is coloured:
 * nothing here is urgent enough to shout. `name` writes a person: linked to their Slack account where it is known. */
const blocks = (person: Person, list: Reminder[], name: (id: string) => string) => {
	const first = person.name.split(' ')[0];
	const button = (action: string, href: string) => ({ type: 'button', text: { type: 'plain_text', text: action }, url: `${origin()}${href}` });
	const text = (words: string) => ({ type: 'mrkdwn', text: named(words, name) });
	return [
		...(list.length > 1 ? [{ type: 'section', text: text(`Hi ${first}. A few things from MAIA:`) }] : []),
		...list.flatMap((reminder, index) => [
			...(index ? [{ type: 'divider' }] : []),
			{ type: 'section', text: text(list.length === 1 ? `Hi ${first}. ${reminder.text}` : reminder.text) },
			...(reminder.note ? [{ type: 'context', elements: [text(reminder.note)] }] : []),
			{ type: 'actions', elements: [button(reminder.action, reminder.href), ...(reminder.also ? [button(reminder.also.action, reminder.also.href)] : [])] }
		])
	];
};

/** Whether Atlas can send Slack DMs at all. */
export const canMessage = () => !!token();

/** One Slack DM from Atlas to this person, found in MAIA's Slack by email. False when it was not sent, which includes anyone ATLAS_ONLY holds back. */
export async function directMessage(person: { id: string; email: string }, text: string, blocks?: object[]): Promise<boolean> {
	if (!token() || (only().length && !only().includes(person.id))) return false;
	const found = await slack('users.lookupByEmail', { email: person.email }).catch(() => ({ ok: false }) as { ok: boolean; user?: { id: string } });
	if (!found.ok || !found.user?.id) return false;
	const posted = await slack('chat.postMessage', { channel: found.user.id, text, ...(blocks ? { blocks: JSON.stringify(blocks) } : {}) }).catch(() => ({ ok: false }));
	return !!posted.ok;
}

/** A sign-in code as Slack shows it: one line with the code set apart, the small print beneath, and a button that
 * signs in without it. `text` beside it is what the notification says, so the code can be read from there. */
export const codeBlocks = (code: string, link: string, minutes: number) => [
	{ type: 'section', text: { type: 'mrkdwn', text: `Your MAIA portal sign-in code is \`${code}\`.` } },
	{ type: 'context', elements: [{ type: 'mrkdwn', text: `Works for ${minutes} minutes. If you did not ask for this, you can safely ignore it.` }] },
	{ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Sign in' }, url: link }] }
];

/** What Atlas asked one person over the last 90 days and when each was done, for their own Account page. */
export async function asksOf(personId: string): Promise<Ask[]> {
	const rows = await sql()<{ ask: string; asked_at: Date; answered_at: Date | null; lapsed_at: Date | null }[]>`
		select ask, asked_at, answered_at, lapsed_at from portal.atlas_asks where person_id = ${personId} and asked_at > now() - interval '90 days' order by asked_at`;
	return rows.map(row => ({ ask: row.ask, askedAt: row.asked_at.toISOString(), answeredAt: row.answered_at?.toISOString(), lapsedAt: row.lapsed_at?.toISOString() }));
}

/** How long one run keeps sending, in milliseconds: inside the five minutes its address is allowed (api/atlas). */
const BUDGET = 240_000;

export async function runAtlas({ send }: { send: boolean }): Promise<AtlasRun> {
	const started = Date.now();
	const sending = send && env.ATLAS_SEND === 'true' && !!token();
	const d = await load(sql());
	const already = new Set((await sql()<{ key: string }[]>`select key from portal.atlas_sent`).map(row => row.key));
	const now = new Date();
	const everything = reminders(d, now, person => view(d, person), already);
	const all = everything.filter(reminder => !already.has(reminder.key));
	// Kinds of news this is the first sending run to know: what is already true is recorded, not sent.
	const firstSeen = NEWS.filter(kind => !already.has(`baseline:${kind}`));
	const old = all.filter(reminder => reminder.news && firstSeen.includes(reminder.key.split(':')[0]));
	const quiet = [...old, ...all.filter(reminder => reminder.silent)];
	const due = all.filter(reminder => !quiet.includes(reminder));
	const people = new Map(d.people.map(p => [p.id, p]));
	const plain = (id: string) => people.get(id)?.name ?? 'someone';
	// People named in a message are linked to their Slack accounts, each looked up once a run.
	const slackIds = new Map<string, string | undefined>();
	const slackId = async (id: string) => {
		if (!slackIds.has(id)) {
			const email = people.get(id)?.email;
			const found = email ? await slack('users.lookupByEmail', { email }).catch(() => ({ ok: false }) as { ok: boolean; user?: { id: string } }) : { ok: false as const, user: undefined };
			slackIds.set(id, found.ok ? found.user?.id : undefined);
		}
		return slackIds.get(id);
	};
	const run: AtlasRun = { sending, due: {}, sent: 0, skipped: { otherChannel: 0, noSlack: 0, failed: 0, held: 0, later: 0 }, preview: [] };

	if (sending) {
		for (const reminder of quiet) await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, ${reminder.personId}, 'none') on conflict (key) do nothing`;
		for (const kind of firstSeen) await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${`baseline:${kind}`}, '', 'none') on conflict (key) do nothing`;
	}

	// Responsiveness: something Atlas asked for that is no longer asked has been done, or its time ran out.
	// Switching a kind of reminder off does not close it: what is still asked is worked out with nothing muted.
	if (sending) {
		const loud = { ...d, people: d.people.map(person => ({ ...person, muted: [] })) };
		const asked = new Set(reminders(loud, now, person => view(d, person), already).filter(reminder => reminder.ask).map(reminder => `${reminder.personId} ${reminder.ask}`));
		const open = await sql()<{ person_id: string; ask: string; asked_at: Date; until: Date | null }[]>`
			select person_id, ask, asked_at, until from portal.atlas_asks where answered_at is null and lapsed_at is null`;
		for (const row of open) {
			if (asked.has(`${row.person_id} ${row.ask}`)) continue;
			const lapsed = !!row.until && row.until.getTime() <= now.getTime();
			await sql()`
				update portal.atlas_asks set answered_at = ${lapsed ? null : now}, lapsed_at = ${lapsed ? now : null}
				where person_id = ${row.person_id} and ask = ${row.ask} and asked_at = ${row.asked_at}`;
		}
	}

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
		const text = message(person, list, plain);
		if (!sending) {
			run.preview.push({ to: person.name, text, notes: list.flatMap(item => (item.note ? [named(item.note, plain)] : [])), buttons: list.flatMap(item => [item.action, ...(item.also ? [item.also.action] : [])]) });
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
		const channel = await slackId(person.id);
		if (!channel) {
			run.skipped.noSlack++;
			continue;
		}
		for (const id of list.flatMap(item => [...`${item.text} ${item.note ?? ''}`.matchAll(/@\[([^\]]+)\]/g)].map(match => match[1]))) await slackId(id);
		const linked = (id: string) => (slackIds.get(id) ? `<@${slackIds.get(id)}>` : plain(id));
		const posted = await slack('chat.postMessage', { channel, text, blocks: JSON.stringify(blocks(person, list, linked)), unfurl_links: 'false' }).catch(() => ({ ok: false }));
		if (!posted.ok) {
			run.skipped.failed++;
			continue;
		}
		for (const reminder of list) {
			await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, ${person.id}, 'slack') on conflict (key) do nothing`;
		}
		// What was asked of them, once while it stays open.
		for (const reminder of list.filter(item => item.ask)) {
			await sql()`
				insert into portal.atlas_asks (person_id, ask, until)
				select ${person.id}, ${reminder.ask!}, ${reminder.until ?? null}
				where not exists (select 1 from portal.atlas_asks where person_id = ${person.id} and ask = ${reminder.ask!} and answered_at is null and lapsed_at is null)`;
		}
		run.sent++;
		// Slack allows about one message a second.
		await new Promise(resolve => setTimeout(resolve, 1100));
	}
	return run;
}
