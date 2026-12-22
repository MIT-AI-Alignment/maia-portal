// Home's feed: project updates, events that have happened, forum posts and forecasting questions in one list, newest first.
import { pulseFeed } from './pulse.ts';
import type { FeedItem } from './pulse.ts';
import type { Database, Forecast, Person, Post, Question } from './model.ts';

/** A past event as the feed shows it (api/past-events adds the summary, picture and turnout the public Events page has). */
export type PastEvent = {
	id: string; title: string; start: string; end?: string; location?: string; url?: string; summary?: string;
	image?: { src: string; alt: string; kind?: 'photo' | 'artwork' | 'portrait' | /** From its Partiful or Luma page, which are square. */ 'cover' };
	/** How many people came. `about` marks an estimate. */
	came?: { count: number | string; about: boolean };
	/** What sort it is, for one added in the portal, whose title does not say. */
	sort?: string;
	/** How many have signed up so far, for one still to come. */
	going?: number;
};

export type FeedEntry = { id: string; at: string } & (
	| ({ kind: 'update' } & FeedItem)
	| { kind: 'event'; event: PastEvent; label: string; /** Still to come. */ ahead?: boolean }
	| { kind: 'post'; post: Post; comments: number }
	| { kind: 'question'; question: Question }
);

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
	if (question.outcome !== undefined && question.resolvedAt) return question.resolvedAt;
	return question.at ?? forecasts.filter(f => f.questionId === question.id).map(f => f.at).sort()[0] ?? question.closes;
}

/** `forum` is whether the forum is open to this person (opening.ts); its posts and questions are left out until it is.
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
		...(forum ? d.questions.filter(q => q.outcome !== undefined || q.closes >= nowIso).map((question): FeedEntry => ({ kind: 'question', id: `question-${question.id}`, at: questionAt(question, d.forecasts), question })) : [])
	].sort((a, b) => b.at.localeCompare(a.at));
}

/** The next events, soonest first, for the top of the feed. */
export function comingUp(events: PastEvent[], now = new Date(), most = 5): FeedEntry[] {
	const nowIso = now.toISOString();
	return events.filter(event => (event.end ?? event.start) >= nowIso && !isDeadline(event.title)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, most).map(event => {
		const { label, title } = splitTitle(event.title);
		return { kind: 'event', id: `event-${event.id}`, at: event.start, label: event.sort ?? label, ahead: true, event: { ...event, title } };
	});
}
