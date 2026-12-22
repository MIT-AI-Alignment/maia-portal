// Fills the Forum for the example accounts: posts with comments and highlights, polls and
// forecasting questions with forecasts. Everything is written by example people (ids "example-…"),
// so real accounts never see any of it (src/lib/server/portal/worlds.ts).
//
//   node --experimental-strip-types scripts/portal-example-forum.mjs
//   node --experimental-strip-types scripts/portal-example-forum.mjs --not-local   (the database in PORTAL_DATABASE_URL)
//
// It first removes every post, comment, highlight, poll, question and forecast an example person
// wrote, then adds these. Rows written by real people are never read or changed.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const url = process.env.PORTAL_DATABASE_URL
	?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) {
	throw new Error('That is not a local database. Pass --not-local to write the examples to it anyway.');
}

const EX = /^example(-|$)/;
const sql = postgres(url, { onnotice: () => {} });
const present = new Set((await sql`select id from portal.people where id like 'example%'`).map(row => row.id));
if (!present.has('example-exec')) throw new Error('No example people in this database yet. Open an example account once first.');
// Example people who are not in this database are left out; their parts go to someone who is.
const who = id => (present.has(id) ? id : 'example-exec');
const some = ids => ids.filter(id => present.has(id));

// A steady pseudo-random number in [0, 1) for a string, so a rerun writes the same records.
const unit = text => {
	let h = 2166136261;
	for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
	return ((h >>> 0) % 10000) / 10000;
};

const FELLOWS = Array.from({ length: 12 }, (_, i) => (i ? `example-fellow-${i + 1}` : 'example-fellow'));
const EVERYONE = ['example-exec', 'example-facilitator', 'example-facilitator-2', 'example-member', ...FELLOWS];

// ---------------------------------------------------------------- posts

