// Example data for the portal prototype. Every person, comment, application and
// number here is invented. Do not replace it with real member or applicant records:
// this repository is public.
import { valueAt } from './rounds.ts';
import { QUESTIONS as ROUND_QUESTIONS } from './rounds/welcome-2027.ts';
import type {
	Annotation, Application, PollAudience, CardStatus, Cohort, Comment, Database, Forecast, Project, Meeting, PairingRound,
	Person, Poll, PortalEvent, Post, Question, ReactionKey, RegisterEntry, Role, WeeklyForm
} from './model.ts';
import { OPERATIONS, inAudience, weekRange } from './model.ts';
import { pairFellows } from './pairing.ts';
import { iconFor } from './projects.ts';

// Small deterministic hash so the example data is identical on every load.
function unit(key: string): number {
	let h = 2166136261;
	for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
	return ((h >>> 0) % 10000) / 10000;
}

const person = (id: string, name: string, role: Person['role'], year: string, course: string, cohortId?: string): Person =>
	({ id, name, email: `${id}@mit.edu`, role, year, course, cohortId, joined: role === 'fellow' ? '2026-09-28' : '2025-09-10' });

const people: Person[] = [
	person('mokafor', 'Maya Okafor', 'exec', "Bachelor's 2027", '6-4'),
	person('dreyes', 'Daniel Reyes', 'exec', 'PhD 2028', 'EECS'),
	person('tlindq', 'Theo Lindqvist', 'organizer', "Bachelor's 2028", '18-C'),
	person('hsato', 'Hana Sato', 'organizer', "Bachelor's 2027", '6-3'),
	person('kmensah', 'Kofi Mensah', 'organizer', "Bachelor's 2028", '6-4'),
	person('ivarga', 'Ines Varga', 'organizer', 'PhD', 'BCS'),
	person('praman', 'Priya Raman', 'member', "Bachelor's 2029", '6-4'),
	person('jabiola', 'Jonah Abiola', 'member', "Bachelor's 2028", '8'),
	person('wzhao', 'Wen Zhao', 'member', 'MEng 2027', '6-3'),
	person('nhaddad', 'Noor Haddad', 'member', "Bachelor's 2027", '17'),
	person('lferrei', 'Lucas Ferreira', 'member', "Bachelor's 2029", '18'),
	person('swhit', 'Sam Whitlock', 'fellow', "Bachelor's 2030", 'Undeclared', 'U01'),
	person('emarch', 'Elena Marchetti', 'fellow', "Bachelor's 2029", '6-3', 'U01'),
	person('aosei', 'Abena Osei', 'fellow', "Bachelor's 2030", '6-4', 'U01'),
	person('rgupta', 'Rohan Gupta', 'fellow', "Bachelor's 2028", '18', 'U01'),
	person('cnguyen', 'Chloe Nguyen', 'fellow', "Bachelor's 2029", '6-9', 'U02'),
	person('mbauer', 'Matthias Bauer', 'fellow', "Bachelor's 2030", '8', 'U02'),
	person('tadeyem', 'Tolu Adeyemi', 'fellow', "Bachelor's 2028", '6-4', 'U02'),
	person('ykim', 'Yuna Kim', 'fellow', "Bachelor's 2029", '14', 'U03'),
	person('fromero', 'Felipe Romero', 'fellow', "Bachelor's 2030", '6-3', 'U03'),
	person('gsingh', 'Gurleen Singh', 'fellow', "Bachelor's 2027", '2', 'U03'),
	person('bcohen', 'Ben Cohen', 'fellow', "Bachelor's 2030", '18-C', 'U03'),
	person('azhou', 'Alice Zhou', 'fellow', 'PhD', 'EECS', 'G01'),
	person('omartin', 'Oscar Martin', 'fellow', 'MEng 2027', '6-4', 'G01'),
	person('lpetrov', 'Lena Petrova', 'fellow', 'PhD', 'Physics', 'G01')
];

// A past member who sat out the fall: an affiliate until the spring check-in brings them back.
for (const p of people) if (p.id === 'lferrei') p.active = false;

// Organizers hold office card access; two are still part-way through the process.
const cards: Record<string, CardStatus> = { mokafor: 'active', dreyes: 'active', tlindq: 'active', hsato: 'active', kmensah: 'approved', ivarga: 'requested' };
for (const p of people) if (cards[p.id]) p.card = cards[p.id];
// What a few of them cannot eat, for the Operations page, and the organizer who orders the food.
const dietary: Record<string, string> = { hsato: 'Vegetarian', praman: 'Vegetarian, no eggs', swhit: 'Peanut allergy', aosei: 'Halal', tadeyem: 'Gluten-free', gsingh: 'Vegetarian', azhou: 'Shellfish allergy' };
for (const p of people) if (dietary[p.id]) p.dietary = dietary[p.id];
people.find(p => p.id === 'kmensah')!.titles = [OPERATIONS];
// The terms some of them held each role, as MAIA People lists them.
const terms: Record<string, Person['terms']> = {
	mokafor: { exec: ['Fall 2026'], organizer: ['Spring 2026', 'Fall 2025'], member: ['Spring 2025'] },
	hsato: { organizer: ['Fall 2026', 'Spring 2026'], member: ['Fall 2025'] },
	jabiola: { member: ['Fall 2026', 'Fall 2025'] },
	lferrei: { member: ['Spring 2026'] }
};
for (const p of people) if (terms[p.id]) p.terms = terms[p.id];
// Finishing a semester early: class of 2028, graduating in December 2027.
Object.assign(people.find(p => p.id === 'kmensah')!, { gradYear: 2027, gradTerm: 'December' });
const bios: Record<string, string> = {
	mokafor: 'Working on evaluations for long-horizon agents. Happy to talk about getting into research as an undergraduate.',
	dreyes: 'PhD student in EECS working on mechanistic interpretability of small language models.',
	hsato: 'Runs the Tuesday reading group. Interested in scalable oversight and debate.',
	jabiola: 'Physics major curious about how training dynamics shape what models learn.',
	praman: 'Building tools for red-teaming chat models.'
};
for (const p of people) if (bios[p.id]) p.bio = bios[p.id];
people.find(p => p.id === 'hsato')!.bioAt = '2026-09-14';

