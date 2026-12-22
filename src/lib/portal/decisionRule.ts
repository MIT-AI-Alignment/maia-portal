// The decision a membership application's ratings give it, and when it gives way to one picked by hand. The decision
// goes to the Decision column of the Airtable table (server/portal/sync.ts). It sends no email.
import { stageOf } from './reviewStage.ts';
import type { Database, MembershipApplication, Stance } from './model.ts';

/** What each rating counts for in the average. One Strong accept accepts without an average. */
export const RATING_POINTS: Record<Exclude<Stance, 'Strong accept'>, number> = { Accept: 1, Indifferent: 0, 'Weak reject': -1, Reject: -2 };
/** How many ratings a decision needs when nobody gave a Strong accept. */
export const RATINGS_NEEDED = 2;
export const ACCEPT_FROM = 0.5;
export const AISF_FROM = -0.5;

type Reviews = Pick<MembershipApplication, 'reviews'>;

/** The average of the ratings that count. Interview and other older options are not on the scale and are left
 * out, and so is Strong accept. Undefined with nothing to average. */
export function average({ reviews }: Reviews): number | undefined {
	const points = reviews.map(review => (RATING_POINTS as Record<string, number>)[review.stance]).filter(n => n !== undefined);
	return points.length ? points.reduce((sum, n) => sum + n, 0) / points.length : undefined;
}

/** The decision the ratings give, or undefined while there are too few. */
export function ruledDecision(m: Reviews, didAisf: boolean): string | undefined {
	if (m.reviews.some(review => review.stance === 'Strong accept')) return 'Accept';
	if (m.reviews.filter(review => review.stance in RATING_POINTS).length < RATINGS_NEEDED) return undefined;
	const mean = average(m)!;
	return mean >= ACCEPT_FROM ? 'Accept' : mean >= AISF_FROM && !didAisf ? 'AISF accept' : 'Reject';
}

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
