// Atlas sends the reminders worked out in lib/portal/atlas.ts as Slack direct messages and by email, on
// whichever of the two each person leaves checked on their Profile (both, until they uncheck one). Each reminder
// goes once (portal.atlas_sent), on both at the same time. Email (reminderEmail.ts) needs RESEND_API_KEY and
// PORTAL_MAIL_FROM, and goes only to people `reached` lets through: a reminder marked `open` stays on Slack.
//
// Needs a Slack app named Atlas with a bot token in ATLAS_SLACK_TOKEN (scopes chat:write, users:read,
// users:read.email). Nothing is sent unless ATLAS_SEND=true: otherwise a run only says what it would send.
// Reminders wait out the night: nothing is sent between 9 pm and 9 am Eastern (QUIET), and what came due goes
// in the first run of the morning. Sign-in codes are not reminders and go at any hour.
// Once the thing a message asked for is done, Atlas edits the message: "Done." in place of its buttons.
// Each person's Home tab in Slack lists what is waiting on them, redrawn when it changes.
// With ATLAS_SIGNING_SECRET set, and Slack's interactivity pointed at /portal/api/slack, a button that one press
// can settle (I can run it, I'll cover it) does it in Slack: `pressed` makes the change as that person, through the
// same rules as the portal, and puts what happened in the buttons' place. Without it every button opens the portal.
// REMINDERS (gate.ts) turns all of them off at once, except a thank-you (`personal`): one person's words to another, which goes
// to anyone on the roster, on Slack alone, and by itself in its message.
// ATLAS_ALERT, people's ids, are told (once a day) when a run fails.
// PORTAL_ONLY (gate.ts), a comma-separated list of people's ids, limits sending to them for testing. Everyone else's
// reminders are recorded as held, not kept: someone let in later is sent what comes due from then on, not a backlog.
// One reminder goes to a channel and not a person: a project's update that is late (pulseReminders).
// A run comes every ten minutes from the scheduled job, and straight after a change that can make something due
// for someone else (PROMPT in act.ts), so asking for cover reaches people in seconds. Runs can overlap: each
// reminder is claimed in portal.atlas_sent before it is sent, so it goes once.
import { env } from '$env/dynamic/private';
import { load, save, sentKeys, sql, transact } from './db.ts';
import { calendarsFor } from './calendars.ts';
import { view } from './view.ts';
import { perform, Refused } from './act.ts';
import { REMINDERS, postsInChannels, reached, reachedEarly } from './gate.ts';
import { personOfSlack, slackIdOf } from './slackPeople.ts';
import { autoInactive, ids } from '../../portal/actions.ts';
import { GRACE_DAYS, OLD_GRACE_DAYS, SHORTER_GRACE_FROM } from '../../portal/projects.ts';
import { randomToken } from './session.ts';
import { pushTo } from './push.ts';
import { NEWS, named, reminders, type Reminder } from '../../portal/atlas.ts';
import type { Deed } from '../../portal/notices.ts';
import { ASKED_DEEDS } from '../../portal/askAtlas.ts';
import { answered } from '../../portal/execNotes.ts';
import { answeredWords } from '../../portal/atlasVoice.ts';
import { settleNote } from './execNotes.ts';
import { heartAs, showHearts } from './hearts.ts';
import { EXAMPLE_HEART, heartButton, inSlack, turnedOver } from '../../portal/hearts.ts';
import { can, isExample, notifiedBy, type Database, type Person } from '../../portal/model.ts';
import { reminderEmail } from './reminderEmail.ts';
import { hasPulse, latePulse, pulseNow } from '../../portal/pulse.ts';
import { standing } from '../../portal/promptness.ts';

export type AtlasRun = {
	sending: boolean;
	/** Reminders due and not sent before, by kind. Each person gets them in one message. */
	due: Record<string, number>;
	/** Messages sent: one per person, and one per late brief. */
	sent: number;
	/** Email and Slack both unchecked, or no way to reach them on the ones that are checked. */
	skipped: { off: number; noWay: number; failed: number; held: number; later: number; night: number };
	/** What would go out, for checking a run before sending is switched on. */
	preview: { to: string; text: string; notes: string[]; buttons: string[] }[];
};

const token = () => env.ATLAS_SLACK_TOKEN || '';
const origin = () => (env.PORTAL_ORIGIN || 'https://mitaialignment.org').replace(/\/$/, '');
/** A reminder's page as a full address: most are portal paths, a few (the photo folder) are elsewhere. */
const address = (href: string) => (href.startsWith('https://') ? href : `${origin()}${href}`);
/** Whether Slack can tell the portal a button was pressed (api/slack checks each call against this secret). */
const interactive = () => !!env.ATLAS_SIGNING_SECRET;
/** The changes a button in Slack may make. */
const DEEDS: string[] = ['answerSession', 'coverSession', 'setProjectActive', 'respondMeeting', 'registerSection'] satisfies Deed['name'][];

export async function slack(method: string, body: Record<string, string>) {
	const response = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body), signal: AbortSignal.timeout(8000)
	});
	return (await response.json()) as { ok: boolean; error?: string; user?: { id: string; profile?: { email?: string } }; ts?: string; channel?: string };
}

/** The message as plain text: what a notification and a screen reader get, each reminder with its link. */
const message = (person: Person, list: Reminder[], name: (id: string) => string) => {
	const first = person.name.split(' ')[0];
	const line = (reminder: Reminder) => named(`${reminder.text} <${address(reminder.href)}|${reminder.action}>`, name);
	return list.length === 1 ? `${list[0].news ? '' : `Hi ${first}. `}${line(list[0])}` : `Hi ${first}. A few things from MAIA:\n${list.map(item => `• ${line(item)}`).join('\n')}`;
};