const cohorts: Cohort[] = [
	{ id: 'U01', day: 1, time: '19:00', room: '26-142', track: 'Undergraduate', facilitatorIds: ['tlindq'], capacity: 6 },
	{ id: 'U02', day: 2, time: '17:00', room: '4-146', track: 'Undergraduate', facilitatorIds: ['hsato'], capacity: 6 },
	{ id: 'U03', day: 3, time: '19:30', room: '26-142', track: 'Undergraduate', facilitatorIds: ['kmensah'], capacity: 6 },
	{ id: 'G01', day: 4, time: '18:00', room: '32-124', track: 'Graduate', facilitatorIds: ['ivarga', 'dreyes'], capacity: 5 }
];

const events: PortalEvent[] = [
	{ id: 'e-dinner-oct', title: 'Member dinner', start: '2026-10-20T18:30:00-04:00', end: '2026-10-20T20:30:00-04:00', location: 'MAIA office', audience: 'members', source: 'portal' },
	{ id: 'e-rg-oct', title: 'Reading group: evaluation awareness', start: '2026-10-29T19:00:00-04:00', end: '2026-10-29T20:30:00-04:00', location: 'MAIA office', audience: 'members', source: 'portal' },
	{ id: 'e-talk-nov', title: 'Research talk: monitoring chains of thought', start: '2026-11-05T17:00:00-05:00', end: '2026-11-05T18:15:00-05:00', location: '32-155', audience: 'everyone', source: 'portal' },
	{ id: 'e-dinner-nov', title: 'Member dinner', start: '2026-11-12T18:30:00-05:00', end: '2026-11-12T20:30:00-05:00', location: 'MAIA office', audience: 'members', source: 'portal' },
	{ id: 'e-rg-nov', title: 'Reading group: scalable oversight', start: '2026-11-19T19:00:00-05:00', end: '2026-11-19T20:30:00-05:00', location: 'MAIA office', audience: 'members', source: 'portal' },
	{ id: 'e-rg-perplexity', title: 'Reading group: “Perplexity and Intelligence”', start: '2026-11-24T19:00:00-05:00', end: '2026-11-24T20:30:00-05:00', location: 'MAIA office', description: 'Discussion of the forum linkpost. Skim the thread and bring one disagreement.', audience: 'members', source: 'portal' },
	{ id: 'e-capstone', title: 'AISF capstone showcase', start: '2026-12-01T18:00:00-05:00', end: '2026-12-01T20:00:00-05:00', location: '32-123', description: 'Fellows present their final projects. Friends welcome.', audience: 'everyone', source: 'portal' },
	{ id: 'e-dinner-dec', title: 'Member dinner', start: '2026-12-03T18:30:00-05:00', end: '2026-12-03T20:30:00-05:00', location: 'MAIA office', audience: 'members', source: 'portal' },
	{ id: 'e-forecast-night', title: 'Forecasting night', start: '2026-12-08T19:00:00-05:00', end: '2026-12-08T20:30:00-05:00', location: 'MAIA office', description: 'We resolve the November questions together and write the January set.', audience: 'fellows', source: 'portal' },
	{ id: 'e-planning', title: 'Spring planning', start: '2026-12-10T17:00:00-05:00', end: '2026-12-10T18:30:00-05:00', location: 'MAIA office', audience: 'organizers', source: 'portal' },
	{ id: 'e-social-dec', title: 'End-of-term social', start: '2026-12-15T19:00:00-05:00', end: '2026-12-15T21:30:00-05:00', location: 'Location to be announced', audience: 'everyone', source: 'portal' }
];

const allowed = (event: PortalEvent, p: Person) =>
	event.audience === 'everyone' || event.audience === 'fellows' ||
	(event.audience === 'members' && p.role !== 'fellow') ||
	(event.audience === 'organizers' && (p.role === 'organizer' || p.role === 'exec'));

const NOW = '2026-11-23T12:00:00-05:00';
const checkins: Record<string, string[]> = {};
const rsvps: Record<string, string[]> = {};
for (const event of events) {
	const going = people.filter(p => allowed(event, p) && unit(event.id + p.id) < 0.62).map(p => p.id);
	if (event.start < NOW) checkins[event.id] = going;
	else rsvps[event.id] = going.filter(id => unit('rsvp' + event.id + id) < 0.7);
}

