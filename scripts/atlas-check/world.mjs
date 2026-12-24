// Everything Atlas talks to over the network, made up: Slack, MAIA People in Airtable, Google Drive and the handbook.
// Only the calls to Claude are real. Anything else that is asked for fails, so a check can't reach live data.
import { DRIVE } from '../../src/lib/portal/askDrive.ts';
import { BOOKS } from '../../src/lib/portal/handbook.ts';
import { people, SLACK } from './db.mjs';
import { handbook, items, extra, operations, slackRooms } from './data.mjs';

const real = globalThis.fetch;
export const ATLAS = 'UATLAS';
export const channels = new Map();
/** Messages Slack is holding to post later. */
export const scheduled = [];
export const log = { calls: [], usage: [], reading: [] };
/** What Claude answered, put back together from the stream it came as. */
function streamed(text) {
	const answer = { content: [], usage: {} }, inputs = [];
	for (const line of text.split('\n').filter(line => line.startsWith('data: {'))) {
		const event = JSON.parse(line.slice(6));
		if (event.type === 'message_start') Object.assign(answer.usage, event.message.usage);
		if (event.type === 'message_delta') Object.assign(answer.usage, event.usage);
		if (event.type === 'content_block_start') { answer.content[event.index] = event.content_block; inputs[event.index] = ''; }
		if (event.delta?.type === 'input_json_delta') inputs[event.index] += event.delta.partial_json;
	}
	for (const [i, block] of answer.content.entries()) if (block?.type === 'tool_use') block.input = JSON.parse(inputs[i] || '{}');
	return answer;
}
let clock = Date.parse('2026-11-24T21:00:00Z');
const started = Date.now.call(Date);
const RealDate = Date;
globalThis.Date = class extends RealDate {
	constructor(...args) { if (args.length) super(...args); else super(RealDate.now() - started + clock); }
	static now() { return RealDate.now() - started + clock; }
};
let tick = 0;
/** A Slack message id, now, and later than the one before. */
export const stamp = () => `${Math.floor(Date.now() / 1000) + ++tick}.${String(tick).padStart(6, '0')}`;

/** Atlas's channels before the conversation starts. */
const ROOMS = new Map(slackRooms.map(({ said, members, ...room }) => {
	const at = when => `${Date.parse(`${when}:00-05:00`) / 1000}.${String(++tick).padStart(6, '0')}`;
	const messages = said.flatMap(([by, when, text, replies = []]) => {
		const top = { type: 'message', user: `U${by.toUpperCase()}`, text, ts: at(when) };
		if (replies.length) top.thread_ts = top.ts;
		return [top, ...replies.map(([by, when, text]) => ({ type: 'message', user: `U${by.toUpperCase()}`, text, ts: at(when), thread_ts: top.ts }))];
	});
	return [room.id, { ...room, members: members.map(id => `U${id.toUpperCase()}`), messages }];
}));
for (const [id, room] of ROOMS) channels.set(id, room);

const json = body => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
const nameOf = id => people().find(p => p.id === SLACK.get(id));

function slack(method, body) {
	const channel = channels.get(body.channel);
	const find = () => channel?.messages.find(m => m.ts === body.timestamp || m.ts === body.ts);
	switch (method) {
		case 'auth.test': return { ok: true, user_id: ATLAS };
		case 'users.info': { const person = nameOf(body.user); return person ? { ok: true, user: { id: body.user, tz: 'America/New_York', real_name: person.name, profile: { email: person.email, real_name: person.name } } } : { ok: false, error: 'user_not_found' }; }
		case 'users.list': return { ok: true, members: [] };
		case 'conversations.info': return { ok: true, channel: { id: body.channel, name: channel.name, is_private: channel.private } };
		case 'conversations.list': return { ok: true, channels: [...channels.values()].filter(c => c.name).map(c => ({ name: c.name })) };
		case 'users.conversations': return { ok: true, channels: [...channels.values()].filter(c => c.name && (!body.user || !c.members || c.members.includes(body.user))).map(c => ({ id: c.id, name: c.name, is_private: c.private })) };
		case 'conversations.members': return { ok: true, members: [...(channel.members ?? ['UMOKAFOR', 'UDREYES']), ATLAS] };
		case 'conversations.history': return { ok: true, messages: channel.messages.map(m => ({ ...m, reply_count: channel.messages.filter(r => r.thread_ts === m.ts && r !== m).length, latest_reply: channel.messages.filter(r => r.thread_ts === m.ts).at(-1)?.ts })).filter(m => (!m.thread_ts || m.thread_ts === m.ts) && (!body.latest || m.ts < body.latest) && (!body.oldest || m.ts > body.oldest)).slice(-Number(body.limit ?? 100)).reverse() };
		// Oldest first and in pages, as Slack gives a thread.
		case 'conversations.replies': { const all = channel.messages.filter(m => m.ts === body.ts || m.thread_ts === body.ts), from = Number(body.cursor ?? 0), to = from + Number(body.limit ?? 100); return { ok: true, messages: all.slice(from, to), ...(to < all.length ? { response_metadata: { next_cursor: String(to) } } : {}) }; }
		case 'chat.postMessage': { const message = { type: 'message', user: ATLAS, bot_id: 'BATLAS', text: body.text, ts: stamp(), at: Date.now(), ...(body.thread_ts ? { thread_ts: body.thread_ts } : {}), ...(body.blocks ? { blocks: JSON.parse(body.blocks) } : {}) }; channel.messages.push(message); return { ok: true, ts: message.ts }; }
		case 'chat.update': { const message = find(); if (!message) return { ok: false, error: 'message_not_found' }; (message.drafts ??= []).push(message.text); message.text = body.text; if (body.blocks) message.blocks = JSON.parse(body.blocks); else delete message.blocks; return { ok: true }; }
		case 'chat.delete': { channel.messages.splice(channel.messages.indexOf(find()), 1); return { ok: true }; }
		case 'chat.getPermalink': return { ok: true, permalink: `https://maia.slack.com/archives/${body.channel}/p${body.message_ts.replace('.', '')}` };
		case 'chat.scheduleMessage': { const one = { id: `Q${++tick}`, channel_id: body.channel, post_at: Number(body.post_at), text: body.text }; scheduled.push(one); return { ok: true, scheduled_message_id: one.id }; }
		case 'chat.scheduledMessages.list': return { ok: true, scheduled_messages: scheduled.filter(one => !body.channel || one.channel_id === body.channel) };
		case 'chat.deleteScheduledMessage': { const at = scheduled.findIndex(one => one.id === body.scheduled_message_id && one.channel_id === body.channel); if (at < 0) return { ok: false, error: 'invalid_scheduled_message_id' }; scheduled.splice(at, 1); return { ok: true }; }
		case 'views.publish': return { ok: true };
		case 'reactions.add': { const message = find(); (message.reactions ??= []).push(body.name); return { ok: true }; }
		case 'reactions.remove': { const message = find(); message.reactions = (message.reactions ?? []).filter(name => name !== body.name); return { ok: true }; }
		default: throw new Error(`Slack ${method} is not made up here`);
	}
}

