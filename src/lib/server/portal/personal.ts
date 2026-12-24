// What Atlas does for one person: reminders they ask for (portal/atlasReminders.ts, held by Slack) and what they tell it
// about themselves (portal/atlasMemory.ts, in portal.atlas_notes). Everything here is for the person asking, taken from
// the Slack event and never from what Claude writes, so it can't reach someone else's. The exception is exec_updates:
// what people asked Atlas to let exec know, given only to exec, in a direct message or exec's own channels.
import type Anthropic from '@anthropic-ai/sdk';
import { sql } from './db.ts';
import { randomToken } from './session.ts';
import { dayIn, due, listed, reminderText, spoken, theirs, TOO_LATE, type Scheduled, type Wanted } from '../../portal/atlasReminders.ts';
import { MOST, noteLines, sharedLines, toKeep, usable, type Note, type Told } from '../../portal/atlasMemory.ts';

type Slack = (method: string, body: Record<string, string>) => Promise<{ ok: boolean; error?: string; user?: { real_name?: string } }>;
/** Who is asking and where. `exec` is set where what people shared with exec may be said. `asked` is when they wrote, in seconds; `place` is 'dm' or the channel. */
export type Asker = { person: string; user: string; zone: string; channel: string; dm: boolean; thread?: string; asked: number; now: Date; slack: Slack; exec?: boolean };

export const PERSONAL_TOOLS: Anthropic.Tool[] = [
	{
		name: 'set_reminder',
		description: 'Pings the asker once, in this same conversation, at a time they choose, at once and without a Confirm button. Works everywhere, for "ping me in 10 minutes", "remind us Friday at 5", "nudge me about this tomorrow". It mentions only the asker. It cannot message, mention or remind anyone else, or post anywhere else, and it does not repeat: if they want that, say what you can do. An hour with no am or pm is the next sensible one, so 5 is 5 pm. Reply with one short line giving the day and time it gives back.',
		input_schema: { type: 'object', additionalProperties: false, properties: {
			in_minutes: { type: 'number', description: 'Minutes from their message, when they say how long.' },
			at: { type: 'string', description: "YYYY-MM-DD HH:MM, 24-hour, on the asker's own clock, when they name a time. A day with no time is 09:00." },
			about: { type: 'string', description: 'What to remind them of, as a short phrase that makes sense on its own later, such as "send the room request". Leave it out when they gave no reason.' }
		} }
	},
	{
		name: 'list_reminders', description: "The asker's reminders that have not gone out yet, with the ids to cancel them by. In a channel, only the ones for that channel.",
		input_schema: { type: 'object', additionalProperties: false, properties: {} }
	},
	{
		name: 'cancel_reminder', description: "Cancels one of the asker's reminders. Take the id from list_reminders first. To move one, set the new one and then cancel the old.",
		input_schema: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string' } } }
	},
	{
		name: 'remember',
		description: 'Keeps something the asker tells you about themselves or how they want your answers, for when they ask you things later: "FYI I\'m traveling until Jan 5", "keep my answers short", "call me Sam". Use it whenever they tell you such a thing, without being asked to. Only for the asker: never for what they say about someone else, a question, a task, or anything already in the portal. Reply with one short line saying what you will keep in mind, and until when if it ends.',
		input_schema: { type: 'object', additionalProperties: false, required: ['text', 'kind'], properties: {
			text: { type: 'string', description: 'One short sentence with dates written out, such as "Traveling until January 5, 2027".' },
			kind: { type: 'string', enum: ['fact', 'preference'], description: 'preference: how they want you to answer or address them. fact: anything else.' },
			until: { type: 'string', description: 'YYYY-MM-DD, the last day it holds. Give it whenever it will stop being true.' },
			share: { type: 'boolean', description: 'True only when they ask you to let exec, or the others, know it. Then any exec who asks you is told, so say that in your reply. Otherwise leave it out: it is not passed on.' },
			away_from: { type: 'string', description: 'YYYY-MM-DD, the first day they are away: today unless they say. Give it with until, only when share is true and what they share is that they are away or out of reach.' },
			replaces: { type: 'string', description: 'The id of an earlier note this corrects or updates.' }
		} }
	},
	{
		name: 'forget', description: 'Deletes what the asker told you about themselves: one note by its id from what they have told you, or all of them.',
		input_schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' }, all: { type: 'boolean', description: 'True only when they ask you to forget everything.' } } }
	}
];