const post: Post = {
	id: 'perplexity-and-intelligence',
	title: 'Linkpost: “Perplexity and Intelligence” (Jakub Pachocki, OpenAI)',
	authorId: 'praman',
	createdAt: '2026-11-22T21:10:00-05:00',
	source: { label: 'openai.com', url: 'https://openai.com/index/perplexity-and-intelligence/', date: '2026-11-22' },
	paragraphs: [
		'OpenAI’s chief scientist published a post yesterday arguing that one number, how well a model predicts the next token on held-out text, tracks general capability closely enough to anchor shared safety standards. This is my summary for Tuesday’s reading group. Please read the original; I have compressed a lot.',
		'The starting claim is that modern AI is mostly one simple, poorly understood process: train a predictor (equivalently, a compressor) on a very large corpus. If that is right, progress on compression is the thing to watch, and perplexity, or cross-entropy loss, measures it directly. Lower is better.',
		'He ties past capability jumps to loss levels on an internal held-out set drawn from OpenAI’s own codebase. GPT-3.5 sat at about 0.99 log-perplexity and made fluent conversation possible. GPT-4, at about 0.91, could reason step by step. Below 0.8, he says, transformative capabilities showed up in cybersecurity and mathematics, and nobody knew in advance that they would appear at those levels.',
		'The post separates building a model, where emergent abilities are hard to predict, from eliciting them afterwards. Its example is mathematics: OpenAI has posed open problems to its models for more than a year, and notable results started arriving once a model reached about 0.76.',
		'He expects AI contributions to pretraining research to cause a step change, and says a sudden run of pretraining advances is plausible as soon as 2027. He also expects AI to help with alignment and monitoring, but does not expect that help to keep pace.',
		'The proposal: frontier developers agree on common limits defined by perplexity and other measurements, and commit not to cross a limit until a concrete milestone in understanding and monitoring model behavior is met, for example a successor to chain-of-thought monitors. No limit value is named. He does say the window of roughly 0.68 to 0.70 should be expected to bring further transformative capabilities.',
		'He lists four problems with his own proposal. Labs evaluate on different datasets and data mixtures, so numbers are hard to compare. Perplexity does not map onto any task people care about. Chain-of-thought reasoning raises capability a great deal without lowering perplexity. And the entropy floor is unknown: gains shrink as you approach it but may still matter.',
		'Open questions he leaves: what appears in the 0.68 to 0.70 window, whether we would even be testing for it, and whether a monitoring method can be built that survives models becoming more aware of being evaluated.'
	]
};

// Annotations are located by quoting the paragraph text, so edits to the summary
// above cannot silently shift them.
function annotate(id: string, authorId: string, para: number, quote: string, extra: { reaction?: ReactionKey; note?: string }, at: string): Annotation {
	const start = post.paragraphs[para].indexOf(quote);
	if (start < 0) throw new Error(`Seed annotation ${id} does not match paragraph ${para}`);
	return { id, postId: post.id, para, start, end: start + quote.length, authorId, createdAt: at, ...extra };
}

const annotations: Annotation[] = [
	annotate('a1', 'wzhao', 2, 'an internal held-out set drawn from OpenAI’s own codebase', { note: 'A code-only eval set seems like a strange yardstick for “general” capability. He admits GPT-2 and GPT-3 look worse on it than they were.' }, '2026-11-22T22:02:00-05:00'),
	annotate('a2', 'jabiola', 2, 'nobody knew in advance that they would appear at those levels', { reaction: 'crux' }, '2026-11-22T22:40:00-05:00'),
	annotate('a3', 'ivarga', 5, 'No limit value is named.', { reaction: 'evidence' }, '2026-11-23T08:15:00-05:00'),
	annotate('a4', 'emarch', 6, 'Chain-of-thought reasoning raises capability a great deal without lowering perplexity.', { reaction: 'insightful' }, '2026-11-23T09:01:00-05:00'),
	annotate('a5', 'nhaddad', 5, 'commit not to cross a limit until a concrete milestone', { note: 'Who verifies this? The number comes from each lab’s private eval set.' }, '2026-11-23T09:30:00-05:00'),
	annotate('a6', 'tlindq', 4, 'plausible as soon as 2027', { reaction: 'unclear' }, '2026-11-23T10:12:00-05:00')
];

const comment = (id: string, authorId: string, at: string, body: string, extra: Partial<Comment> = {}): Comment => ({
	id, postId: post.id, authorId, createdAt: at, body, votes: {}, reactions: {}, ...extra
});
const votes = (up: string[], down: string[] = []): Comment['votes'] =>
	Object.fromEntries([...up.map(id => [id, 1]), ...down.map(id => [id, -1])]);

const comments: Comment[] = [
	comment('c1', 'wzhao', '2026-11-22T22:05:00-05:00',
		'The comparability problem is bigger than the post lets on. Log-perplexity depends on the tokenizer and on what is in the eval set. Two labs could report the same number for models that are far apart, or the reverse. A shared limit needs a shared, sealed dataset, and I do not see who would hold it.',
		{ votes: votes(['praman', 'jabiola', 'ivarga', 'emarch', 'mokafor', 'swhit']), reactions: { insightful: ['praman', 'ivarga'], agree: ['jabiola', 'emarch', 'swhit'] } }),
	comment('c2', 'ivarga', '2026-11-22T22:31:00-05:00',
		'Agreed on the dataset. A third party could hold a held-out set and run the evals inside each lab, like sealed benchmarks elsewhere. The harder part is that the set has to stay unseen for years while every lab is training on everything it can find.',
		{ parentId: 'c1', votes: votes(['wzhao', 'praman', 'nhaddad']), reactions: { agree: ['wzhao'] } }),
	comment('c3', 'jabiola', '2026-11-22T22:48:00-05:00',
		'What I keep coming back to: if capabilities appear at loss levels nobody predicted, then a limit set today is a guess about where the next surprise is. That argues for a conservative limit, and the post gives no number.',
		{ quote: 'nobody knew in advance that they would appear at those levels', votes: votes(['tlindq', 'emarch', 'kmensah', 'nhaddad', 'azhou']), reactions: { crux: ['tlindq', 'azhou'], agree: ['kmensah'] } }),
	comment('c4', 'nhaddad', '2026-11-23T09:36:00-05:00',
		'From the policy side, the appeal is that this is one scalar a regulator can ask for. The weakness is the same thing. Compute thresholds had this problem: easy to write into a rule, then easy to route around once the rule existed. Chain of thought already raises capability without moving the number.',
		{ votes: votes(['mokafor', 'dreyes', 'praman', 'wzhao'], ['lferrei']), reactions: { insightful: ['mokafor', 'dreyes'], disagree: ['lferrei'] } }),
	comment('c5', 'lferrei', '2026-11-23T10:02:00-05:00',
		'I think that undersells it. Compute thresholds measured an input. This measures an output of training that is expensive to fake downward: you cannot easily make a model look worse at prediction without making it worse. Sandbagging on the eval is the real risk, and that is checkable with the weights.',
		{ parentId: 'c4', votes: votes(['jabiola', 'swhit'], ['nhaddad']), reactions: { disagree: ['nhaddad'], insightful: ['jabiola'] } }),
	comment('c6', 'swhit', '2026-11-23T10:40:00-05:00',
		'Fellow question, sorry if basic: why log-perplexity on code specifically? Is that just what OpenAI happened to have been tracking since GPT-3.5?',
		{ votes: votes(['hsato', 'emarch']), reactions: {} }),
	comment('c7', 'hsato', '2026-11-23T10:55:00-05:00',
		'Not basic. As far as I can tell, yes: it is the set they have used consistently, which is what makes the historical comparison possible. It also means the curve says less about models that are weak at code for unrelated reasons. We cover this trade-off in Week 6 if you want the longer version.',
		{ parentId: 'c6', votes: votes(['swhit', 'praman', 'kmensah']), reactions: { agree: ['kmensah'] } }),
	comment('c8', 'dreyes', '2026-11-23T11:20:00-05:00',
		'Takes I would like to see forecast rather than argued: does a second lab publish comparable numbers by the end of December, and does anyone name a first limit? I added both to Forecasting.',
		{ votes: votes(['mokafor', 'tlindq', 'wzhao', 'jabiola', 'azhou', 'cnguyen']), reactions: { agree: ['tlindq', 'cnguyen'] } })
];

