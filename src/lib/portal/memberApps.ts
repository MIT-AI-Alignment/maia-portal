// Turns a record of the Member Applications table in Airtable into the portal's
// membership application. Shared by the one-off import and the server's regular sync.
import type { MembershipApplication, Person, Stance } from './model.ts';

type AirtableRecord = { id: string; createdTime: string; fields: Record<string, unknown> };

const STANCE: Record<string, Stance> = {
	'strong accept': 'Strong accept', accept: 'Accept', 'weak accept': 'Weak accept', indifferent: 'Indifferent',
	'weak reject': 'Weak reject', reject: 'Reject', 'strong reject': 'Strong reject', interview: 'Interview', 'auto-aisf': 'Auto-AISF'
};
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
		emailedAt: flat(f['Membership Decision Email Sent At']).slice(0, 10) || undefined,
		airtable: { notes: flat(f.Notes) || undefined, final: outcome || undefined }
	};
}

/** Decision emails by address: the day each went out and whether it accepted. */
export type DecisionEmails = Map<string, { at: string; accepted: boolean }[]>;

/** Mark an application whose applicant was already sent a decision email on or after the day they applied.
 * One still shown as awaiting a decision takes the email's outcome, so "Awaiting decision" means not yet emailed. */
export function withDecisionEmail(application: MembershipApplication, emails: DecisionEmails): MembershipApplication {
	const sent = (emails.get(application.email) ?? []).filter(email => email.at >= application.at).sort((a, b) => a.at.localeCompare(b.at));
	const emailedAt = application.emailedAt ?? sent[0]?.at;
	if (!emailedAt) return application;
	const decided = sent.find(email => email.accepted) ?? sent[0];
	const status = application.status !== 'pending' || !decided ? application.status : decided.accepted ? 'approved' : 'declined';
	return { ...application, emailedAt, status };
}
