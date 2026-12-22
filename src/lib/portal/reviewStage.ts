// The review status the portal gives a membership application by itself, and when it gives way to one picked by
// hand. It is for exec only: it sends nothing, and applicants and facilitators are never shown it (server/portal/view.ts).
import { CONFLICT_AGAINST, CONFLICT_FOR, type MembershipApplication, type ReviewStage } from './model.ts';

type Reviews = Pick<MembershipApplication, 'reviews'>;

// What two options were called for a while in December 2026.
const RENAMED: Record<string, ReviewStage> = { Interview: 'Interviewing', Discuss: 'Discussing' };
export const stageNamed = (stage: string): string => RENAMED[stage] ?? stage;

/** Whether one reviewer would take them and another would not. */
export function conflicting({ reviews }: Reviews): boolean {
	const gave = (side: string[]) => reviews.some(review => side.some(stance => stance.toLowerCase() === review.stance.toLowerCase()));
	return gave(CONFLICT_FOR) && gave(CONFLICT_AGAINST);
}

/** Whether a reviewer asked for an interview. Interview was a rating until December 22, 2026, and those given stay. */
const wantsInterview = ({ reviews }: Reviews): boolean => reviews.some(review => review.stance === 'Interview');

/** The status an application has when nobody has picked one. */
export const autoStage = (m: MembershipApplication): ReviewStage =>
	m.airtable?.emailedAt || m.status !== 'pending' ? 'Finalized' : wantsInterview(m) ? 'Interviewing' : conflicting(m) ? 'Discussing' : 'In review';

/** Where the review stands now. */
export const stageOf = (m: MembershipApplication): string => m.airtable?.stage ?? autoStage(m);

/** The application with its status brought up to date, marked to be written to the table if it changed.
 * A status picked by hand stays. */
export function settleStage(m: MembershipApplication): MembershipApplication {
	if (m.airtable?.stage && !m.airtable.stageAuto) return m;
	const stage = autoStage(m);
	if (m.airtable?.stage === stage) return m;
	return { ...m, airtable: { ...m.airtable, stage, stageAuto: true, stagePending: true } };
}

/** The application with a status someone picked. Picking the one the portal would give hands it back to the portal. */
export const pickStage = (m: MembershipApplication, stage: string): MembershipApplication =>
	({ ...m, airtable: { ...m.airtable, stage, stageAuto: stage === autoStage(m), stagePending: true } });