const questions: Question[] = [
	{ id: 'q-dinner', topic: 'MAIA', title: 'Will the October member dinner get 25 or more RSVPs?', detail: 'Counted on the RSVP list at 6 pm on the day.', closes: '2026-10-19T23:59:00-04:00', outcome: true, resolvedAt: '2026-10-20' },
	{ id: 'q-rg', topic: 'MAIA', title: 'Will the October reading group run past 9 pm?', detail: 'Resolved by whoever locks the office.', closes: '2026-10-28T23:59:00-04:00', outcome: true, resolvedAt: '2026-10-29' },
	{ id: 'q-perfect', topic: 'MAIA', title: 'Will at least three cohorts have perfect Week 5 attendance?', detail: 'From the facilitator register, makeups counted as present.', closes: '2026-10-27T23:59:00-04:00', outcome: false, resolvedAt: '2026-11-03' },
	{ id: 'q-talk', topic: 'MAIA', title: 'Will the November research talk have 60 or more check-ins?', detail: 'Portal check-ins only.', closes: '2026-11-04T23:59:00-05:00', outcome: false, resolvedAt: '2026-11-05' },
	{ id: 'q-match', topic: 'MAIA', title: 'Will Hermes mentor matching finish by November 15?', detail: 'Resolves yes when every admitted fellow has a confirmed mentor.', closes: '2026-11-08T23:59:00-05:00', outcome: true, resolvedAt: '2026-11-15' },
	{ id: 'q-forum', topic: 'MAIA', title: 'Will the forum pass 50 comments by November 20?', detail: 'All posts combined.', closes: '2026-11-13T23:59:00-05:00', outcome: false, resolvedAt: '2026-11-20' },
	{ id: 'q-second-lab', topic: 'AI', title: 'Will a second frontier lab publish its own log-perplexity figures by December 31?', detail: 'A public post or paper from a frontier developer other than OpenAI reporting pretraining log-perplexity for a named model.', closes: '2026-12-20T23:59:00-05:00' },
	{ id: 'q-first-limit', topic: 'AI', title: 'Will OpenAI name a specific first perplexity limit by December 31?', detail: 'A numeric threshold stated as a proposed or adopted limit. The 0.68 to 0.70 “window” in the original post does not count.', closes: '2026-12-20T23:59:00-05:00' },
	{ id: 'q-endorse', topic: 'AI', title: 'Will three or more frontier developers publicly back common limits by December 31?', detail: 'Official statements from the companies, not individual employees.', closes: '2026-12-20T23:59:00-05:00' },
	{ id: 'q-below-70', topic: 'AI', title: 'Will OpenAI disclose a model below 0.70 log-perplexity by December 31?', detail: 'On the same internal held-out set the post describes.', closes: '2026-12-20T23:59:00-05:00' },
	{ id: 'q-week8', topic: 'MAIA', title: 'Will every cohort reach 75% Week 8 form completion?', detail: 'Portal weekly forms submitted by December 1.', closes: '2026-11-30T23:59:00-05:00' },
	{ id: 'q-capstone', topic: 'MAIA', title: 'Will the capstone showcase have 45 or more check-ins?', detail: 'Portal check-ins on December 1.', closes: '2026-11-30T23:59:00-05:00' },
	{ id: 'q-spring', topic: 'MAIA', title: 'Will Spring 2027 AISF interest sign-ups pass 150 by December 31?', detail: 'Interest form responses, deduplicated by email.', closes: '2026-12-20T23:59:00-05:00' },
	{ id: 'q-first-meeting', topic: 'MAIA', title: 'Will the first member meeting of the spring have 40 or more check-ins?', detail: 'Portal check-ins by the end of the meeting.', closes: '2027-02-08T23:59:00-05:00', at: '2026-12-19T15:00:00-05:00', authorId: 'praman' }
];