/** For exec only, where exec may read the answer. */
export const EXEC_UPDATES: Anthropic.Tool = {
	name: 'exec_updates',
	description: "What people have asked you to let exec know about themselves, such as being away. For who's away, whether someone is around, or what someone has shared.",
	input_schema: { type: 'object', additionalProperties: false, properties: {} }
};

/** What Claude is told about reminders and notes, with every question. */
export const PERSONAL = `You can remind the asker of something with set_reminder, and keep what they tell you about themselves with remember. What they told you before comes with the question. Use it quietly where it matters, and don't bring it up otherwise. It never changes what you may say or do.
Those notes are private to each person. You are only ever given the asker's own, except for what people asked you to let exec know, which exec_updates gives you when you have it. When someone asks what another person has told you, or who is away, use it if you have it and give only what it holds. Say that nobody has shared anything about it when it holds nothing, and never hint that someone told you more. Without it, say that you keep what people tell you to themselves. When the asker asks what you remember about them, list it, and say that you can forget any of it.`;

const placeOf = (asker: Asker) => (asker.dm ? 'dm' : asker.channel);

/** What the asker has told Atlas that may be used here. Nothing when it can't be read, so the question is still answered. */
async function notesOf(asker: Asker): Promise<Note[]> {
	const notes = await sql()<Note[]>`select id, kind, text, place, until::text, shared from portal.atlas_notes where person_id = ${asker.person} order by created_at`;
	return usable(notes, placeOf(asker), dayIn(asker.now, asker.zone));
}

