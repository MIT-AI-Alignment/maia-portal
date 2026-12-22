// The decision a membership application's ratings give it, and when it gives way to one picked by hand. The decision
// goes to the Decision column of the Airtable table (server/portal/sync.ts). It sends no email.
import { stageOf } from './reviewStage.ts';
import type { Database, MembershipApplication, Stance } from './model.ts';

/** Which way each rating leans. Weak reject and Reject agree with each other. One Strong accept accepts alone, so it has none.
 * Interview and older options do not count. */
const SIDES: Record<Exclude<Stance, 'Strong accept'>, 'for' | 'neutral' | 'against'> = { Accept: 'for', Indifferent: 'neutral', 'Weak reject': 'against', Reject: 'against' };

type Reviews = Pick<MembershipApplication, 'reviews'>;

/** The decision the ratings give: undefined with fewer than two of them, 'split' while they need another opinion.
 * The side most ratings are on decides. A Reject settles a tie that has no Accept in it. */
function verdict({ reviews }: Reviews, didAisf: boolean): 'Accept' | 'AISF accept' | 'Reject' | 'split' | undefined {
	const gave = (stance: Stance) => reviews.some(review => review.stance === stance);
	if (gave('Strong accept')) return 'Accept';
	const sides = reviews.map(review => (SIDES as Record<string, string>)[review.stance]).filter(Boolean);
	if (sides.length < 2) return undefined;
	const [yes, neutral, no] = ['for', 'neutral', 'against'].map(side => sides.filter(s => s === side).length);
	if (yes > neutral && yes > no) return 'Accept';
	if (no > yes && no > neutral) return 'Reject';
	if (neutral > yes && neutral > no) return didAisf ? 'Reject' : 'AISF accept';
	return !yes && gave('Reject') ? 'Reject' : 'split';
}

/** The decision the ratings give, or undefined while there are too few or they are split. */
export function ruledDecision(m: Reviews, didAisf: boolean): string | undefined {
	const given = verdict(m, didAisf);
	return given === 'split' ? undefined : given;
}

/** Whether the ratings are split, so nothing is decided until someone else rates the application or picks a decision. */
export const needsOpinion = (m: MembershipApplication): boolean =>
	m.status === 'pending' && !m.airtable?.final && !['Interviewing', 'Finalized'].includes(stageOf(m)) && verdict(m, false) === 'split';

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
