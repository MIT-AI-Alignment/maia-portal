// Atlas answers questions in Slack: a direct message to it, or a message that mentions it in a channel. Slack's
// Events API brings the message to /portal/api/slack, which answers Slack at once and leaves the work to `answer`.
// The answer comes from Claude (the Anthropic API, ANTHROPIC_API_KEY), told only two things: the handbook's four
// public Google Docs (BOOKS in handbook.ts, read as plain text and kept for an hour) and what the portal would show
// the person asking (view.ts), so nobody learns through Atlas what the portal would not show them. In a channel it
// is told not to repeat what is only the asker's. When neither says, it says so and points to exec@.
// Needs, on top of Atlas's reminder scopes: app_mentions:read, im:history, channels:history and groups:history (to
// read the thread being answered), and the events app_mention and message.im. PORTAL_ONLY limits who it answers.
import Anthropic from '@anthropic-ai/sdk';
import { env } from '$env/dynamic/private';
import { load, sql } from './db.ts';
import { view } from './view.ts';
import { reached } from './gate.ts';
import { personOfSlack } from './slackPeople.ts';
import { BOOKS, docUrl } from '../../portal/handbook.ts';
import { notices } from '../../portal/notices.ts';
import { isExample, type Database, type Person } from '../../portal/model.ts';

const MODEL = 'claude-opus-5-6';
const EXEC = 'exec@mitaialignment.org';
const origin = () => (env.PORTAL_ORIGIN || 'https://mitaialignment.org').replace(/\/$/, '');

/** Whether Atlas can answer at all: it needs both its Slack token and an Anthropic key. */
export const answers = () => !!env.ATLAS_SLACK_TOKEN && !!env.ANTHROPIC_API_KEY;

/** What Slack sends for a message Atlas should answer (api/slack has checked it came from Slack). */
export type SlackEvent = {
	type: string; subtype?: string; user?: string; bot_id?: string; text?: string;
	channel: string; channel_type?: string; ts: string; thread_ts?: string;
};

type SlackAnswer = { ok: boolean; error?: string; messages?: { user?: string; bot_id?: string; text?: string; ts: string }[]; user?: { profile?: { email?: string } }; user_id?: string };

async function slack(method: string, body: Record<string, string>): Promise<SlackAnswer> {
	const response = await fetch(`https://slack.com/api/${method}`, {
		method: 'POST', headers: { authorization: `Bearer ${env.ATLAS_SLACK_TOKEN}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams(body), signal: AbortSignal.timeout(8000)
	});
	return (await response.json()) as SlackAnswer;
}

let me: string | undefined;
/** Atlas's own Slack user id, so its messages read as its own in a thread and a mention of it can be taken out. */
async function self() {
	me ??= (await slack('auth.test', {}).catch(() => ({ ok: false }) as SlackAnswer)).user_id;
	return me;
}

const HOUR = 60 * 60 * 1000;
let books: { at: number; text: string } | undefined;

/** The handbook as plain text, each document under its title and link. A document that cannot be read is left out. */
async function handbook(): Promise<string> {
	if (books && Date.now() - books.at < HOUR) return books.text;
	const parts = await Promise.all(BOOKS.map(async book => {
		const response = await fetch(`https://docs.google.com/document/d/${book.doc}/export?format=txt`, { signal: AbortSignal.timeout(10000) }).catch(() => undefined);
		if (!response?.ok) return '';
		return `<document title="${book.title}" link="${docUrl(book.doc)}">\n${(await response.text()).trim()}\n</document>`;
	}));
	const text = parts.filter(Boolean).join('\n\n');
	if (text) books = { at: Date.now(), text };
	return text;
}

const day = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** What the portal shows this person, as short lines: who they are, their projects, cohort, what is coming up
 * and what is waiting on them. Only from their own view, so it holds nothing the portal would not show them. */
function portalFacts(all: Database, person: Person, now = new Date()): string {
	const d = view(all, person);
	const name = (id: string) => d.people.find(p => p.id === id)?.name ?? 'someone';
	const lines: string[] = [];
	lines.push(`Asker: ${person.name}, ${person.role}${person.active === false ? ' (not active)' : ''}${person.titles?.length ? `, titles: ${person.titles.join(', ')}` : ''}.`);
	const cohort = person.cohortId ? d.cohorts.find(c => c.id === person.cohortId) : undefined;
	if (cohort) lines.push(`Their AISF cohort meets ${WEEKDAYS[cohort.day]}s at ${cohort.time} Eastern in ${cohort.room}, run by ${cohort.facilitatorIds.map(name).join(' and ')}.`);
	const runs = d.cohorts.filter(c => c.facilitatorIds.includes(person.id));
	for (const c of runs) lines.push(`They facilitate the cohort meeting ${WEEKDAYS[c.day]}s at ${c.time} in ${c.room}.`);
	const projects = d.projects.filter(p => p.status === 'active');
	const mine = projects.filter(p => p.leadIds.includes(person.id) || p.contributorIds.includes(person.id));
	for (const p of mine) {
		const channel = p.facts?.slack ? `, Slack #${p.facts.slack}` : '';
		lines.push(`On project "${p.name}" as ${p.leadIds.includes(person.id) ? 'a lead' : 'a contributor'} (leads: ${p.leadIds.map(name).join(', ') || 'none'}${channel}): ${origin()}/portal/projects/${p.id}/`);
	}
	const others = projects.filter(p => !mine.includes(p) && !p.tool);
	if (others.length) lines.push(`Other projects they can see and ask to join: ${others.map(p => `"${p.name}" (leads: ${p.leadIds.map(name).join(', ') || 'none'}) ${origin()}/portal/projects/${p.id}/`).join('; ')}.`);
	const soon = new Date(now.getTime() + 30 * 24 * HOUR);
	const events = d.events.filter(e => new Date(e.start) >= now && new Date(e.start) <= soon).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 15);
	for (const e of events) lines.push(`Event: ${e.title}, ${day(e.start)} Eastern${e.location ? `, ${e.location}` : ''}${e.url ? `, RSVP ${e.url}` : ''}.`);
	for (const notice of notices(d, person, now).slice(0, 10)) lines.push(`Waiting on them: ${notice.text} (${notice.action}: ${origin()}${notice.href})`);
	return lines.join('\n');
}