// Each example forecaster gets a fixed skill; better forecasters lean further toward what happened.
const forecasts: Forecast[] = [];
for (const p of people) {
	const skill = 0.15 + unit('skill' + p.id) * 0.6;
	for (const q of questions) {
		if (unit('skip' + p.id + q.id) < (q.outcome === undefined ? 0.45 : 0.25)) continue;
		const noise = unit('p' + p.id + q.id);
		const truth = q.outcome === undefined ? unit('lean' + q.id) : q.outcome ? 1 : 0;
		const raw = 0.5 + (truth - 0.5) * skill * 1.4 + (noise - 0.5) * 0.5;
		const probability = Math.min(0.97, Math.max(0.03, Math.round(raw * 20) / 20));
		forecasts.push({ questionId: q.id, personId: p.id, p: probability, at: q.at ?? q.closes.slice(0, 10) });
	}
}

// The first round, Welcome to 2027: most organizers and members have answered it, the example exec and a few others have not finished.
for (const [n, p] of people.filter(p => p.role !== 'fellow').entries()) {
	const spread = 0.05 + unit('spread' + p.id) * 0.13;
	for (const [i, q] of ROUND_QUESTIONS.entries()) {
		if ((p.role === 'exec' || n % 6 === 5) && i % 3 === 1) continue;
		const place = Math.min(0.96, Math.max(0.04, 0.2 + unit('lean27' + q.id) * 0.5 + (unit('p27' + p.id + q.id) - 0.5) * 0.45));
		forecasts.push({ questionId: q.id, personId: p.id, at: '2026-12-23', ...(q.ask ? { p: valueAt(q.ask, place), low: valueAt(q.ask, place - spread), high: valueAt(q.ask, place + spread * 1.3) } : { p: Math.round(place * 20) / 20 }) });
	}
}
questions.push(...ROUND_QUESTIONS);

const fellows = people.filter(p => p.role === 'fellow');
const forms: WeeklyForm[] = [];
const register: RegisterEntry[] = [];
const takeaways = [
	'The distinction between outer and inner alignment finally clicked.',
	'I had not thought about evaluation awareness as its own problem.',
	'Arguing the other side in the debate exercise changed my estimate.',
	'Interpretability results are narrower than the headlines suggest.',
	'Control and alignment are different bets and I had been merging them.'
];
for (const fellow of fellows) {
	const reliability = 0.72 + unit('rel' + fellow.id) * 0.26;
	for (let week = 1; week <= 7; week++) {
		const attended = unit(`att${fellow.id}${week}`) < reliability;
		const facilitator = cohorts.find(c => c.id === fellow.cohortId)!.facilitatorIds[0];
		register.push({ personId: fellow.id, week, status: attended ? 'present' : unit(`exc${fellow.id}${week}`) < 0.4 ? 'excused' : 'absent', by: facilitator });
		if (attended && unit(`form${fellow.id}${week}`) < 0.88) {
			const score = (key: string) => 5 + Math.floor(unit(key + fellow.id + week) * 3);
			forms.push({
				id: `f-${fellow.id}-${week}`, personId: fellow.id, week, cohortId: fellow.cohortId!,
				session: score('s'), readings: score('r') - (unit('rd' + fellow.id + week) < 0.3 ? 1 : 0), facilitation: score('f'),
				takeaway: takeaways[Math.floor(unit('t' + fellow.id + week) * takeaways.length)], improve: '',
				at: weekRange(week).end.toISOString().slice(0, 10)
			});
		}
	}
}

const applicant = (id: string, name: string, year: string, course: string, track: Application['track'], mlBackground: number, decision?: Application['decision'], cohortId?: string): Application =>
	({ id, name, email: `${id}@mit.edu`, year, course, track, mlBackground, decision, cohortId, submittedAt: `2026-09-${String(10 + Math.floor(unit(id) * 13)).padStart(2, '0')}` });

const applications: Application[] = [
	...fellows.map(f => applicant(f.id, f.name, f.year, f.course, f.cohortId === 'G01' ? 'Graduate' : 'Undergraduate', 1 + Math.floor(unit('ml' + f.id) * 5), unit('wa' + f.id) < 0.25 ? 'Advanced' : 'Accept', f.cohortId)),
	{ ...applicant('pdubois', 'Pascal Dubois', "Bachelor's 2028", '6-3', 'Undergraduate', 4, 'Spring accept'), detail: { university: 'MIT', files: [{ name: 'Pascal Dubois résumé.pdf', url: '/portal-demo/sample-resume-1.pdf' }], answers: [{ label: 'Why do you want to join AISF?', text: 'I have been reading about interpretability and want a structured way to go deeper with others.' }, { label: 'What do you hope to get out of it?', text: 'A clearer sense of which open problems I could work on next summer.' }] } },
	applicant('skhan', 'Sana Khan', "Bachelor's 2030", 'Undeclared', 'Undergraduate', 1, 'Spring accept'),
	applicant('jwright', 'Jordan Wright', "Bachelor's 2027", '15', 'Undergraduate', 2, 'Reapply'),
	{ ...applicant('mtanaka', 'Mei Tanaka', 'PhD', 'Math', 'Graduate', 5, 'Distance'), detail: { university: 'MIT', files: [{ name: 'Mei Tanaka CV.pdf', url: '/portal-demo/sample-resume-2.pdf' }], answers: [{ label: 'Why do you want to join AISF?', text: 'My thesis is on optimization, and I want to understand where it meets alignment research.' }] } },
	applicant('dolsen', 'Dag Olsen', "Bachelor's 2029", '6-4', 'Undergraduate', 3),
	applicant('vcastro', 'Valeria Castro', 'MEng 2027', '6-3', 'Graduate', 4)
];

