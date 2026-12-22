// Home's feed: project updates, events that have happened and new forum posts in one list, newest first.
import { pulseFeed } from './pulse.ts';
import type { FeedItem } from './pulse.ts';
import type { Database, Person, Post } from './model.ts';

/** A past event as the feed shows it (api/past-events adds the summary, picture and turnout the public Events page has). */
export type PastEvent = {
	id: string; title: string; start: string; end?: string; location?: string; url?: string; summary?: string;
	image?: { src: string; alt: string; kind?: 'photo' | 'artwork' | 'portrait' };
	/** How many people came. `about` marks an estimate. */
	came?: { count: number | string; about: boolean };
};

export type FeedEntry = { id: string; at: string } & (
	| ({ kind: 'update' } & FeedItem)
	| { kind: 'event'; event: PastEvent; label: string; /** Still to come. */ ahead?: boolean }
	| { kind: 'post'; post: Post; comments: number }
);

/** A deadline on the calendar is not something that happened. */
export const isDeadline = (title: string) => /\bdeadline\b/i.test(title);

/** Calendar titles start with what sort of event it is: "[Speaker Event] Tony Wang". The feed shows that as a label. */
export function splitTitle(title: string): { label: string; title: string } {
	const found = title.match(/^\s*\[([^\]]+)\]\s*(.+)$/);
	if (!found) return { label: 'Event', title };
	return { label: /^speaker/i.test(found[1]) ? 'Speaker event' : found[1], title: found[2] };
}

/** `forum` is whether the forum is open to this person (opening.ts); its posts are left out until it is. */
export function homeFeed(d: Pick<Database, 'projects' | 'posts' | 'comments'>, person: Person, past: PastEvent[], forum: boolean, now = new Date()): FeedEntry[] {
	const nowIso = now.toISOString();
	return [
		...pulseFeed(d.projects, person).map((one): FeedEntry => ({ kind: 'update', id: `update-${one.project.id}-${one.item.due}`, at: one.item.at, ...one })),
		...past.filter(event => (event.end ?? event.start) < nowIso && !isDeadline(event.title)).map((event): FeedEntry => {
			const { label, title } = splitTitle(event.title);
			return { kind: 'event', id: `event-${event.id}`, at: event.start, label, event: { ...event, title } };
		}),
		...(forum ? d.posts.map((post): FeedEntry => ({ kind: 'post', id: `post-${post.id}`, at: post.createdAt, post, comments: d.comments.filter(c => c.postId === post.id).length })) : [])
	].sort((a, b) => b.at.localeCompare(a.at));
}

/** The next events, soonest first, for the top of the feed. */
export function comingUp(events: PastEvent[], now = new Date(), most = 5): FeedEntry[] {
	const nowIso = now.toISOString();
	return events.filter(event => (event.end ?? event.start) >= nowIso && !isDeadline(event.title)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, most).map(event => {
		const { label, title } = splitTitle(event.title);
		return { kind: 'event', id: `event-${event.id}`, at: event.start, label, ahead: true, event: { ...event, title } };
	});
}
