// The browser demo's data: the example data (seed.ts) without its made-up forum. Posts, polls, forecasting questions and
// forecasts nobody wrote looked like real ones on Home and the leaderboard, so only the rounds' own questions stay, unanswered.
// The tests still use them from the seed.
import { seed } from './seed.ts';
import type { Database } from './model.ts';

/** `d` without the forum records that came from the example data; anything written in the demo since then stays. */
export function withoutForum(d: Database, example: Database = seed()): Database {
	const ids = (rows: { id: string }[]) => new Set(rows.map(row => row.id));
	const posts = ids(example.posts), polls = ids(example.polls), comments = ids(example.comments), marks = ids(example.annotations);
	const questions = ids(example.questions.filter(q => !q.round));
	const made = new Set(example.forecasts.map(f => JSON.stringify([f.questionId, f.personId, f.p, f.at])));
	return {
		...d,
		posts: d.posts.filter(post => !posts.has(post.id)),
		comments: d.comments.filter(one => !comments.has(one.id) && !posts.has(one.postId)),
		annotations: d.annotations.filter(one => !marks.has(one.id) && !posts.has(one.postId)),
		polls: d.polls.filter(poll => !polls.has(poll.id)),
		questions: d.questions.filter(q => !questions.has(q.id)),
		forecasts: d.forecasts.filter(f => !questions.has(f.questionId) && !made.has(JSON.stringify([f.questionId, f.personId, f.p, f.at])))
	};
}

/** What the demo starts from, or `saved`, the copy kept in this browser, with any kinds of records and rounds added since. */
export function demo(saved?: Database): Database {
	const example = seed();
	if (!saved) return withoutForum(example, example);
	const added = example.questions.filter(q => q.round && !saved.questions.some(old => old.id === q.id));
	return withoutForum({ ...example, ...saved, questions: [...saved.questions, ...added] }, example);
}
