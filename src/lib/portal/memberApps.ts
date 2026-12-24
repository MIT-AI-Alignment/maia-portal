// Turns a record of the Member Applications table in Airtable into the portal's
// membership application. Shared by the one-off import and the server's regular sync.
import { RENAMED_STANCES, type MembershipApplication, type Person } from './model.ts';
import { autoStage, settleStage, stageNamed } from './reviewStage.ts';

type AirtableRecord = { id: string; createdTime: string; fields: Record<string, unknown> };

// Every rating a reviewer's column can hold, as the portal spells it: today's five options and the older ones.
const STANCE: Record<string, string> = {
	'strong accept': 'Strong accept', accept: 'Accept', 'aisf accept': 'AISF accept', 'aisf apply': 'AISF apply', defer: 'Defer', reject: 'Reject', distance: 'Distance', interview: 'Interview',
	'weak accept': 'Weak accept', indifferent: 'Indifferent', 'weak reject': 'Weak reject', 'strong reject': 'Strong reject',
	discuss: 'Discuss', 'auto-aisf': 'Auto-AISF'
};
/** A rating under the name it has today. */
const stanceNamed = (stance: string): string => RENAMED_STANCES[stance] ?? stance;
const QUESTIONS = [
	['maia_interests', 'Why MAIA'], ['ai_interests', 'Interests in AI'], ['career_plans', 'Career plans'],
	['perceived_risks_of_ai', 'Risks of AI'], ['respondent_achievements', 'Achievements'],
	['respondent_linkedin', 'LinkedIn'], ['respondent_github', 'GitHub'], ['respondent_comments', 'Anything else'], ['AI Disclosure', 'AI disclosure']
];
const clean = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();
const first = (name: string) => name.normalize('NFKD').toLowerCase().replace(/[^a-z ]/g, '').trim().split(' ')[0];

/** The applicant's written answers as one text for AI detection. Empty when there is too little to judge. */
export function essay(application: MembershipApplication): string {
	const text = essayParts(application).map(part => part.text).join('\n\n');
	return text.split(/\s+/).length >= 75 ? text : '';
}

/** The answers that go into the essay, each with its place in `answers` and where it starts in the essay. */
export function essayParts(application: MembershipApplication): { index: number; text: string; start: number }[] {
	let start = 0;
	return application.answers.flatMap((answer, index) => {
		if (/^https?:\/\/\S+$/.test(answer.text) || /linkedin|github/i.test(answer.label)) return [];
		const part = { index, text: answer.text, start };
		start += answer.text.length + 2;
		return [part];
	});
}

/** The form asks for a first name and a last name apart: put them together, unless the first already holds the
 * last. With no last name given, a roster entry with the same address and first name supplies it. */
function fullName(given: string, last: string, person?: Person) {
	if (last && !given.toLowerCase().endsWith(last.toLowerCase())) return `${given} ${last}`;
	if (!last && !given.includes(' ') && person && first(person.name) === first(given) && person.name.trim().includes(' ')) return person.name.trim();
	return given;
}

/** Null for rows without a name and an address. */
export function memberApplication(record: AirtableRecord, people: Person[]): MembershipApplication | null {
	const f = record.fields;
	const email = clean(f.Email).toLowerCase();
	if (!clean(f.Name) || !email) return null;
	const reviewers = people.filter(p => p.role === 'organizer' || p.role === 'exec');
	const past = Object.keys(f).find(key => key.startsWith('What is your past experience'));
	// Each reviewer has a "<First name> Decision" column in the table.
	const reviews = Object.keys(f).filter(key => / Decision$/.test(key) && !/Initial|Final/.test(key)).flatMap(key => {
		const stance = STANCE[clean(f[key]).toLowerCase()];
		const who = key.replace(' Decision', '');
		const match = reviewers.filter(p => first(p.name) === first(who));
		return stance ? [{ by: match.length === 1 ? match[0].id : who, stance, at: record.createdTime.slice(0, 10) }] : [];
	});
	const final = clean(f['⚙️ Final Decision']);
	const person = people.find(p => p.email === email);
	return {
		id: record.id, personId: person?.id, name: fullName(clean(f.Name), clean(f['Last Name']), person), email,
		answers: [
			...QUESTIONS.map(([key, label]) => ({ label, text: String(f[key] ?? '').trim() })),
			{ label: 'Past experience with AI safety', text: String((past && f[past]) ?? '').trim() }
		].filter(answer => answer.text),
		status: final === 'Accept' ? 'approved' : final === 'Reject' ? 'declined' : 'pending',
		at: String(f.Created ?? record.createdTime).slice(0, 10), reviews,
		airtable: {
			notes: String(f['Notes (Please put your name after your note)'] ?? '').trim() || undefined, interview: String(f['Interview Notes'] ?? '').trim() || undefined,
			initial: clean(f['Initial Decision']) || undefined, final: final || undefined
		}
	};
}

