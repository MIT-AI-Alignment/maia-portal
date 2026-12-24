// What Atlas may read back in Slack, by who asks and where: the history of channels Atlas itself is in, and of those
// only the ones the asker can open (a public one, or a private one they are in too). The answer is read by everyone
// where it was asked, so there it is cut down again (`readable`):
//   a direct message: all of those;
//   exec's channel: public channels, exec's own, those of projects all of exec can see, and any other that everyone in
//     exec's channel is in as well;
//   a project's channel: that project's channels, a private one only when everyone in the channel asked in is in it;
//   any other channel: only itself.
// Direct messages are never read. Slack gives Atlas no search, so words are looked for in what was read, and the answer
// says how far back that went. `Call` stands for Slack's Web API with Atlas's token (server/portal/ask.ts).
import { EXEC_CHANNELS, type Scope } from './askAtlas.ts';
import { plainWords } from './atlasUsage.ts';
import { dayKey } from './format.ts';
import { isExample, slackId, slackUrl, type Project } from './model.ts';
import { channelsOf } from './projects.ts';

type Message = { user?: string; bot_id?: string; subtype?: string; text?: string; ts: string; thread_ts?: string; reply_count?: number; latest_reply?: string };
type Answer = { ok: boolean; error?: string; messages?: Message[]; channels?: { id: string; name?: string; is_private?: boolean }[]; members?: string[]; permalink?: string; response_metadata?: { next_cursor?: string } };
export type Call = (method: string, body: Record<string, string>) => Promise<Answer>;
export type Room = { id: string; name: string; private: boolean };
export type SlackAsked = { channel?: string; words?: string; from?: string; to?: string };
/** Who asks, by Slack id, in which channel, and what may be said there. `projects` are the ones the asker sees there. */
export type Where = { user: string; channel: string; scope: Scope; projects: Project[]; atlas?: string; nameOf: (user: string) => Promise<string>; now: Date };

const DAY = 24 * 60 * 60 * 1000;
/** How far back it looks when no day is given: reading one channel, and looking for words. */
const BACK = { read: 14, search: 180 };
/** Pages of 200 messages for each channel, threads asked Slack for in one look-up, and the time it may take. */
const LIMIT = { pages: 6, threads: 150, time: 25_000 };
/** Threads started up to two weeks before the first day are read too, for replies written since. In seconds. */
const EARLIER = 14 * 24 * 60 * 60;
/** What one answer holds: characters in all, in one message, and messages found by words. */
const HELD = { all: 24_000, one: 900, found: 30 };

const failed = (): Answer => ({ ok: false, error: 'no answer' });

/** Every page of a list. Undefined when Slack refused, so that nothing is taken for an empty list. */
async function every<T>(call: Call, method: string, body: Record<string, string>, of: (got: Answer) => T[] | undefined): Promise<T[] | undefined> {
	const all: T[] = [];
	let cursor: string | undefined;
	do {
		const got: Answer = await call(method, { ...body, ...(cursor ? { cursor } : {}) }).catch(failed);
		if (!got.ok) { console.error('Atlas could not read Slack', method, got.error); return undefined; }
		all.push(...(of(got) ?? []));
		cursor = got.response_metadata?.next_cursor;
	} while (cursor);
	return all;
}
const roomsOf = (call: Call, user?: string) => every(call, 'users.conversations', { types: 'public_channel,private_channel', exclude_archived: 'true', limit: '200', ...(user ? { user } : {}) }, got => got.channels?.map((one): Room => ({ id: one.id, name: one.name ?? '', private: one.is_private !== false })));
const membersOf = (call: Call, channel: string) => every(call, 'conversations.members', { channel, limit: '200' }, got => got.members);

/** The channels whose history may be used in an answer to this person in this place. Undefined when Slack did not say. */
export async function readable(call: Call, where: Where): Promise<Room[] | undefined> {
	const { scope } = where;
	const [ours, theirs] = await Promise.all([roomsOf(call), roomsOf(call, where.user)]);
	if (!ours || !theirs) return undefined;
	const joined = new Set(theirs.map(room => room.id));
	const open = ours.filter(room => !room.private || joined.has(room.id));
	if (scope.kind === 'own') return open;
	const here = open.filter(room => room.id === where.channel);
	if (scope.kind === 'public') return here;
	const projects = where.projects.filter(p => !isExample(p.id) && (scope.kind === 'project' ? scope.ids.includes(p.id) : p.visibility !== 'private'));
	const linked = projects.flatMap(channelsOf);
	const isLinked = (room: Room) => linked.some(one => (one.id ? one.id === room.id : one.name === room.name));
	const could = open.filter(room => room.id !== where.channel && (scope.kind === 'exec' || isLinked(room)));
	const free = (room: Room) => !room.private || (scope.kind === 'exec' && (EXEC_CHANNELS.includes(room.id) || isLinked(room)));
	const asking = could.some(room => !free(room)) ? await membersOf(call, where.channel) : [];
	const rest = await Promise.all(could.map(async room => {
		if (free(room)) return room;
		if (!asking?.length) return undefined;
		const members = new Set(await membersOf(call, room.id));
		return asking.every(one => members.has(one)) ? room : undefined;
	}));
	return [...here, ...rest.filter((room): room is Room => !!room)];
}

