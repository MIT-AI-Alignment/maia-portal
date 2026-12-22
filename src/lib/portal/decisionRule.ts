// The decision a membership application's ratings give it, and when it gives way to one picked by hand. The decision
// goes to the Decision column of the Airtable table (server/portal/sync.ts). It sends no email.
import { stageOf } from './reviewStage.ts';
import type { Database, MembershipApplication, Stance } from './model.ts';

/** What each rating counts for in the average. One Strong accept accepts without an average. */
export const RATING_POINTS: Record<Exclude<Stance, 'Strong accept'>, number> = { Accept: 1, Indifferent: 0, 'Weak reject': -1, Reject: -2 };
/** How many ratings a decision needs when nobody gave a Strong accept. */
const RATINGS_NEEDED = 2;
/** The lowest average that gives each decision. The two AISF ones are only for people who haven't done it. */
export const ACCEPT_FROM = 0.5;
export const AISF_FROM = -0.5;
export const APPLY_FROM = -1;

type Reviews = Pick<MembershipApplication, 'reviews'>;

/** The points of the ratings that count. Interview and other older options are not on the scale and are left out, and so is Strong accept. */
const points = ({ reviews }: Reviews) => reviews.map(review => (RATING_POINTS as Record<string, number>)[review.stance]).filter(n => n !== undefined);

/** The average of the ratings that count, or undefined with none. */
export function average(m: Reviews): number | undefined {
	const given = points(m);
	return given.length ? given.reduce((sum, n) => sum + n, 0) / given.length : undefined;
}

const strong = ({ reviews }: Reviews) => reviews.some(review => review.stance === 'Strong accept');

/** Whether the first two ratings average exactly 0, which leaves the decision to a third. */
const evenPair = (m: Reviews) => !strong(m) && points(m).length === RATINGS_NEEDED && average(m) === 0;

/** The decision the ratings give, or undefined while there are too few or a third opinion is needed. */
export function ruledDecision(m: Reviews, didAisf: boolean): string | undefined {
	if (strong(m)) return 'Accept';
	if (points(m).length < RATINGS_NEEDED || evenPair(m)) return undefined;
	const mean = average(m)!;
	if (mean >= ACCEPT_FROM) return 'Accept';
	if (didAisf) return 'Reject';
	return mean >= AISF_FROM ? 'AISF accept' : mean >= APPLY_FROM ? 'AISF apply' : 'Reject';
}

/** Whether nothing is decided until someone else rates the application or picks a decision. */
export const needsOpinion = (m: MembershipApplication): boolean =>
	m.status === 'pending' && !m.airtable?.final && !['Interviewing', 'Finalized'].includes(stageOf(m)) && evenPair(m);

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

/** The decision the portal gives by itself: the ratings' one, and none while the applicant is being interviewed. */
export const ownDecision = (m: MembershipApplication, did: boolean) => (stageOf(m) === 'Interviewing' ? undefined : ruledDecision(m, did));

/** The application with its decision brought up to date, marked to be written to the table if it changed. One picked
 * or cleared by hand stays, and so does every decision whose email has gone out. */
export function settleDecision(m: MembershipApplication, did: boolean): MembershipApplication {
	const a = m.airtable;
	if (a?.emailedAt || m.status !== 'pending' || a?.finalAuto === false || (a?.final && !a.finalAuto)) return m;
	const final = ownDecision(m, did);
	if (a?.final === final) return m;
	return { ...m, airtable: { ...a, final, finalAuto: true, finalPending: true } };
}
