// The decision a membership application's ratings give it, and when it gives way to one picked by hand. The decision
// goes to the Decision column of the Airtable table (server/portal/sync.ts). It sends no email.
import { aisfMarks } from './applicantHistory.ts';
import { shortTerm } from './history.ts';
import { stageOf } from './reviewStage.ts';
import { TERM, type Database, type MembershipApplication, type Stance } from './model.ts';

/** What each rating counts for in the average. One Strong accept accepts without an average. */
const RATING_POINTS: Record<Exclude<Stance, 'Strong accept'>, number> = { Accept: 1, Indifferent: 0, 'Weak reject': -1, Reject: -2 };
/** How many ratings a decision needs when nobody gave a Strong accept, and how many settle one that is still in between. */
const RATINGS_NEEDED = 2;
const RATINGS_SETTLE = 3;
/** From here up is Accept. */
const ACCEPT_FROM = 0.5;
/** Anything lower is Reject. From here up to ACCEPT_FROM is in between. */
const TURN_DOWN_BELOW = -0.5;
/** A fellow who came to this many AISF sessions or fewer gets AISF accept where they would be turned down. */
const FEW_SESSIONS = 3;

type Reviews = Pick<MembershipApplication, 'reviews'>;

/** The points of the ratings that count. Interview and other older options are not on the scale and are left out, and so is Strong accept. */
const points = ({ reviews }: Reviews) => reviews.map(review => (RATING_POINTS as Record<string, number>)[review.stance]).filter(n => n !== undefined);

/** The average of the ratings that count, or undefined with none. */
function average(m: Reviews): number | undefined {
	const given = points(m);
	return given.length ? given.reduce((sum, n) => sum + n, 0) / given.length : undefined;
}

const strong = ({ reviews }: Reviews) => reviews.some(review => review.stance === 'Strong accept');

/** Whether two ratings leave it in between, so that a third is needed. */
function between(m: Reviews) {
	const count = points(m).length, mean = average(m);
	return !strong(m) && count >= RATINGS_NEEDED && count < RATINGS_SETTLE && mean !== undefined && mean >= TURN_DOWN_BELOW && mean < ACCEPT_FROM;
}

/** The decision the ratings give, or undefined while there are too few. `few`: they came to only a few AISF sessions (fewSessions). */
export function ruledDecision(m: Reviews, didAisf: boolean, few = false): string | undefined {
	const decision = byRatings(m, didAisf);
	return few && decision === 'Reject' ? 'AISF accept' : decision;
}

function byRatings(m: Reviews, didAisf: boolean): string | undefined {
	if (strong(m)) return 'Accept';
	if (points(m).length < RATINGS_NEEDED || between(m)) return undefined;
	const mean = average(m)!;
	if (mean >= ACCEPT_FROM) return 'Accept';
	if (mean < TURN_DOWN_BELOW) return 'Reject';
	// In between with three or more ratings.
	if (mean > 0) return 'Accept';
	return mean > TURN_DOWN_BELOW && !didAisf ? 'AISF accept' : 'Reject';
}

/** Whether nothing is decided until a third person rates the application or someone picks a decision. */
export const needsThird = (m: MembershipApplication): boolean =>
	m.status === 'pending' && !m.airtable?.final && !['Interviewing', 'Finalized'].includes(stageOf(m)) && between(m);

/** Whether the applicant has been in AISF, as a fellow or a facilitator, this term or before. Applying, or being
 * accepted and not coming, does not count. */
export function didAisf(d: Pick<Database, 'people' | 'cohorts' | 'register' | 'forms'>, m: MembershipApplication): boolean {
	if (m.airtable?.past?.some(line => /AISF/i.test(line.what) && /^(Fellow|Facilitator|Organizer|Took part|Attended)/.test(line.note ?? ''))) return true;
	const person = d.people.find(p => (m.personId ? p.id === m.personId : p.email === m.email));
	if (!person) return false;
	return (person.history ?? []).some(item => /AISF (fellow|facilitator)/i.test(item.what))
		|| d.cohorts.some(c => c.facilitatorIds.includes(person.id))
		|| d.register.some(r => r.personId === person.id && (r.status === 'present' || r.status === 'makeup'))
		|| d.forms.some(f => f.personId === person.id);
}

/** How many AISF sessions they came to as a fellow, in every term, when that is FEW_SESSIONS or fewer. 0 is for
 * whoever was accepted this term and never came. Undefined for anyone else with none on record, and for anyone who came
 * to more, has facilitated, or has a term with no count on record. */
export function fewSessions(d: Pick<Database, 'people' | 'cohorts' | 'register' | 'forms'>, m: MembershipApplication): number | undefined {
	const person = d.people.find(p => (m.personId ? p.id === m.personId : p.email === m.email));
	const past = (m.airtable?.past ?? []).filter(line => /AISF/i.test(line.what)), history = person?.history ?? [];
	if (past.some(line => /^(Facilitator|Organizer)/.test(line.note ?? '')) || history.some(item => /AISF facilitator/i.test(item.what))) return;
	if (person && d.cohorts.some(c => c.facilitatorIds.includes(person.id))) return;
	// The same term can be on record in more than one place, so each term takes the highest count.
	const terms = new Map<string, number>();
	const note = (when: string, count: number) => terms.set(shortTerm(when), Math.max(terms.get(shortTerm(when)) ?? 0, count));
	for (const line of past) if (/^(Fellow|Took part|Attended)/.test(line.note ?? '')) note(line.when, Number(line.note!.match(/(\d+) sessions?/)?.[1] ?? 0));
	for (const item of history) if (/AISF fellow/i.test(item.what)) note(item.when ?? '', item.sessions ?? 0);
	if (person) {
		const came = [...aisfMarks(d, person.id, person.cohortId ?? '').values()].filter(mark => mark === 'present' || mark === 'makeup').length;
		if (came) note(TERM.label, came);
	}
	const counts = [...terms.values()], total = counts.reduce((sum, n) => sum + n, 0);
	if (!counts.length && past.some(line => shortTerm(line.when) === shortTerm(TERM.label) && line.note === 'Accepted, did not take part')) return 0;
	return total && counts.every(n => n > 0) && total <= FEW_SESSIONS ? total : undefined;
}

/** The decision the portal gives by itself: the ratings' one, and none while the applicant is being interviewed. */
export const ownDecision = (m: MembershipApplication, did: boolean, few = false) => (stageOf(m) === 'Interviewing' ? undefined : ruledDecision(m, did, few));

/** The application with its decision brought up to date, marked to be written to the table if it changed. One picked
 * or cleared by hand stays, and so does every decision whose email has gone out. */
export function settleDecision(m: MembershipApplication, did: boolean, few = false): MembershipApplication {
	const a = m.airtable;
	if (a?.emailedAt || m.status !== 'pending' || a?.finalAuto === false || (a?.final && !a.finalAuto)) return m;
	const final = ownDecision(m, did, few);
	if (a?.final === final) return m;
	return { ...m, airtable: { ...a, final, finalAuto: true, finalPending: true } };
}