// The Applications table of the newer base the membership form now writes to. Its answers
// are lookups (lists). The membership form reuses three of the fellowship form's fields under its own
// questions, so the same answer also appears in a lookup named for the fellowship question:
// "Achievements" repeats Approaches to AI Risk, and "Concerns About AI Risks" repeats AI Safety
// Experience. Only the lookups named for the membership questions are read, each labelled as that
// question. Reviewers have "<First name> Membership Rating" columns, and
// fellowship applications share the table, so those are left out.
const OPS_QUESTIONS = [
	['What They Want From MAIA', 'Why MAIA'], ['Approaches to AI Risk', 'Approaches to AI risk'], ['Career Plans', 'Career plans'],
	['AI Risk Concerns', 'Risks of AI'],
	['AI Safety Experience', 'Past experience with AI safety'], ['LinkedIn', 'LinkedIn'], ['GitHub', 'GitHub'], ['Anything Else', 'Anything else']
];
const flat = (value: unknown) => (Array.isArray(value) ? value : [value]).filter(Boolean).map(String).join('\n').trim();

export function opsApplication(record: AirtableRecord, people: Person[]): MembershipApplication | null {
	const f = record.fields;
	const email = flat(f['Applicant Email']).split('\n')[0].toLowerCase();
	// "Name (email) | Membership | Fall 2026"
	const name = clean(String(f.Application ?? '').split(' (')[0]);
	if (!flat(f['Application Type']).includes('Membership') || !name || !email) return null;
	const reviewers = people.filter(p => p.role === 'organizer' || p.role === 'exec');
	const reviews = Object.keys(f).filter(key => / Membership Rating$/.test(key)).flatMap(key => {
		// "Reject (Distance)": the stance, with the reason kept as the note.
		const [, rating, reason] = clean(f[key]).match(/^([^(]+?)\s*(?:\((.+)\))?$/) ?? [];
		const stance = STANCE[(rating ?? '').toLowerCase()];
		const who = key.replace(' Membership Rating', '');
		const match = reviewers.filter(p => first(p.name) === first(who));
		return stance ? [{ by: match.length === 1 ? match[0].id : who, stance, note: reason || undefined, at: record.createdTime.slice(0, 10) }] : [];
	});
	const outcome = clean(f['Membership Outcome']);
	return {
		id: record.id, personId: people.find(p => p.email === email)?.id, name, email,
		answers: OPS_QUESTIONS.map(([key, label]) => ({ label, text: flat(f[key]) })).filter(answer => answer.text),
		status: outcome === 'Accept' ? 'approved' : /reject/i.test(outcome) ? 'declined' : 'pending',
		at: (flat(f['Latest Submission At']) || record.createdTime).slice(0, 10), reviews,
		airtable: { notes: flat(f.Notes) || undefined, final: outcome || undefined, emailedAt: flat(f['Membership Decision Email Sent At']).slice(0, 10) || undefined }
	};
}

/** Decision emails by address: the day each went out and whether it accepted. */
export type DecisionEmails = Map<string, { at: string; accepted: boolean }[]>;

/** Mark an application whose applicant was already sent a decision email on or after the day they applied.
 * One still shown as awaiting a decision takes the email's outcome, so "Awaiting decision" means not yet emailed. */
export function withDecisionEmail(application: MembershipApplication, emails: DecisionEmails): MembershipApplication {
	const sent = (emails.get(application.email) ?? []).filter(email => email.at >= application.at).sort((a, b) => a.at.localeCompare(b.at));
	const emailedAt = application.airtable?.emailedAt ?? sent[0]?.at;
	if (!emailedAt) return application;
	const decided = sent.find(email => email.accepted) ?? sent[0];
	const status = application.status !== 'pending' || !decided ? application.status : decided.accepted ? 'approved' : 'declined';
	return { ...application, airtable: { ...application.airtable, emailedAt }, status };
}

// The Membership Applications table of the base exec decide in (server/portal/sync.ts). It is
// the source for every application here: the form's new rows are copied into it, and it holds the applications
// of earlier terms. A row is one application. Its Source says which form it came through, and so which
// question each long answer belongs to: the two forms reuse the same columns under different questions.
const WHY = 'What do you want to get out of MAIA?';
const APPROACHES = "Are there any approaches to AI risk that you're excited to work on? If so, explain. If not, tell us what approaches you've considered and why you don't find them interesting.";
const CAREER = 'What are your current career plans?';
const RISKS = 'What are you most concerned about when it comes to risks from AI? Why are you concerned about those risks?';
const PAST = 'What is your past experience with AI safety? Describe specific groups you have joined, events you have attended, work you have done, content or papers you have interacted with, etc.';
const OPTIONAL = "[Optional] Are there any achievements or experiences you'd like to mention that haven't been reflected anywhere else in the application?";
const ELSE = "Anything else you'd like us to know?";
const DISCLOSURE = 'Did you use assistance from AI when completing this application? If so, please describe how.';
const OLD_FORM = 'Permanent Tables Member Applications';
/** The applications of fall 2023 are kept in the table as an archive and were never in the portal. */
const ARCHIVE = "Membership Application FA'23";
// The order matters: Pangram's marks point at answers by their place in the list.
const ASKED: Record<'old' | 'new', [string, string][]> = {
	old: [
		[WHY, 'Why MAIA'], [APPROACHES, 'Interests in AI'], [CAREER, 'Career plans'], [RISKS, 'Risks of AI'], [OPTIONAL, 'Achievements'],
		['LinkedIn', 'LinkedIn'], ['GitHub', 'GitHub'], [ELSE, 'Anything else'], [DISCLOSURE, 'AI disclosure'], [PAST, 'Past experience with AI safety']
	],
	new: [
		[WHY, 'Why MAIA'], [APPROACHES, 'Approaches to AI risk'], [CAREER, 'Career plans'], [RISKS, 'Risks of AI'], [PAST, 'Past experience with AI safety'],
		['LinkedIn', 'LinkedIn'], ['GitHub', 'GitHub'], [ELSE, 'Anything else'], [OPTIONAL, 'Achievements'], [DISCLOSURE, 'AI disclosure']
	]
};

/** Whether a Decision in the table accepts, turns down, or leaves the application open. A referral to AISF
 * ("Refer to AISF (auto-approved)", "Do AISF") turns membership down: the place it promises is in AISF. */
export const decided = (decision: string): MembershipApplication['status'] =>
	/^Accept\b/.test(decision) ? 'approved' : /reject|AISF/i.test(decision) ? 'declined' : 'pending';

/** An application's status as the applicant and their facilitators see it. A decision stays pending until its email is sent, except
 * that someone already made a member after being accepted sees Accepted, since the rest of the portal shows them as one.
 * Atlas's congratulations go by the stored status, which this leaves alone. */
export const statusShown = (m: MembershipApplication, applicant?: Pick<Person, 'role'>): MembershipApplication['status'] =>
	m.status === 'pending' && applicant && applicant.role !== 'fellow' && decided(m.airtable?.final ?? '') === 'approved' ? 'approved' : m.status;

const reviewersNamed = (name: string, people: Person[]) => people.filter(p => (p.role === 'organizer' || p.role === 'exec') && first(p.name) === first(name));
/** The reviewer whose columns carry this first name: the one organizer or exec called that, else the name itself. */
function reviewerOf(name: string, people: Person[]) {
	const match = reviewersNamed(name, people);
	return match.length === 1 ? match[0].id : name;
}

/** The cells a decision and a review status saved in the portal go to: the row's Decision and Review status,
 * each the option or empty. Null when there is nothing to write. "Send decision email" is never among them, so
 * saving a decision sends nothing. */
export function finalCells(m: MembershipApplication): Record<string, string | null> | null {
	const a = m.airtable;
	if (!a?.row || (!a.finalPending && !a.stagePending)) return null;
	return { ...(a.finalPending ? { Decision: a.final || null } : {}), ...(a.stagePending ? { 'Review status': a.stage || null } : {}) };
}

/** The two cells a reviewer's rating and comment go to: "<First name> rating" and "<First name> comments".
 * An empty rating empties its cell. Null for someone who does not review, or whose first name another reviewer shares. */
export function reviewCells(person: Person, people: Person[], review: { stance: string; note?: string }): Record<string, string | null> | null {
	const name = first(person.name);
	if (!name || person.role !== 'exec' || reviewersNamed(name, people).length !== 1) return null;
	const column = name[0].toUpperCase() + name.slice(1);
	return { [`${column} rating`]: stanceNamed(review.stance) || null, [`${column} comments`]: review.note ?? null };
}

/** One row of the table as the portal's application. Null for a row without a name and an address, and for the
 * fall 2023 archive. `today` dates a rating the portal has not seen before: the table does not say when it was given. */
export function tableApplication(record: AirtableRecord, people: Person[], today: string): MembershipApplication | null {
	const f = record.fields;
	const email = clean(f.Email).toLowerCase();
	const person = people.find(p => p.email === email);
	// Name, or first and last; a row with only a first name takes the last name from the roster entry with its address.
	const name = fullName(clean(f.Name) || clean(f['First Name']), clean(f['Last Name']), person);
	if (!name || !email || f.Source === ARCHIVE) return null;
	const cell = (key: string) => clean(f[key]);
	// The rating each reviewer gave in their own column, then what the older "<Name> Decision" and
	// "<Name> Membership Rating" columns hold for reviewers with nothing in a column of their own.
	const reviews: MembershipApplication['reviews'] = [];
	const add = (who: string, stance: string | undefined, note?: string, older = false) => {
		const by = reviewerOf(who, people);
		if (stance && !reviews.some(review => review.by === by)) reviews.push({ by, stance, note: note || undefined, at: today, ...(older ? { older: true as const } : {}) });
	};
	const keys = Object.keys(f).sort();
	for (const key of keys.filter(key => / rating$/.test(key))) add(key.replace(/ rating$/, ''), stanceNamed(STANCE[cell(key).toLowerCase()] ?? cell(key)), String(f[key.replace(/ rating$/, ' comments')] ?? '').trim());
	for (const key of keys.filter(key => / Decision$/.test(key) && !/Initial|Final|Preliminary/.test(key))) add(key.replace(' Decision', ''), STANCE[cell(key).toLowerCase()], undefined, true);
	for (const key of keys.filter(key => / Membership Rating$/.test(key))) {
		// "Reject (Distance)": the rating, with the reason kept as the note.
		const [, rating, reason] = cell(key).match(/^([^(]+?)\s*(?:\((.+)\))?$/) ?? [];
		add(key.replace(' Membership Rating', ''), STANCE[(rating ?? '').toLowerCase()], reason, true);
	}
	const decision = cell('Decision');
	const final = decision && decision !== 'No decision recorded' ? decision : cell('Legacy Final Decision');
	const source = String(f['Record Link'] ?? '').replace(/\/+$/, '').split('/').pop() ?? '';
	return {
		// The row it was copied from keeps its id, so what the portal already holds for it stays attached.
		id: /^rec\w{14}$/.test(source) ? source : record.id, personId: person?.id, name, email,
		answers: ASKED[f.Source === OLD_FORM ? 'old' : 'new'].map(([key, label]) => ({ label, text: String(f[key] ?? '').trim() })).filter(answer => answer.text),
		status: decided(decision), at: String(f.Submitted ?? record.createdTime).slice(0, 10), reviews,
		airtable: {
			// Notes is the column exec write in. On rows of earlier terms it already repeats the older notes columns.
			notes: [f.Notes, f['Notes (Please put your name after your note)'], f['Notes (Ops Hub Applications)']].map(note => String(note ?? '').trim()).find(Boolean),
			interview: String(f['Interview Notes'] ?? '').trim() || undefined, initial: cell('Initial Decision') || undefined, final: final || undefined,
			// "No decision recorded" was put there on purpose, on older applications: the ratings do not replace it.
			...(decision === 'No decision recorded' ? { finalAuto: false } : {}),
			// An option under its old name is written back under its new one.
			stage: stageNamed(cell('Review status')) || undefined, ...(stageNamed(cell('Review status')) !== cell('Review status') ? { stagePending: true as const } : {}),
			maiaId: cell('MAIA ID') || undefined, row: record.id, emailedAt: cell('Decision Email Sent').slice(0, 10) || undefined,
			flag: f['Needs exec review'] ? String(f['Review flag'] ?? '').trim() || 'Flagged in Airtable with no reason given.' : undefined,
			school: cell('School') || undefined, year: cell('Year') || undefined, major: cell('Major') || undefined, took: took(f['How long did you take to complete this application?']), interests: interestsOf(f),
			resume: Array.isArray(f.Resume) && f.Resume.length ? (f.Resume as { filename?: string; url?: string }[]).filter(file => file.url).map(file => ({ name: file.filename || 'Résumé', url: file.url! })) : undefined
		}
	};
}

// The yes-or-no questions on the forms (interest and in-person availability), as short labels. Two forms asked about facilitating in different
// ways: a Yes, or a box ticked for each term. Each label shows once, with every answer it got.
const INTERESTS: [string, string, string?][] = [
	['Are you interested in becoming an organizer for MAIA?', 'Organizing'],
	['I would be interested in organizing for MAIA', 'Organizing'],
	['Would you be interested in chatting with MAIA leadership about what being a MAIA organizer looks like?', 'Chat with exec about organizing'],
	['Are you interested in facilitating AISF?', 'Facilitating AISF'],
	['I am interested in facilitating for the summer AISF', 'Facilitating AISF', 'Summer'],
	['I would be interested in facilitating for the fall AISF', 'Facilitating AISF', 'Fall'],
	['I am able to attend MAIA meetings and events in person at MIT', 'In person at MIT']
];
/** The applicant's answers to the yes-or-no questions, one line per label. A ticked box reads Yes, or the term it names. */
function interestsOf(f: Record<string, unknown>): [string, string][] | undefined {
	const lines = new Map<string, string[]>();
	for (const [key, label, ticked] of INTERESTS) {
		const value = f[key] === true ? ticked ?? 'Yes' : typeof f[key] === 'string' ? clean(f[key]) : '';
		if (value && !lines.get(label)?.includes(value)) lines.set(label, [...(lines.get(label) ?? []), value]);
	}
	// "Yes" next to a term says nothing more.
	const rows = [...lines].map(([label, values]): [string, string] => [label, (values.length > 1 ? values.filter(v => v !== 'Yes') : values).join(', ')]);
	return rows.length ? rows : undefined;
}

/** A duration cell (seconds) as hours:minutes. */
const took = (seconds: unknown) => (typeof seconds === 'number' && seconds > 0 ? `${Math.floor(seconds / 3600)}:${String(Math.round((seconds % 3600) / 60)).padStart(2, '0')}` : undefined);

const sameReview = (a: { stance: string; note?: string }, b: { stance: string; note?: string }) => stanceNamed(a.stance).toLowerCase() === stanceNamed(b.stance).toLowerCase() && (a.note ?? '') === (b.note ?? '');

/** What the portal keeps for an application after reading its row. The table wins: answers, decision, dates and
 * every reviewer's rating are the row's. Three things are the portal's own and stay: a review, decision or status
 * saved here that has not reached the table yet (`pending`, `finalPending`, `stagePending`; it is written there first, then the
 * table has it too), what only the
 * portal holds (facilitator feedback, files, the AI-writing check, the applicant's history), and an outcome the
 * applicant has already been shown. A decision in the table is not shown to the applicant as accepted or not
 * accepted until its decision email has gone out.
 * `known` is the same application as last saved. The first time one meets this table, a review of `owners`
 * (reviewers with columns of their own) that the row does not hold was made in the portal: it is kept as pending. */
export function mergeApplication(fresh: MembershipApplication, known: MembershipApplication | undefined, owners: Set<string>): MembershipApplication {
	const adopting = !!known && !known.airtable?.row;
	const kept = (known?.reviews ?? []).flatMap(review => {
		if (review.pending) return [review];
		return adopting && owners.has(review.by) && !fresh.reviews.some(r => r.by === review.by && sameReview(r, review)) ? [{ ...review, pending: true as const }] : [];
	});
	// A rating taken back is gone until its column is emptied, and one in the older columns does not come back in its place.
	const withdrawn = (known?.airtable?.withdrawn ?? []).filter(w => w.pending || !fresh.reviews.some(r => r.by === w.by && !r.older));
	const reviews = [
		...fresh.reviews.filter(review => !kept.some(k => k.by === review.by) && !withdrawn.some(w => w.by === review.by)).map(review => {
			const before = known?.reviews.find(k => k.by === review.by && sameReview(k, review));
			return before ? { ...review, at: before.at } : review;
		}),
		...kept
	];
	const told = !!fresh.airtable?.emailedAt || known?.status === fresh.status;
	// A fuller name found elsewhere (scripts/portal-applicant-context.mjs) stays.
	const name = known && known.name.length > fresh.name.length && known.name.startsWith(fresh.name.split(' ')[0]) ? known.name : fresh.name;
	return withStage({
		...fresh, id: known?.id ?? fresh.id, personId: fresh.personId ?? known?.personId, name, reviews, status: told ? fresh.status : 'pending',
		files: known?.files, context: known?.context, ai: known?.ai,
		airtable: {
			...fresh.airtable, maiaId: fresh.airtable?.maiaId ?? known?.airtable?.maiaId, past: known?.airtable?.past, pastFlagged: known?.airtable?.pastFlagged, ...(withdrawn.length ? { withdrawn } : {}),
			// A decision saved here that has not reached the Decision column yet stays until it has.
			// One the ratings gave goes on following them while the table still has it, or an empty cell in its place. Any
			// other in the table was picked by hand there. One cleared in the portal stays cleared.
			...(known?.airtable?.finalPending ? { final: known.airtable.final, finalAuto: known.airtable.finalAuto, finalPending: true as const }
				: fresh.airtable?.finalAuto === undefined && known?.airtable?.finalAuto !== undefined ? { finalAuto: fresh.airtable?.final ? known.airtable.finalAuto && fresh.airtable.final === known.airtable.final : known.airtable.finalAuto || !!known.airtable.final } : {}),
			...(known?.airtable?.stagePending && known.airtable.stage ? { stage: stageNamed(known.airtable.stage), stageAuto: known.airtable.stageAuto, stagePending: true as const } : {})
		}
	}, known);
}

/** The review status after reading the row. One changed in the table since the last read was picked by hand there,
 * and stays; an empty cell takes the portal's status. In review on an application the portal has not given a
 * status before is the starting point, not a pick. */
function withStage(m: MembershipApplication, known: MembershipApplication | undefined): MembershipApplication {
	const { stage, stageAuto } = m.airtable!;
	if (!stage || stageAuto !== undefined) return settleStage(m);
	const before = known?.airtable;
	const auto = before?.stage && stageNamed(before.stage) === stage && before.stageAuto !== undefined ? before.stageAuto : stage === autoStage(m) || (before?.stageAuto === undefined && stage === 'In review');
	return settleStage({ ...m, airtable: { ...m.airtable, stageAuto: auto } });
}

/** Two rows that recorded one application are merged in the table: the row that stays lists the record ids of
 * the other in "Merged from", and the other is deleted. What the portal still held for the deleted row moves
 * to the one that stays, where that one has nothing of its own: reviews not yet written to the table,
 * facilitators' feedback, the AI-writing check and files. */
export function absorb(stays: MembershipApplication, gone: MembershipApplication): MembershipApplication {
	const reviews = [...stays.reviews, ...gone.reviews.filter(review => review.pending && !stays.reviews.some(r => r.by === review.by))];
	return { ...stays, reviews, context: stays.context?.length ? stays.context : gone.context, ai: stays.ai ?? gone.ai, files: stays.files?.length ? stays.files : gone.files };
}

/** The record ids a row's "Merged from" names. */
export const mergedFrom = (fields: Record<string, unknown>): string[] => String(fields['Merged from'] ?? '').match(/\brec\w{14}\b/g) ?? [];

/** The application already held for a row: the one that came from this row before, the one with the row's id,
 * or one from the same person on the same day that no row has claimed. */
export function knownFor(fresh: MembershipApplication, held: MembershipApplication[]): MembershipApplication | undefined {
	return held.find(m => m.airtable?.row && m.airtable.row === fresh.airtable?.row) ?? held.find(m => m.id === fresh.id)
		?? held.find(m => !m.airtable?.row && m.email === fresh.email && m.at === fresh.at);
}

/** The table's four Pangram cells for a result the portal holds. The portal is the source for these: checks are
 * run from it (scripts/portal-pangram.mjs) and the sync copies each result to its row. */
export function pangramCells(ai: NonNullable<MembershipApplication['ai']>): Record<string, string | number> {
	const share = (n: number) => Math.round(n * 10000) / 10000;
	return { 'Pangram result': ai.label, 'Pangram AI share': share(ai.ai), 'Pangram AI-assisted share': share(ai.assisted), 'Pangram checked': ai.at };
}

/** Whether a row already holds those cells. A result with no label leaves that cell empty. */
export const hasPangram = (fields: Record<string, unknown>, cells: Record<string, string | number>) =>
	Object.entries(cells).every(([key, value]) => (typeof value === 'number' ? Math.abs(Number(fields[key] ?? NaN) - value) < 0.00005 : String(fields[key] ?? '') === value));