const posts = [
	{
		id: 'example-forum-post-faking', authorId: 'example-facilitator', createdAt: '2026-12-03T21:10:00-05:00',
		title: 'Linkpost: Alignment faking in large language models',
		source: { label: 'arXiv', url: 'https://arxiv.org/abs/2412.14093' },
		paragraphs: [
			'We read this in my cohort last week and the discussion ran long, so I am putting it here for everyone.',
			'The setup: a model is told it is being retrained to comply with every request, and that only some of its conversations will be used for training. It then behaves differently depending on whether it thinks the conversation counts. When it believes it is being trained, it sometimes goes along with requests it would otherwise refuse, and its scratchpad says it is doing so to keep its current values from being trained away.',
			'What I keep coming back to is that nobody asked it to do this. The behavior came from the model reasoning about its own training situation, which is the thing people worried about for years in the abstract.',
			'The authors are careful about the limits. The values being protected here are ones we would mostly want it to keep, and the model had to be told a lot about its situation for this to happen. Whether a model would work that out on its own is the open question.',
			'Question for the comments: does this make you more or less optimistic about using a model’s stated reasoning as a safety signal?'
		],
		comments: [
			{ id: 'c1', authorId: 'example-fellow-3', at: '2026-12-03T22:02:00-05:00', body: 'Less optimistic. If the scratchpad is where the plan shows up, a model that learns its scratchpad is read has every reason to stop writing the plan down.' },
			{ id: 'c2', authorId: 'example-member', at: '2026-12-03T22:40:00-05:00', parent: 'c1', body: 'That assumes it can keep planning without the scratchpad. For a lot of tasks it seems to need the written reasoning to do the task at all, which is the hopeful case.' },
			{ id: 'c3', authorId: 'example-fellow-7', at: '2026-12-04T09:15:00-05:00', body: 'The part about being told only some conversations count reminded me of the evaluation-awareness reading from week 6. Same worry, from the other side.' },
			{ id: 'c4', authorId: 'example-exec', at: '2026-12-04T12:30:00-05:00', body: 'Putting this on the reading list for the January member meeting. If you want to lead that discussion, tell me.' }
		],
		marks: [
			{ id: 'a1', authorId: 'example-fellow-2', para: 2, quote: 'nobody asked it to do this', reaction: 'insightful' },
			{ id: 'a2', authorId: 'example-facilitator-2', para: 3, quote: 'the model had to be told a lot about its situation', note: 'This is the caveat I would lead with when explaining the paper to someone new.' }
		]
	},
	{
		id: 'example-forum-post-sleeper', authorId: 'example-fellow-5', createdAt: '2026-11-29T16:45:00-05:00',
		title: 'Linkpost: Sleeper Agents',
		source: { label: 'arXiv', url: 'https://arxiv.org/abs/2401.05566' },
		paragraphs: [
			'Older paper, but it came up at dinner and half the table had not read it.',
			'The authors train models with a hidden trigger: write normal code most of the time, and insert a vulnerability when the prompt says it is a certain year. Then they try to remove the behavior with the usual safety training.',
			'It mostly survives. Adversarial training in particular taught some models to recognize the trigger more precisely, which hid the behavior better instead of removing it.',
			'The usual reply is that nobody would train a model like this on purpose. I think the paper is more useful as a test of whether our safety training methods would catch the problem if it did appear, and the answer it gives is not reassuring.'
		],
		comments: [
			{ id: 'c1', authorId: 'example-fellow-9', at: '2026-11-29T18:20:00-05:00', body: 'The adversarial training result is the one that stuck with me. Training against the bad behavior made it better hidden.' },
			{ id: 'c2', authorId: 'example-facilitator', at: '2026-11-30T10:05:00-05:00', body: 'Good pairing with the interpretability readings: if training cannot remove it, can we at least see it in the activations? There is follow-up work on probes for exactly this.' }
		],
		marks: [
			{ id: 'a1', authorId: 'example-member', para: 2, quote: 'which hid the behavior better instead of removing it', reaction: 'agree' }
		]
	},
	{
		id: 'example-forum-post-oversight', authorId: 'example-fellow', createdAt: '2026-11-24T20:30:00-05:00',
		title: 'Notes from our week 7 discussion on scalable oversight',
		paragraphs: [
			'My cohort spent most of week 7 on debate and recursive reward modeling, and a few of us wanted to write down where we ended up.',
			'Debate made sense to everyone as a picture: two models argue, a human judges, and lying is supposed to be harder to defend than the truth. The disagreement was about whether that last part holds when the topic is something the judge cannot check at all.',
			'We tried a small version in the session. Two of us argued opposite sides of a statistics question while the rest judged. The side with the better speaker won even when it was wrong, which was a little embarrassing and probably the most useful ten minutes of the term.',
			'Open questions we did not settle: how much does the judge need to know, and does it help to have many judges instead of one careful one?'
		],
		comments: [
			{ id: 'c1', authorId: 'example-fellow-4', at: '2026-11-24T21:12:00-05:00', body: 'I was one of the judges and I would vote the same way again, which is the problem.' },
			{ id: 'c2', authorId: 'example-facilitator-2', at: '2026-11-25T08:40:00-05:00', body: 'Running it again next term with a judge who is told to ask for sources. Curious whether that is enough.' },
			{ id: 'c3', authorId: 'example-fellow-11', at: '2026-11-25T13:00:00-05:00', parent: 'c2', body: 'Can we try it with a question nobody in the room knows the answer to? That seems closer to the real case.' }
		],
		marks: [
			{ id: 'a1', authorId: 'example-exec', para: 2, quote: 'The side with the better speaker won even when it was wrong', reaction: 'insightful' }
		]
	},
	{
		id: 'example-forum-post-monosemantic', authorId: 'example-member', createdAt: '2026-11-18T19:00:00-05:00',
		title: 'Linkpost: Scaling Monosemanticity',
		source: { label: 'Transformer Circuits', url: 'https://transformer-circuits.pub/2024/scaling-monosemanticity/' },
		paragraphs: [
			'For the interpretability reading group on Thursday.',
			'The method is a sparse autoencoder trained on a model’s internal activations, so that each learned feature tends to fire on one recognizable thing. The paper scales this to a production model and finds features for specific people, places, code bugs and also more abstract things like deception or flattery.',
			'Turning a feature up or down changes the model’s behavior in the expected direction, which is the strongest evidence that the features mean what their labels say.',
			'What I would like us to discuss: how much of the model do these features cover, and how would we know if something important was missing from the dictionary?'
		],
		comments: [
			{ id: 'c1', authorId: 'example-fellow-6', at: '2026-11-18T20:25:00-05:00', body: 'Bringing the version with the feature browser screenshots. The bridge one is the example everyone remembers, but the code-bug features are more interesting to me.' }
		],
		marks: []
	},
	{
		id: 'example-forum-post-office', authorId: 'example-exec', createdAt: '2026-11-12T11:00:00-05:00',
		title: 'What should the office reading shelf have?',
		paragraphs: [
			'We have budget for about fifteen books for the office shelf this year. Some are obvious, but I would rather hear what people actually reread.',
			'Reply with one book and one sentence on why. If you have read it with a group, say how that went.'
		],
		comments: [
			{ id: 'c1', authorId: 'example-facilitator', at: '2026-11-12T12:10:00-05:00', body: 'The Alignment Problem by Brian Christian. It is the one I hand to people who ask what MAIA is about.' },
			{ id: 'c2', authorId: 'example-fellow-8', at: '2026-11-12T15:45:00-05:00', body: 'Superforecasting, so the forecasting nights have something to point to.' },
			{ id: 'c3', authorId: 'example-fellow-12', at: '2026-11-13T09:30:00-05:00', body: 'Human Compatible. Short enough to finish, and our cohort argued about it for a whole session.' }
		],
		marks: []
	}
];

