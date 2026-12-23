// Keeps the heart button under Atlas's messages in step with the portal (lib/portal/hearts.ts), whether the heart was pressed
// in Slack or on a page, and counts a heart someone reacts with there. A thank-you's DM, and what is posted in
// #organizers-updates, are found where Atlas keeps what it sent (portal.atlas_messages). Where feedback was
// posted is not kept, since that would record the minute it was written (feedback.ts), so its message is looked up in the
// team's channel by the button it carries.
import { hasHeart, heartEmoji, heartedBy, updateOf, withHearts } from '$lib/portal/hearts';
import { teamFor } from '$lib/portal/feedback';
import { isExample, type Feedback, type Pulse } from '$lib/portal/model';
import { load, sql } from './db';
import { calendarEvent } from './feedback';
import { perform, Refused } from './act';
import { slack, whose, type Block } from './atlas';
import { randomToken } from './session';

type Message = { ts: string; text?: string; blocks?: Block[]; reactions?: { name: string; users?: string[] }[] };
export type Post = { channel: string; ts: string; text: string; blocks: Block[] };
const DAY = 24 * 60 * 60 * 1000;

/** The team's channel's message about this feedback. */
async function postOf(item: Feedback): Promise<Post | undefined> {
	const d = await load(sql());
	const event = item.eventId ? d.events.find(e => e.id === item.eventId) ?? (await calendarEvent('exec', item.eventId)) : undefined;
	const team = item.projectId ? d.projects.find(p => p.id === item.projectId) : event && teamFor(d.projects, event);
	const channel = team?.facts?.slackId;
	if (!channel) return;
	// The day it was written, in Boston, which starts and ends a few hours into the UTC one.
	const from = Date.parse(`${item.at}T00:00:00Z`);
	let cursor = '';
	do {
		const page = (await slack('conversations.history', { channel, oldest: String(from / 1000), latest: String((from + 1.5 * DAY) / 1000), limit: '200', ...(cursor ? { cursor } : {}) })) as
			{ ok: boolean; error?: string; messages?: Message[]; response_metadata?: { next_cursor?: string } };
		if (!page.ok) throw new Error(`Slack responded ${page.error}`);
		const found = page.messages?.find(message => hasHeart(message.blocks, `feedback:${item.id}`));
		if (found) return { channel, ts: found.ts, text: found.text ?? '', blocks: found.blocks! };
		cursor = page.response_metadata?.next_cursor ?? '';
	} while (cursor);
}

/** How many people have hearted this, example people left out. */
export async function heartCount(on: string): Promise<number> {
	const update = updateOf(on);
	const [row] = update
		? (await sql()<{ pulse: Pulse[] | null }[]>`select pulse from portal.projects where id = ${update.project}`).map(({ pulse }) => ({ people: pulse?.find(item => item.due === update.due)?.hearts ?? [] }))
		: await sql()<{ people: string[] }[]>`select people from portal.hearts where id = ${on}`;
	return (row?.people ?? []).filter(person => !isExample(person)).length;
}

/** Hearts something as this person, or takes it back; `to` sets it one way. Gives whether that changed anything, and whether it is hearted now. */
export async function heartAs(me: string, on: string, to?: boolean): Promise<{ changed: boolean; hearted: boolean }> {
	const update = updateOf(on), way = to === undefined ? [] : [to];
	const { state, changed } = await perform(me, update ? 'heartPulse' : 'heart', [...(update ? [update.project, update.due] : [on]), ...way], randomToken(4));
	const people = update ? state.projects.find(p => p.id === update.project)?.pulse?.find(item => item.due === update.due)?.hearts : state.hearts?.[on];
	return { changed, hearted: !!people?.includes(me) };
}

/** What Slack sends when someone reacts to a message, or takes a reaction off. */
export type Reaction = { type: 'reaction_added' | 'reaction_removed'; user: string; reaction: string; item_user?: string; item: { type: string; channel?: string; ts?: string } };

/** A heart on one of Atlas's messages that has a heart button is a heart in the portal, by the same rules as the button.
 * Where the rules say no (your own feedback, someone not on the roster), nothing happens: it is still a reaction. */
export async function reacted({ type, user, reaction, item }: Reaction) {
	const { channel, ts } = item;
	if (item.type !== 'message' || !channel || !ts || !heartEmoji(reaction)) return;
	const page = (await slack('conversations.history', { channel, oldest: ts, latest: ts, inclusive: 'true', limit: '1' })) as { ok: boolean; error?: string; messages?: Message[] };
	if (!page.ok) throw new Error(`Slack responded ${page.error}`);
	const message = page.messages?.find(one => one.ts === ts);
	const on = heartedBy(message?.blocks);
	if (!message || !on) return;
	// With two hearts on a message, taking one off leaves the other.
	const to = type === 'reaction_added' || !!message.reactions?.some(one => heartEmoji(one.name) && one.users?.includes(user));
	const me = await whose(user);
	if (!me || isExample(me)) return;
	try {
		if (!(await heartAs(me, on, to)).changed) return;
	} catch (problem) {
		if (problem instanceof Refused) return;
		throw problem;
	}
	await showHearts(on, { channel, ts, text: message.text ?? '', blocks: message.blocks! });
}

/** Redraws the button on the message about `on`. `pressed` is the message itself, when the press came from it. */
export async function showHearts(on: string, pressed?: Post) {
	const [kind, id] = [on.slice(0, on.indexOf(':')), on.slice(on.indexOf(':') + 1)];
	let post: Post | undefined;
	if (kind !== 'feedback') {
		[post] = await sql()<Post[]>`
			select m.slack_channel as channel, m.slack_ts as ts, m.text, m.blocks from portal.atlas_sent s
			join portal.atlas_messages m on m.slack_channel = s.slack_channel and m.slack_ts = s.slack_ts where s.key = ${on}`;
	} else {
		const [item] = await sql()<Feedback[]>`select id, "projectId", "eventId", text, at from portal.feedback where id = ${id}`;
		post = item && (pressed ?? (await postOf(item)));
		// Slack gives plain text back with & and < written out, so the words go in again as they were written.
		if (post) post = { ...post, blocks: post.blocks.map(block => ((block.text as { type?: string } | undefined)?.type === 'plain_text' ? { ...block, text: { type: 'plain_text', text: item.text, emoji: true } } : block)) };
	}
	if (!post || !hasHeart(post.blocks, on)) return;
	// Read last, so of two presses at once the later edit has both.
	const blocks = withHearts(post.blocks, on, await heartCount(on));
	const edited = await slack('chat.update', { channel: post.channel, ts: post.ts, text: post.text, blocks: JSON.stringify(blocks) });
	if (!edited.ok) return console.error('Atlas could not show the hearts on a message', kind, edited.error);
	if (kind !== 'feedback') await sql()`update portal.atlas_messages set blocks = ${sql().json(blocks as never)} where slack_channel = ${post.channel} and slack_ts = ${post.ts}`;
}
