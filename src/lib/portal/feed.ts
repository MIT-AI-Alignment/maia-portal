// Home's feed: project updates, events that have happened, forum posts and forecasting questions in one list, past events by date
// with the rest mixed in between.
import { pulseFeed } from './pulse.ts';
import type { FeedItem } from './pulse.ts';
import { EVENT_KINDS } from './model.ts';
import { ROUNDS, inRound, progress, settled, type Round } from './rounds.ts';
import type { Database, Forecast, Person, PortalEvent, Post, Question } from './model.ts';

/** A past event as the feed shows it (api/past-events adds the summary, picture and turnout the public Events page has). */
export type PastEvent = {
	id: string; title: string; start: string; end?: string; location?: string; url?: string; summary?: string;
	image?: { src: string; alt: string; kind?: 'photo' | 'artwork' | 'portrait' | /** From its Partiful or Luma page, which are square. */ 'cover' };
	/** How many people came. `about` marks an estimate. */
	came?: { count: number | string; about: boolean; /** Counted from check-ins here, which may miss people. */ checked?: boolean };
	/** What sort it is, for one added in the portal, whose title does not say. */
	sort?: string;
	/** How many have signed up so far, for one still to come. */
	going?: number;
};

export type FeedEntry = { id: string; at: string } & (
	| ({ kind: 'update' } & FeedItem)
	| { kind: 'event'; event: PastEvent; label: string }
	| { kind: 'post'; post: Post; comments: number }
	| { kind: 'question'; question: Question }
	| { kind: 'round'; round: Round; done: number; total: number }
);

/** One of the portal's events as the feed shows it. */
export const asFeedEvent = (event: PortalEvent): PastEvent => ({
	id: event.id, title: event.title, start: event.start, end: event.end, location: event.location, url: event.url, summary: event.description,
	...(event.source === 'aisf' ? { sort: 'Your cohort' } : event.kind && event.kind !== 'other' ? { sort: EVENT_KINDS[event.kind] } : {}),
	...(event.poster ? { image: { src: event.poster, alt: '', kind: 'artwork' } } : {})
});
/** An event with its Partiful or Luma page's cover, unless a poster was uploaded for it here, and how many have signed up: on its page, or here when it has none. */
export function withCover(event: PastEvent, page: { image?: string; going?: number } | undefined, here = 0): PastEvent {
	const going = page?.going ?? here;
	return { ...event, ...(going ? { going } : {}), ...(page?.image && !event.image ? { image: { src: page.image, alt: '', kind: 'cover' } } : {}) };
}

/** A deadline on the calendar is not something that happened. */
export const isDeadline = (title: string) => /\bdeadline\b/i.test(title);

/** Calendar titles start with what sort of event it is: "[Speaker Event] Tony Wang". The feed shows that as a label. */
export function splitTitle(title: string): { label: string; title: string } {
	const found = title.match(/^\s*\[([^\]]+)\]\s*(.+)$/);
	if (!found) return { label: 'Event', title };
	return { label: /^speaker/i.test(found[1]) ? 'Speaker event' : found[1], title: found[2] };
}

/** Where a question sits: the day it resolved, else when it was asked, or first forecast for one that does not say. */
export function questionAt(question: Question, forecasts: Forecast[]): string {
	if (settled(question) && question.resolvedAt) return question.resolvedAt;
	return question.at ?? forecasts.filter(f => f.questionId === question.id).map(f => f.at).sort()[0] ?? question.closes;
}

/** `forum` is whether the whole forum is open to this person (opening.ts); until it is, its posts and members' questions are left out and the rounds stay.
 * A round's questions are answered together on the forum, so while it is open the round is one card, and each question is here once it has its answer.
 * A question that has closed and waits for its answer is left out too: there is nothing to do with it and no news in it yet. */
export function homeFeed(d: Pick<Database, 'projects' | 'posts' | 'comments' | 'questions' | 'forecasts'>, person: Person, past: PastEvent[], forum: boolean, now = new Date()): FeedEntry[] {
	const nowIso = now.toISOString();
	return [
		...pulseFeed(d.projects, person).map((one): FeedEntry => ({ kind: 'update', id: `update-${one.project.id}-${one.item.due}`, at: one.item.at, ...one })),
		...past.filter(event => (event.end ?? event.start) < nowIso && !isDeadline(event.title)).map((event): FeedEntry => {
			const { label, title } = splitTitle(event.title);
			return { kind: 'event', id: `event-${event.id}`, at: event.start, label: event.sort ?? label, event: { ...event, title } };
		}),
		...(forum ? d.posts.map((post): FeedEntry => ({ kind: 'post', id: `post-${post.id}`, at: post.createdAt, post, comments: d.comments.filter(c => c.postId === post.id).length })) : []),
		...ROUNDS.flatMap((round): FeedEntry[] => {
			const far = progress(d, person, round, now);
			const at = inRound(d.questions, round.id)[0]?.at;
			return far && at ? [{ kind: 'round', id: `round-${round.id}`, at, round, ...far }] : [];
		}),
		...d.questions.filter(q => (q.round ? settled(q) : forum && (settled(q) || q.closes >= nowIso))).map((question): FeedEntry => ({ kind: 'question', id: `question-${question.id}`, at: questionAt(question, d.forecasts), question }))
	].sort((a, b) => b.at.localeCompare(a.at));
}

/** How many other entries may come between two events. */
const BETWEEN = 2;
/** The same entries with the past events in date order, newest first, and everything else (updates, posts, forecasts) put between
 * them: at least one after every event while there are any left, up to BETWEEN where they are newer than the next event, and not
 * two of a kind together if that can be helped. With `more` past events still to fetch it stops where the next of them would go, so nothing
 * moves once it has been shown. */
export function mixed(entries: FeedEntry[], more = false): FeedEntry[] {
	const events = entries.filter(entry => entry.kind === 'event');
	const others = entries.filter(entry => entry.kind !== 'event');
	const out: FeedEntry[] = [];
	let run = 0;
	while (events.length || (others.length && !more)) {
		const last = out[out.length - 1]?.kind;
		const other = others.length > 0 && (!events.length || last === 'event' || (run < BETWEEN && others[0].at > events[0].at));
		if (other) out.push(...others.splice(Math.max(0, others.findIndex(entry => entry.kind !== last)), 1));
		else out.push(events.shift()!);
		run = other ? run + 1 : 0;
	}
	return out;
}

/** The next events, soonest first, for the top of Home. */
export function comingUp(events: PastEvent[], now = new Date(), most = 6): Extract<FeedEntry, { kind: 'event' }>[] {
	const nowIso = now.toISOString();
	return events.filter(event => (event.end ?? event.start) >= nowIso && !isDeadline(event.title)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, most).map(event => {
		const { label, title } = splitTitle(event.title);
		return { kind: 'event' as const, id: `event-${event.id}`, at: event.start, label: event.sort ?? label, event: { ...event, title } };
	});
}