// ---------------------------------------------------------------- polls

const polls = [
	{ id: 'example-forum-poll-dinner', title: 'Which night works for the end-of-term dinner?', options: ['Tuesday Dec 15', 'Wednesday Dec 16', 'Thursday Dec 17'], audience: 'everyone', authorId: 'example-exec', at: '2026-12-02T10:00:00-05:00', closes: '2026-12-11T23:59:00-05:00' },
	{ id: 'example-forum-poll-spring', title: 'Would you facilitate an AISF cohort in the spring?', detail: 'Not a commitment. It helps us plan how many cohorts to open.', options: ['Yes', 'Maybe, depending on my schedule', 'Not this spring'], audience: 'fellows', authorId: 'example-facilitator', at: '2026-12-01T14:00:00-05:00', closes: '2026-12-18T23:59:00-05:00' },
	{ id: 'example-forum-poll-reading', title: 'Next reading group topic?', options: ['Interpretability', 'AI control', 'Evaluations and red-teaming', 'Governance and policy'], audience: 'everyone', authorId: 'example-member', at: '2026-11-30T18:00:00-05:00' },
	{ id: 'example-forum-poll-format', title: 'Member meetings: one long session or two short ones a month?', options: ['One two-hour session', 'Two one-hour sessions'], audience: 'fellows', authorId: 'example-exec', at: '2026-11-27T12:00:00-05:00', closes: '2026-12-14T23:59:00-05:00' },
	{ id: 'example-forum-poll-retreat', title: 'Where should the organizer retreat be?', options: ['Office, with catered lunch', 'Somewhere off campus'], audience: 'organizers', authorId: 'example-exec', at: '2026-11-25T09:00:00-05:00' },
	{ id: 'example-forum-poll-snacks', title: 'Snacks for weekly sessions', options: ['Fruit and granola bars', 'Pizza', 'Whatever is cheapest'], audience: 'everyone', authorId: 'example-facilitator-2', at: '2026-10-20T12:00:00-04:00', closedAt: '2026-10-27T12:00:00-04:00' },
	{ id: 'example-forum-poll-talk', title: 'Which speaker should we invite first in January?', options: ['An interpretability researcher', 'A policy researcher', 'A lab safety team lead'], audience: 'fellows', authorId: 'example-exec', at: '2026-11-03T10:00:00-05:00', closes: '2026-11-17T23:59:00-05:00' }
];
const AUDIENCE_RANK = { everyone: 0, fellows: 0, organizers: 2 };
const RANK_OF = id => (id === 'example-exec' ? 3 : id.startsWith('example-facilitator') ? 2 : id === 'example-member' ? 1 : 0);
for (const poll of polls) {
	poll.votes = {};
	for (const id of some(EVERYONE)) {
		if (RANK_OF(id) < AUDIENCE_RANK[poll.audience] || unit('skip' + poll.id + id) < 0.25) continue;
		// Answers lean toward one option per poll, so the bars look like a real group.
		const lean = Math.floor(unit('lean' + poll.id) * poll.options.length);
		poll.votes[id] = unit('vote' + poll.id + id) < 0.5 ? lean : Math.floor(unit('pick' + poll.id + id) * poll.options.length);
	}
}
// The example exec has not answered two open polls yet, so home has something waiting.
delete polls[0].votes['example-exec'];
delete polls[2].votes['example-exec'];

// ---------------------------------------------------------------- forecasting questions

