// What a signed-in tab is sent, cut into parts: one for each collection of the database, and `texts`, the long
// written answers of the applications, which make up most of the data and hardly ever change. Each part has a tag
// that changes when it does, so a tab names the parts it holds and is sent only the others. A page opens without
// `texts`, which the tab asks for as soon as the page is drawn (store.ts).
import type { Application, ApplicationDetail, Database, MembershipApplication } from './model';

type AisfText = Pick<ApplicationDetail, 'answers' | 'ai' | 'notes'>;
export type Texts = { applications: Record<string, AisfText>; membership: Record<string, MembershipApplication['answers']> };
export type Parts = Database & { texts: Texts };
export type Tags = Partial<Record<keyof Parts, string>>;

export const NO_TEXTS: Texts = { applications: {}, membership: {} };

/** The data without its long texts, and the texts by application. A person's own membership application stays whole. */
export function split(state: Database, meId: string): Parts {
	const texts: Texts = { applications: {}, membership: {} };
	return {
		...state,
		applications: state.applications.map((a): Application => {
			if (!a.detail) return a;
			const { answers, ai, notes, ...rest } = a.detail;
			texts.applications[a.id] = { answers, ...(ai ? { ai } : {}), ...(notes ? { notes } : {}) };
			return { ...a, detail: { ...rest, answers: [] } };
		}),
		membership: state.membership.map(m => {
			if (m.personId === meId || !m.answers.length) return m;
			texts.membership[m.id] = m.answers;
			return { ...m, answers: [] };
		}),
		texts
	};
}

export const joinApplications = (list: Application[], texts: Texts) =>
	list.map((a): Application => (a.detail && texts.applications[a.id] ? { ...a, detail: { ...a.detail, ...texts.applications[a.id] } } : a));
export const joinMembership = (list: MembershipApplication[], texts: Texts) =>
	list.map(m => (texts.membership[m.id] ? { ...m, answers: texts.membership[m.id] } : m));