/** Boston's day as Slack's clock: an hour wide at either end, for summer time, with `inDays` cutting it to the day. */
const starts = (day: string) => Date.parse(`${day}T00:00:00-04:00`) / 1000;
const ends = (day: string) => Date.parse(`${day}T23:59:59-05:00`) / 1000;
const isDay = (day: string | undefined): day is string => !!day && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));

/** Replies already read, by channel and thread, for as long as the thread has no newer one. Whoever is answered from
 * them, the channel has been checked first (`readable`). */
const kept = new Map<string, { latest: string; replies: Message[] }>();
const KEPT = 3000;

type Read = { room: Room; top: Message[]; messages: Message[]; short: boolean; failed: boolean; unopened: number };
/** The messages of one channel between two days, newest first and without replies. */
async function history(call: Call, room: Room, from: string, to: string, until: number): Promise<Read> {
	const read: Read = { room, top: [], messages: [], short: false, failed: false, unopened: 0 };
	let cursor: string | undefined;
	for (let page = 0; ; page++) {
		if (page === LIMIT.pages || Date.now() > until) { read.short = true; break; }
		const got = await call('conversations.history', { channel: room.id, oldest: String(starts(from) - EARLIER), latest: String(ends(to)), inclusive: 'true', limit: '200', ...(cursor ? { cursor } : {}) }).catch(failed);
		if (!got.ok) { console.error('Atlas could not read a channel', got.error); read.failed = true; break; }
		read.top.push(...(got.messages ?? []));
		cursor = got.response_metadata?.next_cursor;
		if (!cursor) break;
	}
	return read;
}

/** Puts the replies under the messages they answer, in every channel read. The newest threads of all are opened first,
 * and when Slack asks for a pause no more are, so that Atlas can still read the threads it is asked in. */
async function openThreads(call: Call, reads: Read[], from: string, to: string, until: number) {
	const inDays = (message: Message) => { const day = dayKey(new Date(Number(message.ts) * 1000)); return day >= from && day <= to; };
	const says = (message: Message) => !!message.text?.trim() && !/^(channel|group)_/.test(message.subtype ?? '');
	const last = (thread: Message) => thread.latest_reply ?? thread.ts;
	const queue = reads.flatMap(read => read.top.filter(message => message.reply_count && Number(last(message)) >= starts(from)).map(thread => ({ read, thread, key: `${read.room.id}/${thread.ts}` })))
		.sort((a, b) => Number(last(b.thread)) - Number(last(a.thread)));
	const replies = new Map<string, Message[]>();
	let left = LIMIT.threads;
	await Promise.all(Array.from({ length: 10 }, async () => {
		for (let one = queue.shift(); one; one = queue.shift()) {
			const { read, thread, key } = one, had = kept.get(key);
			if (had && had.latest === last(thread)) { replies.set(key, had.replies); continue; }
			if (left <= 0 || Date.now() > until) { read.unopened += 1; continue; }
			left -= 1;
			const got = await call('conversations.replies', { channel: read.room.id, ts: thread.ts, limit: '200' }).catch(failed);
			if (!got.ok) {
				if (got.error === 'ratelimited') left = 0;
				else console.error('Atlas could not read a thread', got.error);
				read.unopened += 1;
				continue;
			}
			const said = (got.messages ?? []).filter(message => message.ts !== thread.ts);
			replies.set(key, said);
			if (kept.size >= KEPT) kept.delete(kept.keys().next().value!);
			kept.set(key, { latest: last(thread), replies: said });
		}
	}));
	for (const read of reads) read.messages = [...read.top].reverse().flatMap(message => [message, ...(replies.get(`${read.room.id}/${message.ts}`) ?? [])]).filter(message => says(message) && inDays(message));
}

