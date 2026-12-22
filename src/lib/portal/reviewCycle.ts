// Membership applications are reviewed in cycles. Exec's list opens on the current one; what earlier ones settled is kept apart.
import type { MembershipApplication } from './model.ts';

/** The current cycle: its name, and the day the last one's decision emails went out. Change both when the next one starts. */
export const CYCLE = { name: 'End of FA26', after: '2026-12-08' };

type Application = Pick<MembershipApplication, 'id' | 'personId' | 'email' | 'at' | 'status' | 'airtable'>;

const samePerson = (a: Application, b: Application) =>
	(!!a.personId && a.personId === b.personId) || (!!a.email && a.email.toLowerCase() === b.email?.toLowerCase());

/** Whether an application belongs to an earlier cycle: its decision went out in one, or the same person has applied again since.
 * One from before that never got an answer is still up for review, so it stays in the current cycle. */
export function isEarlier(m: Application, all: Application[]): boolean {
	const answered = m.airtable?.emailedAt ?? (m.status === 'pending' ? undefined : m.at);
	return (!!answered && answered <= CYCLE.after) || all.some(other => other.id !== m.id && other.at > m.at && samePerson(m, other));
}