/** The same message as Slack shows it. Each reminder is its sentence across the full width, what is worth knowing
 * beside it in small grey text (a context block), then its buttons in a row. The buttons are links to the portal
 * page that deals with the reminder, except where one press can settle it and Slack can reach the portal: that
 * button carries the change to make (`pressed` below). None is coloured: nothing here is urgent enough to shout. `name` writes a person: linked to their Slack account where it is known. */
const blocks = (person: Person, list: Reminder[], name: (id: string) => string, greet = true) => {
	const first = person.name.split(' ')[0];
	const plainText = (words: string) => ({ type: 'plain_text', text: words });
	const button = (action: string, href: string, deed: Deed | undefined, id: string) => deed && interactive()
		? {
			type: 'button', text: plainText(action), action_id: `do:${id}`, value: JSON.stringify({ n: deed.name, a: deed.args, d: deed.done, t: deed.then }),
			...(deed.confirm ? { confirm: { title: plainText(deed.confirm.title), text: plainText(deed.confirm.text), confirm: plainText(deed.confirm.yes), deny: plainText(deed.confirm.no) } } : {})
		}
		: { type: 'button', text: plainText(action), action_id: `open:${id}`, url: address(href) };
	const text = (words: string) => ({ type: 'mrkdwn', text: named(words, name) });
	return [
		...(greet && list.length > 1 ? [{ type: 'section', text: text(`Hi ${first}. A few things from MAIA:`) }] : []),
		...list.flatMap((reminder, index) => [
			...(index ? [{ type: 'divider' }] : []),
			{ type: 'section', text: text(greet && list.length === 1 && !reminder.news ? `Hi ${first}. ${reminder.text}` : reminder.text) },
			...(reminder.note ? [{ type: 'context', elements: [text(reminder.note)] }] : []),
			{ type: 'actions', block_id: `r${index}`, elements: [...(reminder.heart && interactive() ? [heartButton(reminder.heart, reminder.hearts, String(index))] : []), button(reminder.action, reminder.href, reminder.do, `${index}:0`), ...(reminder.also ? [button(reminder.also.action, reminder.also.href, reminder.also.do, `${index}:1`)] : [])] }
		])
	];
};

/** Whether reminders can be emailed at all. */
const mails = () => !!env.RESEND_API_KEY && !!env.PORTAL_MAIL_FROM;

/** The same message by email, to the address they would rather be written to. False when it was not sent. */
async function email(person: Person, list: Reminder[], name: (id: string) => string): Promise<boolean> {
	const to = person.contactEmail || person.email;
	if (!to) return false;
	const response = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
		body: JSON.stringify({ from: env.PORTAL_MAIL_FROM, to, ...reminderEmail({ first: person.name.split(' ')[0], list, name, address, settings: `${origin()}/portal/account/#contact` }) }),
		signal: AbortSignal.timeout(8000)
	}).catch(() => undefined);
	if (!response?.ok) console.error('Reminder email failed', response?.status);
	return !!response?.ok;
}

/** Whether Atlas can send Slack DMs at all. */
export const canMessage = () => !!token();

/** One Slack DM from Atlas to this person, found in MAIA's Slack (slackPeople.ts). False when it was not sent, which includes anyone
 * PORTAL_ONLY holds back (gate.ts). `code` is for a sign-in code alone, which auth/link sends once it knows the person may sign in. */
export async function directMessage(person: { id: string; email: string }, text: string, blocks?: object[], code = false): Promise<boolean> {
	if (!token() || !(code || reached(person.id))) return false;
	const found = await slackIdOf(person.id).catch(() => undefined);
	if (!found) return false;
	const posted = await slack('chat.postMessage', { channel: found, text, ...(blocks ? { blocks: JSON.stringify(blocks) } : {}) }).catch(() => ({ ok: false }));
	return !!posted.ok;
}

/** A sign-in code as Slack shows it: one line with the code set apart, the small print beneath, and a button that
 * signs in without it. `text` beside it is what the notification says, so the code can be read from there. */
export const codeBlocks = (code: string, link: string, minutes: number) => [
	{ type: 'section', text: { type: 'mrkdwn', text: `Your MAIA portal sign-in code is \`${code}\`.` } },
	{ type: 'context', elements: [{ type: 'mrkdwn', text: `Works for ${minutes} minutes. If you did not ask for this, ignore it.` }] },
	{ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Sign in' }, url: link }] }
];

/** What Atlas asked each person over the last 90 days and when each was done, by person id. */
/** The hours reminders are held, Eastern: from 9 in the evening until 9 in the morning. */
const QUIET = { from: 21, until: 9 };
const asleep = (now: Date) => {
	const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }).format(now));
	return hour >= QUIET.from || hour < QUIET.until;
};