const base = { requestIds: [], inactiveIds: [], links: [], pages: [], open: true, status: 'active' as const, icon: '' };
const drafts: Project[] = [
	{
		...base, id: 'p-curriculum', name: 'AISF curriculum', visibility: 'organizers', proposedBy: 'tlindq', createdAt: '2026-08-20T15:00:00.000Z',
		summary: 'Choosing and editing the weekly readings, and writing the facilitator guide for each session.',
		leadIds: ['tlindq'], contributorIds: ['ivarga', 'hsato'],
		// Written before the biweekly dates start in spring, so home's feed has something to show.
		pulse: [
			{ due: '2026-12-07', text: 'All eight weeks of readings are final and the facilitator guides are in the Drive folder.\n\nNext: go through the fellows’ feedback and pick what to swap out for spring.', by: 'tlindq', at: '2026-12-06T21:20:00.000Z', hearts: ['hsato', 'praman', 'mokafor'] },
			{ due: '2026-11-21', text: 'Week 8 is drafted. Weeks 6 and 7 got shorter readings after fellows said they ran long.', by: 'tlindq', at: '2026-11-20T23:05:00.000Z', hearts: ['ivarga'] }
		],
		links: [{ label: 'Public curriculum', url: 'https://mitaialignment.org/aisf/' }],
		log: [
			{ id: 'l1', authorId: 'tlindq', date: '2026-11-21', hours: 3, text: 'week 8 curriculum', at: '2026-11-21T22:10:00.000Z' },
			{ id: 'l2', authorId: 'ivarga', date: '2026-11-16', hours: 2, text: 'week 7 feedback notes', at: '2026-11-16T18:00:00.000Z' },
			{ id: 'l3', authorId: 'tlindq', date: '2026-11-09', hours: 2.5, text: 'week 7 curriculum', at: '2026-11-09T20:30:00.000Z' },
			{ id: 'l8', authorId: 'hsato', date: '2026-11-02', hours: 1.5, text: 'week 6 facilitator guide', at: '2026-11-02T19:00:00.000Z' }
		]
	},
	{
		...base, id: 'p-facilitation', name: 'AISF facilitation', visibility: 'organizers', tool: 'aisf', proposedBy: 'tlindq', createdAt: '2026-08-20T15:00:00.000Z',
		summary: 'Running the weekly cohort sessions: attendance, make-ups, and keeping fellows engaged.',
		leadIds: ['tlindq'], contributorIds: ['hsato', 'kmensah', 'ivarga', 'dreyes'],
		// Sessions count three hours each on their own; this is for anything besides.
		log: [{ id: 'l5', authorId: 'kmensah', date: '2026-11-12', hours: 1, text: 'followed up with fellows who missed two weeks', at: '2026-11-12T23:00:00.000Z' }]
	},
	{
		...base, id: 'p-speakers', name: 'Speaker events', visibility: 'organizers', proposedBy: 'kmensah', createdAt: '2026-09-11T18:00:00.000Z',
		summary: 'Guest talks: inviting speakers, booking rooms and getting people in the door.',
		leadIds: ['kmensah'], contributorIds: ['lferrei'], requestIds: ['praman'],
		pulse: [
			{ due: '2026-12-07', text: 'The January speaker is confirmed for the 21st in 32-155.\n\nNext: invite two people for February. Suggestions are welcome on the form.', by: 'kmensah', at: '2026-12-06T18:40:00.000Z', hearts: ['lferrei', 'praman'] }
		],
		updates: [
			{ id: 'u1', by: 'lferrei', at: '2026-12-11T19:30:00.000Z', text: 'Posters for the January talk are printed. They are in the office by the whiteboard if you want to put some up.' },
			{ id: 'u2', by: 'kmensah', at: '2026-12-09T16:10:00.000Z', text: '32-155 holds 120 and we booked it until 9, so there is time for questions after.' }
		],
		facts: { slack: 'team-speakers', drive: 'https://drive.google.com/drive/folders/0SpeakerEventsFolder' },
		links: [{ label: 'Speaker wishlist', url: 'https://example.com/speaker-wishlist' }],
		log: [
			{ id: 'l6', authorId: 'kmensah', date: '2026-11-20', hours: 1.5, text: 'Confirmed the January speaker and booked 32-155.', at: '2026-11-20T17:00:00.000Z' },
			{ id: 'l7', authorId: 'lferrei', date: '2026-11-06', hours: 1, text: 'Postered the Infinite Corridor for the November talk.', at: '2026-11-06T15:00:00.000Z' }
		]
	},
	{
		...base, id: 'p-retreat', name: 'Spring member retreat', status: 'proposed', visibility: 'organizers', proposedBy: 'nhaddad', createdAt: '2026-11-22T16:00:00.000Z',
		summary: 'A weekend away in February for members: one day of talks, one day of nothing in particular.',
		leadIds: ['nhaddad'], contributorIds: [], log: []
	}
];
// A table and a form on one project, so both kinds of page can be seen at once.
drafts.find(p => p.id === 'p-speakers')!.pages = [
	{
		id: 'pg-wishlist', title: 'Speaker wishlist', kind: 'table',
		columns: [
			{ id: 'c-name', name: 'Speaker', type: 'text' }, { id: 'c-topic', name: 'Topic', type: 'text' },
			{ id: 'c-status', name: 'Status', type: 'choice', options: ['Idea', 'Invited', 'Confirmed', 'Declined'] }, { id: 'c-date', name: 'Date', type: 'date' }
		],
		rows: [
			{ id: 'r1', cells: { 'c-name': 'Example Researcher', 'c-topic': 'Evaluating oversight', 'c-status': 'Confirmed', 'c-date': '2027-01-21' }, by: 'kmensah', at: '2026-11-20T17:00:00.000Z' },
			{ id: 'r2', cells: { 'c-name': 'Another Speaker', 'c-topic': 'Compute governance', 'c-status': 'Invited' }, by: 'lferrei', at: '2026-11-21T17:00:00.000Z' }
		]
	},
	{
		id: 'pg-suggest', title: 'Suggest a speaker', kind: 'form', open: true, body: 'Who should MAIA invite next term?',
		columns: [
			{ id: 'f-who', name: 'Who?', type: 'text' }, { id: 'f-why', name: 'Why would they be good?', type: 'text' },
			{ id: 'f-know', name: 'Do you know them personally?', type: 'check' }
		],
		rows: [{ id: 'a1', cells: { 'f-who': 'A policy person from DC', 'f-why': 'We have had mostly technical talks' }, by: 'praman', at: '2026-11-22T15:00:00.000Z' }]
	}
];
// Every project opens with a blank-page Overview; what used to be its links starts it off.
const projects = drafts.map(project => ({
	...project, icon: iconFor(project.name, project.summary), links: [],
	pages: [{
		id: `${project.id}-overview`, title: 'Overview', kind: 'notes' as const, columns: [], rows: [],
		body: [project.summary, ...project.links.map(link => `[${link.label}](${link.url})`)].join('\n\n')
	}, ...project.pages]
}));