// MAIA People: everyone in the portal's example data, and some who are only on file there.
const OPERATIONS = 'app1M6JuPzwIFSo00';
const TABLES = { tblNp7yj8b90SOEXk: 'People', tblJkAJFjLUfOyBLt: 'History', tblxNhGmooRhl4Bkg: 'Prospects', History: 'History', People: 'People' };
const base = { People: [], History: [], Prospects: [] };
export const airtable = base;
/** Set to make reading a person's history fail, as when Airtable is down for a moment. */
export const failing = { history: false };
let made = 0;
const insert = (table, fields) => { const row = { id: `rec${String(++made).padStart(14, '0')}`, createdTime: new Date().toISOString(), fields }; for (const old of fields.Replaces ?? []) base[table].find(one => one.id === old).fields['Replaced By'] = [row.id]; base[table].push(row); return row; };
for (const [i, p] of [...people().map(p => ({ name: p.name, email: p.email, year: Number(p.year.match(/\d{4}/)?.[0]) || undefined, major: p.course, roles: [[p.role[0].toUpperCase() + p.role.slice(1), 'FA26']], history: p.role === 'fellow' ? [['Applied', 'AISF', 'FA26', '2026-09-15'], ['Accepted', 'AISF', 'FA26', '2026-09-24']] : [] })), ...extra].entries()) {
	const [first, ...rest] = p.name.split(' ');
	const id = `M${String(4001 + i).padStart(5, '0')}`;
	const row = insert('People', { 'MAIA ID': id, 'Full Name': p.name, 'First Name': first, 'Last Name': rest.join(' '), 'MIT Email': p.email, Kerberos: p.email.split('@')[0], ...(p.year ? { 'Class Year': p.year } : {}), 'Field of Study': p.major });
	for (const [Role, Term] of p.roles) insert('History', { Person: [row.id], Kind: 'Role', Program: { Fellow: 'AISF', Member: 'Membership' }[Role] ?? 'Organizing', Term, Role, Detail: Role });
	for (const [Kind, Program, Term, Date] of p.history) insert('History', { Person: [row.id], Kind, Program, Term, Date });
}
/** Airtable's formulas, as far as the portal writes them. A record link reads as its MAIA ID. */
function fits(row, formula) {
	const script = formula.split(/('(?:\\.|[^'\\])*')/).map((part, i) => (i % 2 ? part : part.replace(/\{([^}]+)\}/g, (_, name) => `f(${JSON.stringify(name)})`).replace(/!=/g, '\u0001').replace(/(?<![<>])=/g, '===').replace(/\u0001/g, '!==').replace(/&/g, '+'))).join('');
	const f = name => { const value = row.fields[name]; return Array.isArray(value) ? value.map(id => base.People.find(p => p.id === id)?.fields['MAIA ID'] ?? id).join(', ') : (value ?? ''); };
	return new Function('f', 'AND', 'OR', 'NOT', 'FIND', 'LOWER', 'ARRAYJOIN', 'BLANK', 'IS_AFTER', 'IS_BEFORE', 'TRUE', `return ${script}`)(f, (...all) => all.every(Boolean), (...all) => all.some(Boolean), one => !one, (word, text) => String(text).indexOf(word) + 1, text => String(text).toLowerCase(), list => [].concat(list).join(', '), () => '', (a, b) => !!a && a > b, (a, b) => !!a && a < b, () => true);
}
function airtableCall(url, init) {
	const [, , at, table, id] = url.pathname.split('/').map(decodeURIComponent);
	if (at === 'meta') {
		const tables = table === 'bases' && id === OPERATIONS ? operations : base;
		return { tables: Object.entries(tables).map(([name, rows]) => ({ id: name, name, fields: [...new Set(rows.flatMap(row => Object.keys(row.fields)))].map(name => ({ name })) })) };
	}
	const name = TABLES[table], rows = at === OPERATIONS ? operations[table] : base[name];
	if (at === OPERATIONS && init.method && init.method !== 'GET') throw new Error('Nothing writes to MAIA Operations here');
	if (!rows) throw new Error(`No made-up table ${table}`);
	const body = init.body && JSON.parse(init.body);
	// Reading with a formula too long for an address.
	if (init.method === 'POST' && id === 'listRecords') {
		if (failing.history && name === 'History') throw new Error('Airtable is not answering');
		return { records: rows.filter(one => !body.filterByFormula || fits(one, body.filterByFormula)) };
	}
	if (init.method === 'POST') return { records: body.records.map(({ fields }) => insert(name, fields)) };
	const row = id && rows.find(one => one.id === id);
	if (init.method === 'PATCH') { Object.assign(row.fields, body.fields); return row; }
	if (init.method === 'DELETE') { rows.splice(rows.indexOf(row), 1); return { deleted: true }; }
	if (id) return row;
	const formula = url.searchParams.get('filterByFormula');
	let found = rows.filter(one => !formula || fits(one, formula));
	const sort = url.searchParams.get('sort[0][field]');
	if (sort) found = [...found].sort((a, b) => String(b.fields[sort]).localeCompare(String(a.fields[sort])));
	// As text, a linked record reads as its name.
	if (url.searchParams.get('cellFormat') === 'string') found = found.map(one => ({ ...one, fields: Object.fromEntries(Object.entries(one.fields).map(([key, value]) => [key, Array.isArray(value) ? value.map(id => base.People.find(p => p.id === id)?.fields['Full Name'] ?? id).join(', ') : String(value ?? '')])) }));
	return { records: found.slice(0, Number(url.searchParams.get('maxRecords')) || undefined) };
}