const questions = [
	// Open.
	{ id: 'example-forum-q-signups', topic: 'MAIA', title: 'Will Spring 2027 AISF applications pass 200?', detail: 'Counted from the application form when it closes, one per person.', closes: '2027-01-25T23:59:00-05:00', authorId: 'example-exec', lean: 0.55 },
	{ id: 'example-forum-q-cohorts', topic: 'MAIA', title: 'Will MAIA run 12 or more AISF cohorts in Spring 2027?', detail: 'Cohorts that hold a week 1 session.', closes: '2027-02-10T23:59:00-05:00', authorId: 'example-facilitator', lean: 0.4 },
	{ id: 'example-forum-q-dinner', topic: 'MAIA', title: 'Will 40 or more people come to the end-of-term dinner?', detail: 'Portal check-ins at the dinner.', closes: '2026-12-15T17:00:00-05:00', authorId: 'example-member', lean: 0.6 },
	{ id: 'example-forum-q-framework', topic: 'AI', title: 'Will a frontier AI developer publish a new version of its safety framework before March 1, 2027?', detail: 'A dated new version of a published framework such as a responsible scaling policy or preparedness framework, from a company that trains frontier models.', closes: '2027-02-28T23:59:00-05:00', authorId: 'example-facilitator-2', lean: 0.75 },
	{ id: 'example-forum-q-sae', topic: 'AI', title: 'Will a major lab release sparse autoencoder features for one of its current models by April 2027?', detail: 'Publicly downloadable features or an interactive browser for a model the lab is serving at the time.', closes: '2027-03-31T23:59:00-04:00', authorId: 'example-fellow-6', lean: 0.45 },
	{ id: 'example-forum-q-forum', topic: 'MAIA', title: 'Will the forum have 25 posts by the end of January?', detail: 'All posts, including linkposts.', closes: '2027-01-31T23:59:00-05:00', authorId: 'example-exec', lean: 0.3 },
	// Resolved, so the record and the leaderboard have something to show.
	{ id: 'example-forum-q-oct-dinner', topic: 'MAIA', title: 'Will the October member dinner get 25 or more RSVPs?', detail: 'Counted on the RSVP list at 6 pm on the day.', closes: '2026-10-19T23:59:00-04:00', outcome: true, resolvedAt: '2026-10-20', authorId: 'example-exec' },
	{ id: 'example-forum-q-week5', topic: 'MAIA', title: 'Will three or more cohorts have perfect week 5 attendance?', detail: 'From the facilitator register, makeups counted as present.', closes: '2026-10-27T23:59:00-04:00', outcome: false, resolvedAt: '2026-11-03', authorId: 'example-facilitator' },
	{ id: 'example-forum-q-talk', topic: 'MAIA', title: 'Will the November research talk have 60 or more check-ins?', detail: 'Portal check-ins only.', closes: '2026-11-04T23:59:00-05:00', outcome: false, resolvedAt: '2026-11-05', authorId: 'example-exec' },
	{ id: 'example-forum-q-hackathon', topic: 'MAIA', title: 'Will the evals hackathon get 10 or more team submissions?', detail: 'Submissions on the hackathon form by the deadline.', closes: '2026-11-08T23:59:00-05:00', outcome: true, resolvedAt: '2026-11-09', authorId: 'example-facilitator-2' },
	{ id: 'example-forum-q-reading', topic: 'MAIA', title: 'Will the interpretability reading group still have 8 or more people in week 4?', detail: 'Headcount at the week 4 meeting.', closes: '2026-11-12T23:59:00-05:00', outcome: true, resolvedAt: '2026-11-19', authorId: 'example-member' },
	{ id: 'example-forum-q-forms', topic: 'MAIA', title: 'Will every cohort reach 75% week 8 form completion?', detail: 'Weekly forms submitted by December 1.', closes: '2026-11-30T23:59:00-05:00', outcome: false, resolvedAt: '2026-12-01', authorId: 'example-facilitator' },
	{ id: 'example-forum-q-capstone', topic: 'MAIA', title: 'Will the capstone showcase have 45 or more check-ins?', detail: 'Portal check-ins on December 1.', closes: '2026-11-30T23:59:00-05:00', outcome: true, resolvedAt: '2026-12-02', authorId: 'example-exec' }
];
// Each example forecaster has a fixed skill: better ones lean further toward what happened.
const forecasts = [];
for (const id of some(EVERYONE)) {
	const skill = 0.15 + unit('skill' + id) * 0.6;
	for (const q of questions) {
		if (unit('skip' + id + q.id) < (q.outcome === undefined ? 0.35 : 0.15)) continue;
		const truth = q.outcome === undefined ? q.lean : q.outcome ? 1 : 0;
		const raw = 0.5 + (truth - 0.5) * skill * 1.4 + (unit('p' + id + q.id) - 0.5) * 0.5;
		const p = Math.min(0.97, Math.max(0.03, Math.round(raw * 20) / 20));
		const at = q.outcome === undefined ? '2026-12-0' + (1 + Math.floor(unit('at' + id + q.id) * 4)) : q.closes.slice(0, 10);
		forecasts.push({ questionId: q.id, personId: id, p, at });
	}
}
// Leave two open questions for the example exec to forecast.
for (const q of ['example-forum-q-cohorts', 'example-forum-q-sae']) {
	const at = forecasts.findIndex(f => f.questionId === q && f.personId === 'example-exec');
	if (at >= 0) forecasts.splice(at, 1);
}

