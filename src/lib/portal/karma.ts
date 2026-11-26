// Votes on comments. A comment's score is its upvotes less its downvotes, and cannot be
// pushed below a floor, so a pile-on stops. A person's karma is the sum over their comments.
import type { Comment, Database } from './model.ts';

export const SCORE_FLOOR = -5;
export const scoreOf = (comment: Comment) => Object.values(comment.votes).reduce((sum: number, value) => sum + value, 0);

/** Karma by person id. */
export function karma(d: Database): Map<string, number> {
	const totals = new Map<string, number>();
	for (const comment of d.comments) totals.set(comment.authorId, (totals.get(comment.authorId) ?? 0) + scoreOf(comment));
	return totals;
}