const unquote = text => text.replace(/\\(.)/g, '$1');
function matches(item, q) {
	return q.split(/ and (?![^(]*\))/).every(part => {
		if (part.startsWith('(')) return part.slice(1, -1).split(' or ').some(one => matches(item, one));
		let m;
		if ((m = part.match(/^mimeType (!?=) '(.*)'$/))) return (item.mimeType === m[2]) === (m[1] === '=');
		if ((m = part.match(/^fullText contains '(.*)'$/))) return unquote(m[1]).toLowerCase().split(/\s+/).every(word => `${item.name} ${item.text ?? ''}`.toLowerCase().includes(word));
		if ((m = part.match(/^name = '(.*)'$/))) return item.name === unquote(m[1]);
		if ((m = part.match(/^'(.*)' in parents$/))) return item.parents.includes(m[1]);
		return !/ in readers| in writers|^visibility/.test(part);
	});
}
function google(url) {
	const path = url.pathname.replace('/drive/v3/', '');
	if (path === 'files') return json({ files: items.filter(item => matches(item, url.searchParams.get('q'))) });
	const item = items.find(one => one.id === path.split('/')[1]);
	if (!item) return new Response('Not found', { status: 404 });
	return path.endsWith('/export') ? new Response(item.text) : json({ ...item, driveId: DRIVE });
}

globalThis.fetch = async (input, init = {}) => {
	const url = new URL(input instanceof Request ? input.url : input);
	if (url.hostname === 'api.anthropic.com') {
		const response = await real(input, init);
		const live = response.headers.get('content-type')?.includes('event-stream');
		const read = response.clone().text().then(text => {
			const copy = live ? streamed(text) : JSON.parse(text);
			if (copy?.content) { log.calls.push(...copy.content.filter(block => block.type === 'tool_use').map(({ name, input }) => ({ name, input }))); log.usage.push(copy.usage); }
		}).catch(() => {});
		log.reading.push(read);
		if (!live) await read;
		return response;
	}
	if (url.hostname === 'slack.com') return json(slack(url.pathname.split('/').at(-1), Object.fromEntries(new URLSearchParams(init.body ?? url.search))));
	if (url.hostname === 'api.airtable.com') return json(airtableCall(url, init));
	if (url.hostname === 'oauth2.googleapis.com') return json({ access_token: 'check' });
	if (url.hostname === 'www.googleapis.com') return google(url);
	const book = url.hostname === 'docs.google.com' && BOOKS.find(one => url.pathname.includes(one.doc));
	if (book) return new Response(handbook[book.id]);
	if (url.hostname === 'calendar.google.com') return new Response('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n');
	throw new Error(`Not made up here: ${url.origin}${url.pathname}`);
};