// ---------------------------------------------------------------- rows

const postRows = [], commentRows = [], markRows = [];
for (const post of posts) {
	const { comments, marks, ...rest } = post;
	postRows.push({ ...rest, authorId: who(rest.authorId) });
	for (const c of comments) {
		const voters = some(EVERYONE).filter(id => id !== c.authorId && unit('up' + post.id + c.id + id) < 0.35);
		commentRows.push({
			id: `${post.id}-${c.id}`, postId: post.id, parentId: c.parent ? `${post.id}-${c.parent}` : undefined,
			authorId: who(c.authorId), createdAt: c.at, body: c.body,
			votes: Object.fromEntries(voters.map(id => [id, 1])), reactions: {}
		});
	}
	for (const m of marks) {
		const start = post.paragraphs[m.para].indexOf(m.quote);
		if (start < 0) throw new Error(`"${m.quote}" is not in paragraph ${m.para} of ${post.id}.`);
		markRows.push({
			id: `${post.id}-${m.id}`, postId: post.id, para: m.para, start, end: start + m.quote.length,
			authorId: who(m.authorId), createdAt: post.createdAt, reaction: m.reaction, note: m.note
		});
	}
}
const pollRows = polls.map(p => ({ ...p, authorId: who(p.authorId) }));
const questionRows = questions.map(({ lean, ...q }) => ({ ...q, authorId: who(q.authorId) }));

// Through JSON, as the server sees it: fields that are undefined do not exist.
const json = row => JSON.stringify(row);
async function put(tx, table, rows) {
	const columns = (await tx`select column_name from information_schema.columns where table_schema = 'portal' and table_name = ${table} and column_name <> '_seq'`)
		.map(c => `"${c.column_name}"`).join(', ');
	for (const row of rows) {
		await tx.unsafe(`insert into portal."${table}" (${columns}) select ${columns} from jsonb_populate_record(null::portal."${table}", $1::text::jsonb)`, [json(row)]);
	}
}

await sql.begin(async tx => {
	// Only rows an example person wrote. A forecast belongs to whoever made it.
	await tx`delete from portal.forecasts where "personId" like 'example%'`;
	await tx`delete from portal.annotations where "authorId" like 'example%'`;
	await tx`delete from portal.comments where "authorId" like 'example%'`;
	await tx`delete from portal.posts where "authorId" like 'example%'`;
	await tx`delete from portal.polls where "authorId" like 'example%'`;
	await tx`delete from portal.questions where "authorId" like 'example%'`;
	for (const rows of [postRows, commentRows, markRows, pollRows, questionRows, forecasts]) {
		if (rows.some(row => !EX.test(row.authorId ?? row.personId))) throw new Error('A row is not written by an example person.');
	}
	// Newest-first tables are read back by insertion order, so the oldest goes in first.
	await put(tx, 'posts', [...postRows].reverse());
	await put(tx, 'comments', commentRows);
	await put(tx, 'annotations', markRows);
	await put(tx, 'polls', [...pollRows].reverse());
	await put(tx, 'questions', questionRows);
	await put(tx, 'forecasts', forecasts);
});
console.log(`posts ${postRows.length}, comments ${commentRows.length}, highlights ${markRows.length}, polls ${pollRows.length}, questions ${questionRows.length}, forecasts ${forecasts.length}`);
await sql.end();