/** A short mark that changes when the words do, to tell whether a Home tab needs redrawing. */
const fingerprint = (words: string) => {
	let [a, b] = [5381, 52711];
	for (let i = 0; i < words.length; i++) {
		a = (a * 33) ^ words.charCodeAt(i);
		b = (b * 33) ^ words.charCodeAt(i);
	}
	return `${words.length}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
};

export type Block = { type: string; block_id?: string } & Record<string, unknown>;
/** Edits messages Atlas sent: the buttons of each of these reminders give way to a few small words. */
async function settle(rows: { key: string; slack_channel: string; slack_ts: string; block_id: string }[], words: string) {
	for (const row of rows) {
		const [message] = await sql()<{ text: string; blocks: Block[] }[]>`select text, blocks from portal.atlas_messages where slack_channel = ${row.slack_channel} and slack_ts = ${row.slack_ts}`;
		if (message) {
			const next = message.blocks.map(block => (block.block_id === row.block_id ? { type: 'context', elements: [{ type: 'mrkdwn', text: words }] } : block));
			const edited = await slack('chat.update', { channel: row.slack_channel, ts: row.slack_ts, text: message.text, blocks: JSON.stringify(next) }).catch(() => ({ ok: false }));
			if (edited.ok) await sql()`update portal.atlas_messages set blocks = ${sql().json(next as never)} where slack_channel = ${row.slack_channel} and slack_ts = ${row.slack_ts}`;
		}
		await sql()`update portal.atlas_sent set resolved_at = now() where key = ${row.key}`;
	}
}

/** Tells the people in ATLAS_ALERT that something went wrong, at most once a day. */
export async function alert(words: string) {
	const ids = (env.ATLAS_ALERT || '').split(',').map(id => id.trim()).filter(Boolean);
	if (!ids.length || !token()) return;
	const key = `alert:${new Date().toISOString().slice(0, 10)}`;
	const [first] = await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${key}, '', 'slack') on conflict (key) do nothing returning key`;
	if (!first) return;
	for (const person of await sql()<{ id: string; email: string }[]>`select id, email from portal.people where id in ${sql()(ids)}`) await directMessage(person, words);
}

/** The people a reminder names by id. */
const mentions = (list: Pick<Reminder, 'text' | 'note'>[]) => list.flatMap(item => [...`${item.text} ${item.note ?? ''}`.matchAll(/@\[([^\]]+)\]/g)].map(match => match[1]));
/** People's Slack accounts (slackPeople.ts), each looked up once. `linked` gives the way to write the people a
 * list of reminders names: linked to their Slack account where there is one, by name otherwise. */
function directory(people: Map<string, Person>) {
	const found = new Map<string, string | undefined>();
	const plain = (id: string) => people.get(id)?.name ?? 'someone';
	const slackId = async (id: string) => {
		if (!found.has(id)) {
			found.set(id, people.has(id) ? await slackIdOf(id).catch(() => undefined) : undefined);
		}
		return found.get(id);
	};
	const linked = async (list: Pick<Reminder, 'text' | 'note'>[]) => {
		for (const id of mentions(list)) await slackId(id);
		return (id: string) => (found.get(id) ? `<@${found.get(id)}>` : plain(id));
	};
	return { plain, slackId, linked };
}

/** One person's Home tab in Slack: what is waiting on them now. Redrawn only when it differs from `before`, the
 * mark of what was drawn last. `said` goes above the list: what a press on the tab just did, or why it did
 * nothing. True when it was drawn. */