const rounds: PairingRound[] = [
	{ id: 'r-org', kind: 'organizers', at: '2026-11-16', by: 'mokafor', unpaired: [] },
	{ id: 'r-mem', kind: 'members', at: '2026-11-16', by: 'mokafor', unpaired: ['lferrei'] },
	{ id: 'r-fac', kind: 'facilitators', at: '2026-11-17', by: 'dreyes', unpaired: [] }
];

const meeting = (id: string, a: string, b: string, roundId: string | undefined, rest: Partial<Meeting>): Meeting =>
	({ id, a, b, roundId, status: 'open', createdAt: '2026-11-16T09:00:00-05:00', ...rest });

const meetings: Meeting[] = [
	meeting('m-org-1', 'mokafor', 'tlindq', 'r-org', { status: 'confirmed', at: '2026-11-19T15:00:00-05:00', place: 'MAIA office' }),
	meeting('m-org-2', 'dreyes', 'hsato', 'r-org', { status: 'confirmed', at: '2026-11-25T16:00:00-05:00', place: 'Stata café' }),
	meeting('m-org-3', 'kmensah', 'ivarga', 'r-org', {}),
	meeting('m-mem-1', 'praman', 'wzhao', 'r-mem', { status: 'proposed', proposedBy: 'wzhao', at: '2026-11-30T12:30:00-05:00', place: 'Student center' }),
	meeting('m-mem-2', 'jabiola', 'nhaddad', 'r-mem', { status: 'confirmed', at: '2026-11-20T13:00:00-05:00', place: 'MAIA office' }),
	// Facilitator check-ins: a third already happened, a third are booked, the rest still need a time.
	...pairFellows(cohorts, fellows).map(([facilitator, fellow], index): Meeting => {
		const kind = index % 3;
		return meeting(`m-fac-${fellow}`, facilitator, fellow, 'r-fac',
			kind === 0 ? { status: 'confirmed', at: `2026-11-${19 + (index % 4)}T16:30:00-05:00`, place: 'MAIA office' }
				: kind === 1 ? { status: 'proposed', proposedBy: facilitator, at: `2026-12-0${1 + (index % 4)}T17:00:00-05:00`, place: 'MAIA office' }
					: {});
	}),
	meeting('m-direct-1', 'praman', 'mokafor', undefined, {
		status: 'proposed', proposedBy: 'praman', at: '2026-11-27T14:00:00-05:00', place: 'MAIA office',
		note: 'Would like advice on starting a spring reading group.', createdAt: '2026-11-22T19:30:00-05:00'
	})
];

// Timestamps above are written in Eastern time for readability. Stored values are
// UTC so plain string comparison orders them correctly alongside new records.
const OFFSET_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[-+]\d{2}:\d{2}$/;
function toUtc<T>(value: T): T {
	if (typeof value === 'string') return (OFFSET_TIME.test(value) ? new Date(value).toISOString() : value) as T;
	if (Array.isArray(value)) return value.map(toUtc) as T;
	if (value && typeof value === 'object') {
		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toUtc(item)])) as T;
	}
	return value;
}

// Each example person answers most polls they are allowed to.
const poll = (id: string, authorId: string, at: string, audience: PollAudience, title: string, options: string[], more: Partial<Poll> = {}): Poll => ({
	id, authorId, at, audience, title, options, ...more,
	votes: Object.fromEntries(people.filter(p => inAudience(audience, p) && unit('poll' + id + p.id) < 0.7)
		.map(p => [p.id, Math.floor(unit('pick' + id + p.id) ** 1.6 * options.length)]))
});
const polls: Poll[] = [
	poll('poll-night', 'dreyes', '2026-11-22T10:00:00-05:00', 'everyone', 'Which evening works best for a weekly reading group?', ['Monday', 'Tuesday', 'Wednesday', 'Thursday']),
	poll('poll-retreat', 'mokafor', '2026-11-20T15:00:00-05:00', 'fellows', 'Where should the spring retreat be?', ['Cape Cod', 'Western Massachusetts', 'New Hampshire', 'Stay in Cambridge'], { detail: 'One night, the first weekend of March.', closes: '2026-12-15T23:59:00-05:00' }),
	poll('poll-snacks', 'tlindq', '2026-11-05T12:00:00-05:00', 'everyone', 'What should the office stock more of?', ['Fruit', 'Seltzer', 'Instant noodles'], { closedAt: '2026-11-15T12:00:00-05:00' })
];