const SYSTEM = (handbookText: string) => `You are Atlas, the Slack assistant of MIT AI Alignment (MAIA), a student group at MIT. People ask you about how MAIA works: programs, events, the office, reimbursements, roles, projects and the member portal.

Answer from the handbook below and from the portal facts given with each question. Do not make things up. If neither covers the question, say plainly that you don't know and that they can email ${EXEC} or ask in #general. Link the handbook document or portal page your answer comes from. The portal is at ${origin()}/portal/.

Write for Slack: short, plain and friendly, a few sentences at most unless the question needs steps. Use Slack formatting: *bold*, bullet lines starting with "•", links as <https://example.org|link text>. No headings and no tables.

The handbook:

${handbookText || '(The handbook could not be read just now. Say so if a question needs it.)'}`;

/** The question and the thread before it, as the conversation Claude reads: Atlas's own messages as its turns. */
async function conversation(event: SlackEvent, atlas: string | undefined): Promise<Anthropic.MessageParam[]> {
	const clean = (text = '') => text.replace(new RegExp(`<@${atlas}>`, 'g'), 'Atlas').trim();
	let earlier: SlackAnswer['messages'] = [];
	if (event.thread_ts) earlier = (await slack('conversations.replies', { channel: event.channel, ts: event.thread_ts, limit: '20' }).catch(() => ({ ok: false }) as SlackAnswer)).messages ?? [];
	else if (event.channel_type === 'im') earlier = ((await slack('conversations.history', { channel: event.channel, latest: event.ts, limit: '8' }).catch(() => ({ ok: false }) as SlackAnswer)).messages ?? []).reverse();
	const messages: Anthropic.MessageParam[] = [];
	for (const one of earlier.filter(m => m.ts !== event.ts && m.text)) {
		const role = one.bot_id || one.user === atlas ? 'assistant' : 'user';
		const last = messages[messages.length - 1];
		if (!messages.length && role === 'assistant') continue;
		if (last?.role === role) last.content = `${last.content}\n\n${clean(one.text)}`;
		else messages.push({ role, content: clean(one.text) });
	}
	const last = messages[messages.length - 1];
	if (last?.role === 'user') last.content = `${last.content}\n\n${clean(event.text)}`;
	else messages.push({ role: 'user', content: clean(event.text) });
	return messages;
}

/** Answers one message in Slack, in its thread (a DM's reply stays in the DM). */
export async function answer(event: SlackEvent) {
	if (!answers() || !event.user || event.bot_id || event.subtype || !event.text) return;
	const atlas = await self();
	if (event.user === atlas) return;
	const thread = event.channel_type === 'im' ? event.thread_ts : event.thread_ts ?? event.ts;
	const reply = (text: string) => slack('chat.postMessage', { channel: event.channel, text, ...(thread ? { thread_ts: thread } : {}), unfurl_links: 'false' });

	const info = await slack('users.info', { user: event.user }).catch(() => ({ ok: false }) as SlackAnswer);
	const id = await personOfSlack(event.user, info.user?.profile?.email).catch(() => undefined);
	if (id && !reached(id)) return;
	if (!id && env.PORTAL_ONLY) return;
	let facts = 'The asker is not in the MAIA portal, so there are no portal facts about them. Answer from the handbook.';
	if (id && !isExample(id)) {
		const all = await load(sql());
		const person = all.people.find(p => p.id === id);
		if (person) facts = portalFacts(all, person);
	}
	const where = event.channel_type === 'im'
		? 'This is a direct message, seen only by the asker.'
		: 'This is a public reply in a Slack channel that others can read. Do not repeat anything personal about the asker (what is waiting on them, their cohort, their projects) unless the question asks for it.';

	const messages = await conversation(event, atlas);
	const lastTurn = messages[messages.length - 1];
	lastTurn.content = `<portal_facts>\n${facts}\n</portal_facts>\n${where}\n\n${lastTurn.content}`;

	try {
		const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
		const response = await client.messages.create({
			model: MODEL,
			max_tokens: 4000,
			output_config: { effort: 'low' },
			system: [{ type: 'text', text: SYSTEM(await handbook()), cache_control: { type: 'ephemeral', ttl: '1h' } }],
			messages
		});
		const text = response.content.flatMap(block => (block.type === 'text' ? [block.text] : [])).join('\n').trim();
		if (response.stop_reason === 'refusal' || !text) await reply(`I can't help with that one. You can email ${EXEC}.`);
		else await reply(text);
	} catch (problem) {
		console.error('Atlas could not answer', problem);
		await reply(`Sorry, I couldn't answer just now. Try again in a minute, or email ${EXEC}.`);
	}
}