async function home(person: Person, everything: Reminder[], now: Date, book: ReturnType<typeof directory>, before?: string, user?: string, said: Block[] = []) {
	// News was said once and is not waiting on anyone.
	const list = everything.filter(reminder => reminder.personId === person.id && !reminder.silent && !reminder.news).slice(0, 20);
	const view = (name: (id: string) => string) => ({
		type: 'home',
		blocks: [
			...said,
			{ type: 'header', text: { type: 'plain_text', text: list.length ? 'Waiting on you' : 'Nothing is waiting on you' } },
			...blocks(person, list, name, false),
			{ type: 'divider' },
			{ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Open the portal' }, url: `${origin()}/portal/` }] }
		]
	});
	const mark = fingerprint(JSON.stringify(view(book.plain)));
	if (before === mark) return false;
	const to = user ?? (await book.slackId(person.id));
	if (!to) return false;
	const published = await slack('views.publish', { user_id: to, view: JSON.stringify(view(await book.linked(list))) }).catch((problem: unknown) => ({ ok: false, error: String(problem) }));
	if (!published.ok) console.error('Atlas could not draw a Home tab', published.error);
	if (published.ok) await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${`home:${person.id}`}, ${person.id}, ${mark}) on conflict (key) do update set channel = excluded.channel, sent_at = now()`;
	return !!published.ok;
}

/** Redraws one person's Home tab from the database as it is now, whatever was drawn before. True when it was drawn. */
async function redraw(personId: string, user: string, said: Block[] = []): Promise<boolean> {
	const d = await load(sql());
	const person = d.people.find(p => p.id === personId);
	if (!person) return false;
	const now = new Date();
	const already = await sentKeys();
	const { calendar } = await calendarsFor(fetch, null);
	return home(person, reminders(d, now, one => view(d, one), already, calendar), now, directory(new Map(d.people.map(p => [p.id, p]))), undefined, user, said);
}

/** What Slack sends when a button is pressed (api/slack has checked it came from Slack). */
export type Press = {
	type: string; user?: { id: string }; response_url?: string;
	actions?: { action_id: string; block_id: string; value?: string }[];
	container?: { type: string; channel_id?: string; message_ts?: string };
	message?: { text?: string; blocks?: Block[] };
	/** The Home tab as it stood when the button was pressed. */
	view?: { blocks?: Block[] };
};

/** Whoever wrote a note in #exec-atlas says which person it is about (execNotes.ts). They must still be exec, and
 * PORTAL_ONLY does not hold them back: the channel is only for exec. */
async function notePressed(press: Press, user: string, what: 'is' | 'new' | 'drop', block: string, value: string) {
	const asked = JSON.parse(value) as { note: string; record?: string; u: string };
	const say = async (text: string) => {
		if (press.response_url) await fetch(press.response_url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ response_type: 'ephemeral', replace_original: false, text }), signal: AbortSignal.timeout(8000) }).catch(() => {});
	};
	if (asked.u !== user) return say('Only the person who wrote the note can answer this.');
	const id = await personOfSlack(user);
	const [me] = id ? await sql()<{ role: Person['role'] }[]>`select role from portal.people where id = ${id}` : [];
	if (!me || !can(me.role, 'approvals')) return say('Only exec can do this.');
	const [channel, ts] = [press.container?.channel_id, press.container?.message_ts];
	if (!channel || !ts || !press.message?.blocks) return;
	let after: Block[];
	try {
		after = (await settleNote(what, asked.note, asked.record)) as Block[];
	} catch (problem) {
		console.error('A note could not be settled', problem);
		return say('MAIA People could not be changed just now. Try again in a minute.');
	}
	// The question is the block above its buttons, and both give way to what happened.
	const at = press.message.blocks.findIndex(one => one.block_id === block);
	const next = at < 0 ? [...press.message.blocks, ...after] : [...press.message.blocks.slice(0, Math.max(0, at - 1)), ...after, ...press.message.blocks.slice(at + 1)];
	// A dropped note has no page for its button to open.
	if (what === 'drop' && at > 1 && next[at - 2]?.accessory) next[at - 2] = { ...next[at - 2], accessory: undefined };
	// Atlas's own words come first, and may still say that the question is open.
	let text = press.message.text ?? '';
	const [first] = next as { type?: string; accessory?: object; text?: { text?: string } }[];
	if (at > 1 && first?.type === 'section' && !first.accessory && first.text?.text && !next.some(one => String(one.block_id ?? '').startsWith('note:'))) {
		text = answered(first.text.text, what === 'drop');
		next.splice(0, 1, ...(text ? [{ ...first, text: { ...first.text, text } } as Block] : []));
	}
	const edited = await slack('chat.update', { channel, ts, text: text || (what === 'drop' ? 'Note dropped.' : 'Saved.'), blocks: JSON.stringify(next) });
	if (!edited.ok) console.error('Slack refused a settled note', edited.error);
}

/** Whose Slack account this is. Slack is asked for its address only when the account is not known yet. */
export const whose = async (user: string) => (await personOfSlack(user)) ?? (await personOfSlack(user, (await slack('users.info', { user }).catch(() => ({ ok: false }) as Awaited<ReturnType<typeof slack>>)).user?.profile?.email));

/** The heart under a thank-you, feedback, a brief, a project update or a session (hearts.ts): adds this person's, or takes it back. PORTAL_ONLY does not hold it
 * back, as it does not hold back the feedback itself. */
async function heartPressed(press: Press, user: string, on: string) {
	const say = async (text: string) => {
		if (press.response_url) await fetch(press.response_url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ response_type: 'ephemeral', replace_original: false, text }), signal: AbortSignal.timeout(8000) }).catch(() => {});
	};
	const [channel, ts] = [press.container?.channel_id, press.container?.message_ts];
	if (on === EXAMPLE_HEART) {
		if (!channel || !ts || !press.message?.blocks) return;
		const edited = await slack('chat.update', { channel, ts, text: press.message.text ?? '', blocks: JSON.stringify(turnedOver(press.message.blocks)) });
		if (!edited.ok) console.error('Atlas could not turn over the example heart', edited.error);
		return;
	}
	const me = await whose(user);
	if (!me || isExample(me)) return say('Atlas could not find you in the MAIA portal.');
	try {
		const { changed, hearted } = await heartAs(me, on);
		if (!changed) return say('That did not work. Try it in the portal.');
		// In a channel the button only shows how many there are.
		if (!on.startsWith('thanks:') && !hearted) await say('You took back your heart.');
	} catch (problem) {
		if (!(problem instanceof Refused)) console.error('Atlas could not add a heart', problem);
		return say(problem instanceof Refused && problem.status === 409 ? problem.message : 'That did not work. Try it in the portal.');
	}
	await showHearts(on, channel && ts && press.message?.blocks ? { channel, ts, text: press.message.text ?? '', blocks: press.message.blocks } : undefined);
}

/** A button was pressed in Slack. Where it carries a change, the change is made as the person who pressed it,
 * through the same rules as the portal; the message then says what happened in the buttons' place. On the Home
 * tab, which has no message to edit or answer, the tab is redrawn at once with what happened at the top. A change
 * the portal refuses is said to them alone. */
export async function pressed(press: Press) {
	const action = press.actions?.[0];
	if (press.type === 'block_actions' && press.user && action?.value && /^note:(is|new|drop)\b/.test(action.action_id)) return notePressed(press, press.user.id, action.action_id.split(':')[1] as 'is' | 'new' | 'drop', action.block_id, action.value);
	if (press.type === 'block_actions' && press.user && action?.action_id.startsWith('heart:') && inSlack(action.value)) return heartPressed(press, press.user.id, action.value);
	if (press.type !== 'block_actions' || !press.user || !/^(do|ask|drop):/.test(action?.action_id ?? '') || !action?.value) return;
	// `u` is set on a change someone asked Atlas for (ask.ts): the Slack account of whoever asked, the only one who may
	// confirm it, since in a channel everyone sees the button.
	const deed = JSON.parse(action.value) as { n: string; a: unknown[]; d: string; t?: Deed['then']; u?: string; m?: string };
	const asked = action.action_id.startsWith('ask:');
	const dropped = action.action_id.startsWith('drop:');
	if (!dropped && (!(asked ? ASKED_DEEDS as readonly string[] : DEEDS).includes(deed.n) || !Array.isArray(deed.a))) return;
	const onHome = press.container?.type === 'view';
	const user = press.user.id;
	const small = (text: string): Block => ({ type: 'context', elements: [{ type: 'mrkdwn', text }] });
	const say = async (text: string) => {
		// The Home tab gives no address to answer at, so the words go on the tab itself.
		if (onHome) {
			await saving;
			if (me && !isExample(me.id) && reached(me.id)) await redraw(me.id, user, [small(text)]);
			else await slack('views.publish', { user_id: user, view: JSON.stringify({ type: 'home', blocks: [small(text)] }) });
			return;
		}
		if (press.response_url) await fetch(press.response_url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ response_type: 'ephemeral', replace_original: false, text }), signal: AbortSignal.timeout(8000) }).catch(() => {});
	};
	// Something changes on the tab at once: the pressed buttons give way to "Saving…" until it is redrawn below.
	const saving = onHome && press.view?.blocks
		? slack('views.publish', { user_id: user, view: JSON.stringify({ type: 'home', blocks: press.view.blocks.map(block => (block.block_id === action.block_id ? small('Saving…') : block)) }) }).catch(() => undefined)
		: undefined;
	const mine = await whose(user);
	const me = mine ? { id: mine } : undefined;
	if (!me || isExample(me.id)) return say('Atlas could not find you in the MAIA portal.');
	if ((asked || dropped) && deed.u !== user) return say('Only the person who asked for this can answer it.');
	// While Atlas is limited to a few people for testing, so is what its buttons do, apart from a change someone asked it
	// for, which only a person it answers can have (ask.ts).
	if (!asked && !dropped && !reached(me.id)) return say('Atlas is not switched on for you yet.');
	// The tab no longer shows what was drawn last, so if drawing it fails below, the next run draws it.
	if (onHome) await sql()`update portal.atlas_sent set channel = '' where key = ${`home:${me.id}`}`;
	let words = deed.d;
	if (!dropped) try {
		const { changed } = await perform(me.id, deed.n, deed.a, randomToken(4));
		if (!changed) words = 'Nothing needed changing.';
	} catch (problem) {
		if (!(problem instanceof Refused)) console.error('Atlas could not make a change', deed.n, problem);
		return say(problem instanceof Refused && problem.status === 409 ? problem.message : 'That did not work. Try it in the portal.');
	}
	const after: Block[] = [
		small(words),
		...(deed.t ? [{ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: deed.t.action }, url: `${origin()}${deed.t.href}` }] }] : [])
	];
	const [channel, ts] = [press.container?.channel_id, press.container?.message_ts];
	// A change asked for in a message (`m`) is done: a green check on it takes the place of the eyes (ask.ts).
	if (asked && deed.m && channel) {
		await slack('reactions.add', { channel, timestamp: deed.m, name: 'white_check_mark' }).catch(() => undefined);
		await slack('reactions.remove', { channel, timestamp: deed.m, name: 'eyes' }).catch(() => undefined);
	}
	if (press.container?.type === 'message' && channel && ts && press.message?.blocks) {
		// With no change left to confirm, the words that asked for it go too.
		const over = (asked || dropped) && !press.message.blocks.some(block => block.block_id !== action.block_id && /^asked/.test(String(block.block_id ?? '')));
		const lead = press.message.text ?? '';
		const text = over ? answeredWords(lead) || words : lead;
		const next = press.message.blocks.flatMap((block, i) => {
			if (block.block_id === action.block_id) return after;
			const said = (block.text as { text?: string } | undefined)?.text;
			if (!over || i || block.type !== 'section' || !said) return [block];
			const left = answeredWords(said);
			return left ? [{ ...block, text: { type: 'mrkdwn', text: left } }] : [];
		});
		const edited = await slack('chat.update', { channel, ts, text, blocks: JSON.stringify(next) }).catch(() => ({ ok: false }));
		if (dropped) return;
		if (edited.ok) await sql()`update portal.atlas_messages set blocks = ${sql().json(next as never)} where slack_channel = ${channel} and slack_ts = ${ts}`;
		// Later runs leave this message alone from here, and what was asked is answered now.
		const [sent] = await sql()<{ ask: string | null }[]>`
			update portal.atlas_sent set resolved_at = now() where slack_channel = ${channel} and slack_ts = ${ts} and block_id = ${action.block_id} returning ask`;
		if (sent?.ask) {
			await sql()`update portal.atlas_asks set answered_at = now() where person_id = ${me.id} and ask = ${sent.ask} and answered_at is null and lapsed_at is null`;
			// The same thing asked in earlier messages (a weekly nudge) is done there too.
			await settle(await sql()`
				select key, slack_channel, slack_ts, block_id from portal.atlas_sent
				where person_id = ${me.id} and ask = ${sent.ask} and resolved_at is null and slack_ts is not null`, 'Done.');
		}
	}
	// Slack is done with "Saving…" first, so it cannot land on top of the finished tab.
	await saving;
	const drawn = await redraw(me.id, user, onHome ? after : []).catch(problem => (console.error('Atlas could not redraw a Home tab', problem), false));
	// What the change makes due for other people goes now (someone took the session: whoever asked hears). This
	// person's Home tab was just drawn, and keeps saying what happened until the next run.
	await runAtlas({ send: true, drawn: drawn ? me.id : undefined });
}

/** People Atlas reminded to log activity at least GRACE_DAYS ago who have still logged nothing are marked inactive
 * on that project (autoInactive); the next run tells them. What was asked of them is closed as out of time.
 * A reminder sent before SHORTER_GRACE_FROM said ten more days, so it gets OLD_GRACE_DAYS. */
export async function markQuiet() {
	// They could not be told.
	if (!REMINDERS) return;
	const rows = await sql()<{ person_id: string; ask: string }[]>`
		select person_id, ask from portal.atlas_asks
		where ask like 'log:%' and answered_at is null and lapsed_at is null and asked_at < now() - make_interval(days => case when asked_at < ${SHORTER_GRACE_FROM}::timestamptz then ${OLD_GRACE_DAYS}::int else ${GRACE_DAYS}::int end)`;
	if (!rows.length) return;
	const marked = await transact(async (tx, d) => {
		const next = autoInactive(d, ids(`q${randomToken(6)}`), new Set(rows.map(row => `${row.person_id} ${row.ask.slice(4)}`)));
		if (!next) return [];
		await save(tx, d, next);
		return rows.filter(row => next.projects.find(p => p.id === row.ask.slice(4))?.inactiveIds.includes(row.person_id));
	});
	for (const row of marked) await sql()`update portal.atlas_asks set lapsed_at = now() where person_id = ${row.person_id} and ask = ${row.ask} and answered_at is null and lapsed_at is null`;
}

/** A project's update that is late (pulse.ts), said once in the project's own Slack channel. When it is written, "Written." takes the
 * button's place. While PORTAL_ONLY is set these are recorded as held, like everyone else's reminders. A project with no
 * channel is left out: Checks lists those. */
async function pulseReminders(d: Database, now: Date, already: ReadonlySet<string>, sending: boolean, night: boolean, book: ReturnType<typeof directory>, run: AtlasRun) {
	const late = d.projects.flatMap(project => {
		const reminder = isExample(project.id) ? undefined : latePulse(project, now);
		return reminder ? [{ project, reminder }] : [];
	});
	if (sending) {
		const still = new Set(late.map(({ reminder }) => reminder.key));
		const sent = await sql()<{ key: string; slack_channel: string; slack_ts: string; block_id: string }[]>`
			select key, slack_channel, slack_ts, block_id from portal.atlas_sent where key like 'pulse:%' and resolved_at is null and slack_ts is not null`;
		for (const row of sent.filter(row => !still.has(row.key))) {
			const [, id, due] = row.key.split(':');
			await settle([row], d.projects.find(p => p.id === id)?.pulse?.some(item => item.due === due) ? 'Written.' : 'No longer needed.');
		}
	}
	for (const { project, reminder } of late) {
		const channel = project.facts?.slackId;
		if (already.has(reminder.key) || !channel) continue;
		run.due.pulse = (run.due.pulse ?? 0) + 1;
		if (!sending) {
			run.preview.push({ to: `#${project.facts?.slack ?? channel}`, text: named(reminder.text, book.plain), notes: [], buttons: [reminder.action] });
			continue;
		}
		if (!REMINDERS || !postsInChannels()) {
			await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, '', 'held') on conflict (key) do nothing`;
			run.skipped.held++;
			continue;
		}
		if (night) {
			run.skipped.night++;
			continue;
		}
		const [claimed] = await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, '', 'slack') on conflict (key) do nothing returning key`;
		if (!claimed) continue;
		const text = named(reminder.text, await book.linked([reminder]));
		const drawn = [
			{ type: 'section', text: { type: 'mrkdwn', text } },
			{ type: 'actions', block_id: 'r0', elements: [{ type: 'button', text: { type: 'plain_text', text: reminder.action }, action_id: 'open:0:0', url: address(reminder.href) }] }
		];
		const posted: Awaited<ReturnType<typeof slack>> = await slack('chat.postMessage', { channel, text, blocks: JSON.stringify(drawn), unfurl_links: 'false' }).catch((problem: unknown) => ({ ok: false, error: String(problem) }));
		if (!posted.ok || !posted.ts) {
			// Not sent: the claim is given up, so the next run tries again.
			await sql()`delete from portal.atlas_sent where key = ${reminder.key} and slack_ts is null`;
			run.skipped.failed++;
			console.error('Atlas could not post a late status', project.id, posted.error);
			await alert(`Atlas could not post in #${project.facts?.slack ?? channel} that the brief for ${project.name} is late (${posted.error ?? 'no answer'}).`);
			continue;
		}
		const place = posted.channel ?? channel;
		await sql()`insert into portal.atlas_messages (slack_channel, slack_ts, text, blocks) values (${place}, ${posted.ts}, ${text}, ${sql().json(drawn as never)}) on conflict do nothing`;
		await sql()`update portal.atlas_sent set slack_channel = ${place}, slack_ts = ${posted.ts}, block_id = 'r0' where key = ${reminder.key}`;
		run.sent++;
		await new Promise(resolve => setTimeout(resolve, 1100));
	}
}