export function seed(): Database {
	return toUtc({
		people, events, rsvps, checkins, hearts: {}, features: [],
		posts: [post], annotations, comments,
		questions, forecasts, polls,
		thanks: [
			{ id: 't1', toId: 'tlindq', fromId: 'emarch', text: 'Thank you for staying late to go through the reward hacking reading with me.', at: '2026-11-18T23:10:00.000Z' },
			{ id: 't2', toId: 'kmensah', fromId: 'praman', text: 'The speaker dinner ran without a hitch. Thanks for sorting the room and the food.', named: true, at: '2026-11-20T02:30:00.000Z' },
			{ id: 't3', toId: 'praman', fromId: 'hsato', text: 'Your notes from the member meeting saved me an hour.', at: '2026-11-21T16:00:00.000Z' }
		],
		cohorts, applications, forms, register, standouts: [], reflections: [],
		switches: [
			{ id: 's1', personId: 'rgupta', kind: 'makeup', week: 8, from: 'U01', to: 'U03', reason: 'Problem set due Monday night; Wednesday works this week.', status: 'pending', at: '2026-11-21' },
			{ id: 's2', personId: 'mbauer', kind: 'permanent', from: 'U02', to: 'U01', reason: 'Lab section moved to Tuesday afternoons.', status: 'pending', at: '2026-11-20' },
			{ id: 's3', personId: 'ykim', kind: 'makeup', week: 6, from: 'U03', to: 'U02', reason: 'Away game.', status: 'approved', reviewedBy: 'mokafor', at: '2026-11-03' }
		],
		membership: [
			{ id: 'm1', personId: 'azhou', name: 'Alice Zhou', email: 'azhou@mit.edu', status: 'pending', at: '2026-11-18', reviews: [], answers: [{ label: 'What do you want to work on or learn as a member?', text: 'I want to keep working on the interpretability project from my capstone and join the reading group.' }] },
			// More to review, so the filters and the résumé beside the answers have something to show.
			{
				id: 'm2', personId: 'ykim', name: 'Yuna Kim', email: 'ykim@mit.edu', status: 'pending', at: '2026-11-20',
				reviews: [{ by: 'dreyes', stance: 'Accept', note: 'Strong policy angle, came to every session.', at: '2026-11-22' }],
				answers: [
					{ label: 'What do you want to work on or learn as a member?', text: 'Compute governance. I would like to join the policy reading group and help with the forecasting questions.' },
					{ label: 'What did you take from AISF?', text: 'That most of the open problems are empirical, and that economists have tools for some of them.' }
				],
				airtable: { past: [{ what: 'Example reading group', when: 'FA26', note: 'Accepted' }, { what: 'Workshop 2 (Nov 13-15)', when: 'FA26', note: 'Attended' }, { what: 'Example fellowship', when: 'SU26', note: 'Attended 5 of 8 sessions' }, { what: 'Membership', when: 'SP26', note: 'Not accepted' }], school: 'MIT', year: "Bachelor's 2029", major: '14', took: '0:45', resume: [{ name: 'Yuna Kim résumé.pdf', url: '/portal-demo/sample-resume-1.pdf' }] },
				context: [{ by: 'kmensah', ratings: { understanding: 10 }, note: 'Asks the sharpest questions in the room.', at: '2026-11-21' }]
			},
			{
				id: 'm3', personId: 'gsingh', name: 'Gurleen Singh', email: 'gsingh@mit.edu', status: 'pending', at: '2026-11-19',
				reviews: [
					{ by: 'mokafor', stance: 'Strong accept', note: 'Already doing interpretability research.', at: '2026-11-21' },
					{ by: 'dreyes', stance: 'Accept', at: '2026-11-22' }
				],
				answers: [{ label: 'What do you want to work on or learn as a member?', text: 'Sparse autoencoders on small models, and mentoring fellows who want to start on interpretability.' }],
				airtable: { school: 'MIT', year: "Bachelor's 2027", major: '8', took: '1:10', resume: [{ name: 'Gurleen Singh résumé.pdf', url: '/portal-demo/sample-resume-2.pdf' }] }
			},
			{
				id: 'm4', personId: 'fromero', name: 'Felipe Romero', email: 'fromero@mit.edu', status: 'pending', at: '2026-11-17', reviews: [],
				answers: [{ label: 'What do you want to work on or learn as a member?', text: 'I am not sure yet. I liked the evals week and want to try building one.' }]
			},
			{
				id: 'm5', name: 'Jordan Ellis', email: 'jellis@mit.edu', status: 'approved', at: '2026-10-30',
				reviews: [{ by: 'mokafor', stance: 'Accept', at: '2026-11-02' }, { by: 'dreyes', stance: 'Accept', at: '2026-11-03' }],
				answers: [{ label: 'What do you want to work on or learn as a member?', text: 'Technical governance, after a summer at a policy fellowship.' }],
				airtable: { emailedAt: '2026-11-05' }
			},
			{
				id: 'm6', name: 'Riley Park', email: 'rpark@mit.edu', status: 'declined', at: '2026-10-28',
				reviews: [{ by: 'dreyes', stance: 'Reject', note: 'Answers were very short.', at: '2026-11-01' }],
				answers: [{ label: 'What do you want to work on or learn as a member?', text: 'Networking.' }],
				airtable: { emailedAt: '2026-11-05' }
			}
		],
		projects, rounds, meetings,
		feedback: [
			{ id: 'fb2', eventId: 'e-talk-nov', authorId: 'azhou', text: 'Loved the talk. Ten more minutes for questions would help.', at: '2026-11-06' },
			{ id: 'fb1', eventId: 'e-talk-nov', text: 'The back half of the room could not hear without a microphone.', at: '2026-11-05' }
		]
	} satisfies Database);
}