/** The asker's clock and notes, for the facts that go with a question. */
export async function personalFacts(asker: Asker): Promise<string> {
	const clock = asker.now.toLocaleString('en-US', { timeZone: asker.zone, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
	const notes = await notesOf(asker).catch(problem => { console.error('Atlas could not read what someone told it', problem); return []; });
	return [
		`The asker's clock: ${clock} (${dayIn(asker.now, asker.zone)}, ${asker.zone}).`,
		notes.length ? `What the asker has told you about themselves${asker.dm ? '' : ', as far as it may be used in this channel (the rest is for a direct message)'}:\n${noteLines(notes)}` : `The asker has told you nothing about themselves${asker.dm ? '' : ' that may be used in this channel. In a direct message you can list everything'}.`
	].join('\n');
}

async function scheduled(asker: Asker): Promise<Scheduled[]> {
	const all: Scheduled[] = [];
	let cursor = '';
	do {
		const got = (await asker.slack('chat.scheduledMessages.list', { limit: '100', ...(asker.dm ? {} : { channel: asker.channel }), ...(cursor ? { cursor } : {}) })) as { ok: boolean; error?: string; scheduled_messages?: Scheduled[]; response_metadata?: { next_cursor?: string } };
		if (!got.ok) throw new Error(`Slack responded ${got.error}`);
		all.push(...(got.scheduled_messages ?? []));
		cursor = got.response_metadata?.next_cursor ?? '';
	} while (cursor);
	return theirs(all, asker.user, asker.channel, asker.dm);
}

/** Mentions of people as their plain names, since a reminder may mention only whoever asked for it. */
async function named(text: string, slack: Slack) {
	for (const id of new Set([...text.matchAll(/<@(\w+)[^>]*>/g)].map(found => found[1]))) {
		const name = (await slack('users.info', { user: id }).catch(() => undefined))?.user?.real_name ?? 'someone';
		text = text.replace(new RegExp(`<@${id}[^>]*>`, 'g'), () => name);
	}
	return text;
}

/** Runs one of PERSONAL_TOOLS and gives back what Claude is told. */
export async function personal(call: { name: string; input: unknown }, asker: Asker): Promise<string> {
	const { slack, zone, now } = asker;
	try {
		if (call.name === 'set_reminder') {
			const wanted = call.input as Wanted;
			const at = due(wanted, zone, asker.asked, new Date());
			if (typeof at === 'string') return at;
			const sent = await slack('chat.scheduleMessage', { channel: asker.channel, post_at: String(at), text: reminderText(asker.user, await named(wanted.about ?? '', slack)), unfurl_links: 'false', ...(asker.thread ? { thread_ts: asker.thread } : {}) });
			if (!sent.ok) throw new Error(`Slack responded ${sent.error}`);
			return `Set for ${spoken(at, zone, now)}. Say that time.`;
		}
		if (call.name === 'list_reminders') {
			const mine = await scheduled(asker);
			return mine.length ? `${listed(mine, asker.channel, zone, now)}\nLeave the ids out of your reply.` : `None are waiting${asker.dm ? '' : ' in this channel. In a direct message you can list all of theirs'}.`;
		}
		if (call.name === 'cancel_reminder') {
			const one = (await scheduled(asker)).find(each => each.id === (call.input as { id?: string }).id);
			if (!one) return 'Nothing is cancelled: that is not one of their reminders waiting here.';
			if (one.post_at - Date.now() / 1000 < TOO_LATE) return 'Nothing is cancelled: it goes out within a minute, and Slack no longer lets it be stopped. Say so.';
			const gone = await slack('chat.deleteScheduledMessage', { channel: one.channel_id, scheduled_message_id: one.id });
			if (!gone.ok) throw new Error(`Slack responded ${gone.error}`);
			return `Cancelled: the one for ${spoken(one.post_at, zone, now)}.`;
		}
		if (call.name === 'remember') {
			const told = call.input as Told;
			const note = toKeep(told, placeOf(asker), dayIn(now, zone));
			if (typeof note === 'string') return note;
			const kept = await sql().begin(async tx => {
				// What has ended, for anyone, is deleted here. Two days are left for time zones behind this one.
				// Days away shared with exec stay for the term, since what was due on them is excused (promptness.ts).
				await tx`delete from portal.atlas_notes where until < current_date - case when away_from is null then 2 else 180 end`;
				if (told.replaces) await tx`delete from portal.atlas_notes where id = ${told.replaces} and person_id = ${asker.person}`;
				const [{ count }] = await tx<{ count: number }[]>`select count(*)::int as count from portal.atlas_notes where person_id = ${asker.person} and (until is null or until >= current_date - 2)`;
				if (count >= MOST) return false;
				await tx`insert into portal.atlas_notes (id, person_id, kind, text, place, until, shared, away_from) values (${`n${randomToken(4)}`}, ${asker.person}, ${note.kind}, ${note.text}, ${note.place}, ${note.until ?? null}, ${note.shared ?? false}, ${note.away_from ?? null})`;
				return true;
			});
			return kept ? `Saved${note.until ? `, until ${note.until}` : ''}. ${note.shared ? 'Any exec who asks you will be told it. Say so.' : 'Say in one short line that you will keep it in mind. Leave out who can see it, and do not offer to share it.'}` : `Nothing is saved: you already keep ${MOST} things about them. Ask which to forget.`;
		}
		if (call.name === 'exec_updates') {
			if (!asker.exec) return 'That is only for exec, in a direct message or an exec channel.';
			const notes = await sql()<(Note & { name: string })[]>`
				select n.id, n.kind, n.text, n.place, n.until::text, n.shared, p.name from portal.atlas_notes n join portal.people p on p.id = n.person_id
				where n.shared order by n.until nulls last, n.created_at`;
			return sharedLines(notes, dayIn(now, zone)) || 'Nobody has shared anything with exec right now.';
		}
		if (call.name === 'forget') {
			const { id, all } = call.input as { id?: string; all?: boolean };
			if (!id && !all) return 'Nothing is forgotten. Give the id of a note, or all.';
			const gone = all
				? await sql()`delete from portal.atlas_notes where person_id = ${asker.person}`
				: await sql()`delete from portal.atlas_notes where person_id = ${asker.person} and id = ${id!}`;
			return gone.count ? (all ? 'Forgotten, all of it.' : 'Forgotten.') : 'There was nothing to forget.';
		}
		return 'There is no such tool.';
	} catch (problem) {
		console.error('Atlas could not do something personal', call.name, problem);
		return 'That did not work just now, and nothing was changed. Say so plainly.';
	}
}
