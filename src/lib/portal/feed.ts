// Home's feed: briefs, events that have happened, forum posts, forecasting questions and appreciation not yet opened in one list,
// roughly newest first.
import { pulseFeed } from './pulse.ts';
import type { FeedItem } from './pulse.ts';
import { dayKey } from './format.ts';
import { EVENT_KINDS } from './model.ts';
import { newlyThanked } from './notices.ts';
import { ROUNDS, inRound, progress, settled, type Round } from './rounds.ts';
import type { Database, Forecast, Person, PortalEvent, Post, Question, Thanks } from './model.ts';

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
	| { kind: 'thanks'; thanks: Thanks }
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

/** The feed goes back to January 1 for events, in Eastern time. The rest of it goes back as far as there is. */
export const thisYear = (event: Pick<PastEvent, 'start'>, now = new Date()) => dayKey(event.start).slice(0, 4) === dayKey(now).slice(0, 4);

/** Calendar titles start with what sort of event it is: "[Speaker Event] Tony Wang". The feed shows that as a label. */
export function splitTitle(title: string): { label: string; title: string } {
	const found = title.match(/^\s*\[([^\]]+)\]\s*(.+)$/);
	if (!found) return { label: 'Event', title };
	return { label: /^speaker/i.test(found[1]) ? 'Speaker event' : found[1], title: found[2] };
}

/** Where a question sits: the day it resolved, else when it was asked, or first forecast for one that does not say. */
export function questionAt(question: Question, forecasts: Forecast[]): string {
	if (settled(question) && question.resolvedAt) return question.resolvedAt;
	return question.at ?? forecasts.filter(f => f.questionId === question.id && f.at).map(f => f.at).sort()[0] ?? question.closes;
}

/** `forum` is whether the whole forum is open to this person (opening.ts); until it is, its posts and members' questions are left out and the rounds stay.
 * A round's questions are answered together on the forum, so while it is open the round is one card, and each question is here once it has its answer.
 * A question that has closed and waits for its answer is left out too: there is nothing to do with it and no news in it yet.
 * Appreciation is in the feed of the person it was sent to alone, until they have opened it (`newlyThanked`). */
export function homeFeed(d: Pick<Database, 'projects' | 'posts' | 'comments' | 'questions' | 'forecasts' | 'thanks'>, person: Person, past: PastEvent[], forum: boolean, now = new Date()): FeedEntry[] {
	const nowIso = now.toISOString();
	return [
		...pulseFeed(d.projects, person).map((one): FeedEntry => ({ kind: 'update', id: `update-${one.project.id}-${one.item.due}`, at: one.item.at, ...one })),
		...past.filter(event => (event.end ?? event.start) < nowIso && thisYear(event, now) && !isDeadline(event.title)).map((event): FeedEntry => {
			const { label, title } = splitTitle(event.title);
			return { kind: 'event', id: `event-${event.id}`, at: event.start, label: event.sort ?? label, event: { ...event, title } };
		}),
		...newlyThanked(d, person, now).map((thanks): FeedEntry => ({ kind: 'thanks', id: `thanks-${thanks.id}`, at: thanks.at, thanks })),
		...(forum ? d.posts.map((post): FeedEntry => ({ kind: 'post', id: `post-${post.id}`, at: post.createdAt, post, comments: d.comments.filter(c => c.postId === post.id).length })) : []),
		...ROUNDS.flatMap((round): FeedEntry[] => {
			const far = progress(d, person, round, now);
			const at = inRound(d.questions, round.id)[0]?.at;
			return far && at ? [{ kind: 'round', id: `round-${round.id}`, at, round, ...far }] : [];
		}),
		...d.questions.filter(q => (q.round ? settled(q) : forum && (settled(q) || q.closes >= nowIso))).map((question): FeedEntry => ({ kind: 'question', id: `question-${question.id}`, at: questionAt(question, d.forecasts), question }))
	].sort((a, b) => b.at.localeCompare(a.at));
}

/** How many of a kind may follow each other, and how far down, in days, something else is looked for to put between them. */
const RUN = 2;
const NEAR = 7 * 864e5;
/** The same entries roughly newest first: after two of a kind, the next thing of another kind comes up if it is from within a week,
 * so each kind stays in date order. With `more` past events still to fetch it stops where one of them could go, so nothing moves
 * once it has been shown. */
export function mixed(entries: FeedEntry[], more = false): FeedEntry[] {
	const left = [...entries];
	const edge = more ? left.filter(entry => entry.kind === 'event').at(-1)?.at ?? '\uffff' : '';
	const out: FeedEntry[] = [];
	while (left.length && left[0].at >= edge) {
		const { kind, at } = left[0];
		let take = 0;
		if (out.length >= RUN && out.slice(-RUN).every(entry => entry.kind === kind)) {
			const other = left.findIndex(entry => entry.kind !== kind);
			const from = Date.parse(at) - NEAR;
			if (other > 0 && left[other].at >= edge && Date.parse(left[other].at) >= from) take = other;
			else if (more && from < Date.parse(edge)) break;
		}
		out.push(...left.splice(take, 1));
	}
	return out;
}
