// Runs one conversation and prints what happened as JSON. Started by run.mjs, one process for each.
import { airtable, ATLAS, channels, failing, log, scheduled, stamp } from './world.mjs';
import { told } from './db.mjs';
import { CASES } from './cases.mjs';
import { answer } from '../../src/lib/server/portal/ask.ts';
import { pressed } from '../../src/lib/server/portal/atlas.ts';

const PLACES = {
	dm: { id: 'D0MAYA', dm: true }, exec: { id: 'C0CUHSP3Y13', name: 'exec-atlas', private: true },
	team: { id: 'C0SPEAKERS', name: 'team-speakers', private: true }, general: { id: 'C0GENERAL', name: 'general', private: false }
};
const one = CASES.find(c => c.id === process.argv[2]);
failing.history = !!one.historyDown;
const channel = { ...PLACES[one.in], messages: channels.get(PLACES[one.in].id)?.messages ?? [], members: channels.get(PLACES[one.in].id)?.members };
channels.set(channel.id, channel);
const last = () => channel.messages.filter(m => m.bot_id).at(-1);
/** A message as a person sees it, in words. */
export function seen(message) {
	const parts = [];
	for (const block of message.blocks ?? [{ type: 'section', text: { text: message.text } }]) {
		if (block.type === 'image') parts.push(`(graph: ${block.title.text}. ${block.alt_text})`);
		else if (block.type === 'table') parts.push(`(table: ${block.rows.map(row => row.map(cell => cell.text).join(' | ')).join(' / ')})`);
		else if (block.type === 'actions') parts.push(block.elements.map(e => `[${e.text.text}]${e.url ? `(${e.url})` : ''}`).join(' '));
		else if (block.type === 'context') parts.push(block.elements.map(e => e.text).join(' '));
		else if (block.type === 'divider') parts.push('---');
		else parts.push(`${block.text?.text ?? ''}${block.accessory ? ` [${block.accessory.text.text}](${block.accessory.url})` : ''}`);
	}
	return parts.join('\n');
}
// What people told Atlas before this conversation, as { by, text, kind, place, until }.
for (const [i, note] of (one.told ?? []).entries()) told.push({ id: `nold${i}`, person_id: note.by ?? 'mokafor', kind: 'fact', place: 'dm', ...note });
const turns = [];
for (const step of one.say.map(s => (typeof s === 'string' ? { text: s } : s))) {
	const user = `U${(step.by ?? one.by ?? 'mokafor').toUpperCase()}`;
	log.calls = [];
	const before = channel.messages.length;
	if (step.press) {
		const message = last(), block = message.blocks?.find(b => b.elements?.some(e => e.text?.text === step.press));
		if (!block) { turns.push({ press: step.press, reply: `(There was no ${step.press} button.) ${seen(message)}` }); continue; }
		await pressed({ type: 'block_actions', user: { id: user }, actions: [{ ...block.elements.find(e => e.text?.text === step.press), block_id: block.block_id }], container: { type: 'message', channel_id: channel.id, message_ts: message.ts }, message: structuredClone(message) });
		turns.push({ press: step.press, reply: seen(message) });
		continue;
	}
	const message = { type: 'message', user, text: step.text, ts: stamp(), ...(step.thread ? { thread_ts: last().thread_ts ?? last().ts } : {}) };
	channel.messages.push(message);
	if (step.quiet) { turns.push({ by: user, text: step.text }); continue; }
	const from = Date.now();
	await answer({ type: ['dm', 'exec'].includes(one.in) || !step.text.includes(`<@${ATLAS}>`) ? 'message' : 'app_mention', user, text: step.text, ts: message.ts, channel: channel.id, channel_type: channel.dm ? 'im' : 'group', ...(message.thread_ts ? { thread_ts: message.thread_ts } : {}) });
	await Promise.all(log.reading.splice(0));
	const replies = channel.messages.slice(before + 1).filter(m => m.user === ATLAS);
	turns.push({ by: user, text: step.text, reply: replies.map(seen).join('\n=====\n'), graphs: replies.flatMap(m => m.blocks ?? []).filter(b => b.type === 'image').length, reactions: message.reactions ?? [], calls: [...log.calls], first: replies[0] && Math.round((replies[0].at - from) / 100) / 10, drafts: replies[0]?.drafts ?? [], seconds: Math.round((Date.now() - from) / 100) / 10 });
}
const sum = key => log.usage.reduce((n, u) => n + (u[key] ?? 0), 0);
console.log(`\u0001${JSON.stringify({ turns, told, scheduled: scheduled.map(r => ({ ...r, at: new Date(r.post_at * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'full', timeStyle: 'short' }) })), notes: airtable.Prospects.filter(row => row.fields.Channel === 'Exec note').map(row => ({ ...row.fields, Note: row.fields.Detail, Person: row.fields.Person?.map(id => airtable.People.find(p => p.id === id)?.fields['Full Name']) })), usage: { input: sum('input_tokens'), written: sum('cache_creation_input_tokens'), read: sum('cache_read_input_tokens'), output: sum('output_tokens') } })}`);
process.exit(0);