const time = (ts: string) => new Date(Number(ts) * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const cut = (text: string) => (text.length > HELD.one ? `${text.slice(0, HELD.one)}…` : text);

/** Reads channels back for one question: which there are, one of them between two days, or the messages with some words. */
export async function readSlack(call: Call, asked: SlackAsked, where: Where): Promise<string> {
	const rooms = await readable(call, where);
	if (!rooms) return 'Slack did not answer just now. Say so in a few words.';
	const wanted = asked.channel?.trim() ?? '', words = (asked.words ?? '').toLowerCase().split(/\s+/).filter(Boolean);
	const id = slackId(wanted.match(/^<#(\w+)/)?.[1] ?? wanted), name = wanted.replace(/^#/, '').toLowerCase();
	const chosen = wanted ? rooms.filter(room => room.id === id || room.name === name) : rooms;
	const names = rooms.map(room => `#${room.name}`).sort().join(', ');
	if (!chosen.length) return `${wanted ? 'No channel of that name can be read from here.' : 'No channel can be read from here.'}${names ? ` These can: ${names}.` : ''}${where.scope.kind === 'own' ? ' Only channels that you and the asker are both in, and public ones you are in, can be read.' : ' More may be readable in a direct message to you.'} Never say that a channel exists because they named it.`;
	if (!wanted && !words.length) return `Channels that can be read from here: ${names}. Give one of them, or words to look for in all of them.`;

	const today = dayKey(where.now);
	const to = isDay(asked.to) ? asked.to : today;
	const from = isDay(asked.from) ? asked.from : dayKey(new Date(Math.min(Date.parse(`${to}T12:00:00Z`), where.now.getTime()) - (words.length ? BACK.search : BACK.read) * DAY));
	if (from > to) return 'The first day is after the last one. Ask again with the two the right way round.';

	const until = Date.now() + LIMIT.time;
	const reads: Read[] = [];
	const queue = [...chosen];
	await Promise.all(Array.from({ length: 4 }, async () => { for (let room = queue.shift(); room; room = queue.shift()) reads.push(await history(call, room, from, to, until)); }));
	await openThreads(call, reads, from, to, until);

	const known = new Map<string, Promise<string>>();
	const nameOf = (user: string) => { if (!known.has(user)) known.set(user, user === where.atlas ? Promise.resolve('Atlas') : where.nameOf(user)); return known.get(user)!; };
	const said = async (message: Message) => ({
		who: message.user && (message.user === where.atlas || !message.bot_id) ? await nameOf(message.user) : 'another app',
		text: await plainWords(message.text ?? '', nameOf)
	});
	const reply = (message: Message) => (message.thread_ts && message.thread_ts !== message.ts ? ', in a thread' : '');
	const missing = [
		...reads.filter(read => read.failed).map(read => `#${read.room.name} could not be read just now.`),
		...reads.filter(read => read.short).map(read => `#${read.room.name} has more, older messages in this period than were read.`),
		...(reads.some(read => read.unopened) ? [`${reads.reduce((n, read) => n + read.unopened, 0)} older threads were not opened, so a reply in one can be missed.`] : [])
	];
	const period = `${from} to ${to}`;
	const note = `${missing.length ? ` Not everything was read: ${missing.join(' ')} Say so if it matters, or look again in one channel or a shorter, earlier period.` : ''} Direct messages are never read.`;

	if (words.length) {
		const found = (await Promise.all(reads.flatMap(read => read.messages.map(async message => ({ room: read.room, message, ...(await said(message)) })))))
			.filter(one => words.every(word => `${one.text} ${one.who}`.toLowerCase().includes(word)))
			.sort((a, b) => Number(b.message.ts) - Number(a.message.ts));
		const looked = chosen.length === 1 ? `#${chosen[0].name}` : `${chosen.length} channels (${chosen.map(room => `#${room.name}`).sort().join(', ')})`;
		if (!found.length) return `No message with ${words.length === 1 ? 'that word' : 'all of those words'} in ${looked}, ${period}. Try fewer or other words, or read the likeliest channel.${note}`;
		const shown = found.slice(0, HELD.found);
		const links = await Promise.all(shown.slice(0, 10).map(one => call('chat.getPermalink', { channel: one.room.id, message_ts: one.message.ts }).then(got => got.permalink, () => undefined)));
		return `${found.length} messages in ${looked}, ${period}, newest first${found.length > shown.length ? `, the first ${shown.length} here` : ''}. For what was said around one, read its channel for that day.${note}\n${shown.map((one, i) => `[#${one.room.name}, ${time(one.message.ts)}, ${one.who}${reply(one.message)}${links[i] ? `, ${links[i]}` : ''}] ${cut(one.text)}`).join('\n')}`;
	}
	const [{ room, messages }] = reads;
	if (!messages.length) return `Nothing was written in #${room.name}, ${period}.${note} Channel: ${slackUrl(room.id)}`;
	const lines: string[] = [];
	let length = 0;
	for (const message of [...messages].reverse()) {
		const { who, text } = await said(message);
		const line = `[${time(message.ts)}, ${who}${reply(message)}] ${cut(text)}`;
		if ((length += line.length) > HELD.all) break;
		lines.unshift(line);
	}
	const dropped = messages.length - lines.length;
	return `#${room.name}, ${period}, ${messages.length} messages, oldest first, a thread's replies after the message they answer.${dropped ? ` The first ${dropped} don't fit: ask for earlier days to read them.` : ''}${note} Channel: ${slackUrl(room.id)}\n${lines.join('\n')}`;
}