/** How long one run keeps sending, in milliseconds: inside the five minutes its address is allowed (api/atlas). */
const BUDGET = 240_000;

export async function runAtlas({ send, drawn }: { send: boolean; drawn?: string }): Promise<AtlasRun> {
	const started = Date.now();
	const sending = send && env.ATLAS_SEND === 'true' && !!token();
	const d = await load(sql());
	const already = await sentKeys();
	const now = new Date();
	const { calendar } = await calendarsFor(fetch, null);
	const everything = reminders(d, now, person => view(d, person), already, calendar);
	const all = everything.filter(reminder => !already.has(reminder.key));
	// Kinds of news this is the first sending run to know: what is already true is recorded, not sent.
	const firstSeen = NEWS.filter(kind => !already.has(`baseline:${kind}`));
	const old = all.filter(reminder => reminder.news && firstSeen.includes(reminder.key.split(':')[0]));
	const quiet = [...old, ...all.filter(reminder => reminder.silent)];
	const due = all.filter(reminder => !quiet.includes(reminder));
	const people = new Map(d.people.map(p => [p.id, p]));
	// People named in a message are linked to their Slack accounts, each looked up once a run.
	const book = directory(people);
	const { plain, slackId } = book;
	const run: AtlasRun = { sending, due: {}, sent: 0, skipped: { off: 0, noWay: 0, failed: 0, held: 0, later: 0, night: 0 }, preview: [] };
	const night = asleep(now);

	if (sending) {
		for (const reminder of quiet) await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, ${reminder.personId}, 'none') on conflict (key) do nothing`;
		for (const kind of firstSeen) await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${`baseline:${kind}`}, '', 'none') on conflict (key) do nothing`;
	}

	// Promptness: something Atlas asked for that is no longer asked has been done, or its time ran out.
	if (sending) {
		const asked = new Set(everything.filter(reminder => reminder.ask).map(reminder => `${reminder.personId} ${reminder.ask}`));
		const open = await sql()<{ person_id: string; ask: string; until: Date | null }[]>`
			select person_id, ask, until from portal.atlas_asks where answered_at is null and lapsed_at is null`;
		for (const row of open) {
			const stands = standing(d, row.person_id, row.ask);
			if (stands ? stands.state === 'open' : asked.has(`${row.person_id} ${row.ask}`)) continue;
			const lapsed = stands ? stands.state === 'gone' : !!row.until && row.until.getTime() <= now.getTime();
			const done = stands?.state === 'done' && stands.at ? new Date(stands.at) : now;
			// Only one can be open at a time, so it is not told apart by when it was asked (the database keeps that finer than a Date).
			await sql()`
				update portal.atlas_asks set answered_at = ${lapsed ? null : done}, lapsed_at = ${lapsed ? now : null}
				where person_id = ${row.person_id} and ask = ${row.ask} and answered_at is null and lapsed_at is null`;
			await settle(await sql()`
				select key, slack_channel, slack_ts, block_id from portal.atlas_sent
				where person_id = ${row.person_id} and ask = ${row.ask} and resolved_at is null and slack_ts is not null`, lapsed ? 'This has passed.' : 'Done.');
		}
		// A request for cover that is no longer asked: someone took the session, or it was withdrawn.
		const still = new Set(everything.map(reminder => reminder.key));
		const covers = await sql()<{ key: string; slack_channel: string; slack_ts: string; block_id: string }[]>`
			select key, slack_channel, slack_ts, block_id from portal.atlas_sent where key like 'cover:%' and resolved_at is null and slack_ts is not null`;
		await settle(covers.filter(row => !still.has(row.key)), 'This session no longer needs cover.');
	}

	// Each lead owes the Biweekly Brief from the day it opens. It is on Home and Events, so no message goes out for it.
	if (sending && REMINDERS) for (const project of d.projects) {
		if (isExample(project.id) || !hasPulse(project)) continue;
		const { due, open, late } = pulseNow(project, now);
		if (!open || late) continue;
		for (const id of project.leadIds.filter(id => !project.inactiveIds.includes(id) && !isExample(id) && reached(id))) await sql()`
			insert into portal.atlas_asks (person_id, ask) select ${id}, ${`brief:${project.id}:${due}`}
			where not exists (select 1 from portal.atlas_asks where person_id = ${id} and ask = ${`brief:${project.id}:${due}`})`;
	}

	await pulseReminders(d, now, already, sending, night, book, run);

	// One message per person per run, listing everything due for them, after one for each thank-you.
	const byPerson = new Map<string, Reminder[]>();
	const personal = due.filter(reminder => reminder.personal);
	for (const reminder of due) {
		run.due[reminder.kind] = (run.due[reminder.kind] ?? 0) + 1;
		if (!reminder.personal) byPerson.set(reminder.personId, [...(byPerson.get(reminder.personId) ?? []), reminder]);
	}
	for (const [personId, list] of [...personal.map(reminder => [reminder.personId, [reminder]] as [string, Reminder[]]), ...byPerson]) {
		const person = people.get(personId);
		if (!person) continue;
		const words = !!list[0].personal;
		const [onSlack, byEmail] = [notifiedBy(person, 'slack'), !words && notifiedBy(person, 'email')];
		if (!onSlack && !byEmail) {
			// Recorded, not kept: checking one again later does not bring a backlog.
			if (sending) for (const reminder of list) await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, ${person.id}, 'off') on conflict (key) do nothing`;
			run.skipped.off++;
			continue;
		}
		if (!sending) {
			run.preview.push({ to: person.name, text: message(person, list, plain), notes: list.flatMap(item => (item.note ? [named(item.note, plain)] : [])), buttons: list.flatMap(item => [item.action, ...(item.also ? [item.also.action] : [])]) });
			continue;
		}
		if (!words && (!REMINDERS || !reached(person.id))) {
			// Held back while reminders are off, and while the portal is tried out, except what is marked `open`, for the people in PORTAL_SIGNIN.
			const open = REMINDERS && reachedEarly(person.id) ? list.filter(reminder => reminder.open) : [];
			for (const reminder of list.filter(item => !open.includes(item))) await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, ${person.id}, 'held') on conflict (key) do nothing`;
			if (!open.length) {
				run.skipped.held++;
				continue;
			}
			list.splice(0, list.length, ...open);
		}
		// Night: nothing is recorded as sent, so the first run of the morning sends it.
		// This one night, thank-yous from before it are let through (David, 24 Dec). To be taken out once they are sent.
		const tonight = words && now.getTime() < Date.parse('2026-12-24T14:00:00Z') && d.thanks.some(item => `thanks:${item.id}` === list[0].key && Date.parse(item.at) < Date.parse('2026-12-24T05:30:00Z'));
		if (night && !tonight) {
			run.skipped.night++;
			continue;
		}
		// Out of time for this run: nothing is recorded as sent, so the next run picks these up.
		if (Date.now() - started > BUDGET) {
			run.skipped.later++;
			continue;
		}
		const channel = onSlack ? await slackId(person.id) : undefined;
		const mailed = byEmail && mails() && reached(person.id);
		if (!channel && !mailed) {
			run.skipped.noWay++;
			continue;
		}
		// Each reminder is claimed before it is sent, so two runs at once cannot both send it.
		const mine: Reminder[] = [];
		for (const reminder of list) {
			const [claimed] = await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${reminder.key}, ${person.id}, ${channel ? 'slack' : 'email'}) on conflict (key) do nothing returning key`;
			if (claimed) mine.push(reminder);
		}
		if (!mine.length) continue;
		list.splice(0, list.length, ...mine);
		const text = message(person, list, plain);
		const drawn = channel ? blocks(person, list, await book.linked(list)) : [];
		const posted: Awaited<ReturnType<typeof slack>> = channel ? await slack('chat.postMessage', { channel, text, blocks: JSON.stringify(drawn), unfurl_links: 'false' }).catch(() => ({ ok: false })) : { ok: false };
		const emailed = mailed && (await email(person, list, plain));
		if (!posted.ok && !emailed) {
			// Not sent: the claim is given up, so the next run tries again.
			await sql()`delete from portal.atlas_sent where key in ${sql()(list.map(item => item.key))} and slack_ts is null`;
			run.skipped.failed++;
			continue;
		}
		// Where it went, so the message can be edited once the thing is done.
		const [place, ts] = [posted.channel ?? null, posted.ts ?? null];
		if (place && ts) await sql()`insert into portal.atlas_messages (slack_channel, slack_ts, text, blocks) values (${place}, ${ts}, ${text}, ${sql().json(drawn as never)}) on conflict do nothing`;
		for (const [index, reminder] of list.entries()) {
			await sql()`update portal.atlas_sent set slack_channel = ${place}, slack_ts = ${ts}, block_id = ${`r${index}`}, ask = ${reminder.ask ?? null} where key = ${reminder.key}`;
		}
		// What was asked of them, once while it stays open.
		for (const { ask, until } of list.flatMap(item => [...(item.ask ? [{ ask: item.ask, until: item.until }] : []), ...(item.asks ?? []).map(ask => ({ ask, until: undefined }))])) {
			await sql()`
				insert into portal.atlas_asks (person_id, ask, until)
				select ${person.id}, ${ask}, ${until ?? null}
				where not exists (select 1 from portal.atlas_asks where person_id = ${person.id} and ask = ${ask} and answered_at is null and lapsed_at is null)`;
		}
		run.sent++;
		// The same news on their phone, where they have the MAIA app (push.ts); nothing happens without it.
		const first = named(list[0].text, plain).replace(/[*_~`]/g, '');
		if (!words) await pushTo(person.id, { title: list.length === 1 ? 'MAIA' : `MAIA: ${list.length} things for you`, body: first, href: list[0].href.startsWith('/') ? list[0].href : '/portal/' }).catch(() => 0);
		// Slack allows about one message a second.
		await new Promise(resolve => setTimeout(resolve, 1100));
	}
	// Each person's Home tab in Slack: what is waiting on them now, redrawn only when it has changed.
	// Messages can take minutes to send, so what is waiting is worked out again first: a tab drawn from the copy this
	// run began with would bring back what someone has done since. A tab another run or a press drew after the
	// fresh copy was read is left as it is.
	if (sending) {
		const [{ read }] = await sql()<{ read: Date }[]>`select now() as read`;
		const fresh = await load(sql());
		const at = new Date();
		const waiting = reminders(fresh, at, person => view(fresh, person), already, calendar);
		for (const person of fresh.people) {
			if (person.id === drawn) continue;
			if (isExample(person.id) || !notifiedBy(person, 'slack') || !reached(person.id)) continue;
			if (Date.now() - started > BUDGET) break;
			const [last] = await sql()<{ channel: string; sent_at: Date }[]>`select channel, sent_at from portal.atlas_sent where key = ${`home:${person.id}`}`;
			if (last && last.sent_at > read) continue;
			if (!(await home(person, waiting, at, book, last?.channel))) continue;
			await new Promise(resolve => setTimeout(resolve, 1100));
		}
	}
	return run;
}
