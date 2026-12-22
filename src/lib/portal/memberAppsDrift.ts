// Where the portal and the Membership Applications table in Airtable disagree, as counts. Nothing is changed.
// It covers the rows of fall 2026 and later, the ones still being reviewed. Zero everywhere means in step.
// Used by scripts/portal-member-apps-drift.mjs and by /portal/api/applications-sync?drift=1.
import { assign, current, fellows, isTheirs, type Block } from './aisfReview.ts';
import { hasPangram, knownFor, mergeApplication, pangramCells, reviewCells, tableApplication } from './memberApps.ts';
import type { MembershipApplication, Person } from './model.ts';

type AirtableRecord = { id: string; createdTime: string; fields: Record<string, unknown> };
export type Drift = {
	/** Rows of fall 2026 and later in the table, and how many of them are applications (the rest have no name or address). */
	rows: number; applications: number;
	/** Applications in the table that the portal does not hold. */
	missing: number;
	/** Applications whose answers, decision, review status, decision-email date, MAIA ID or review flag differ from the row. */
	answers: number; decision: number; stage: number; emailed: number; maiaId: number; flag: number;
	/** Applications where some reviewer's rating or comment differs from the row. */
	reviews: number;
	/** Reviews saved in the portal that are not in the table yet. */
	reviewsWaiting: number;
	/** Applications with a Pangram result in the portal that the row's Pangram cells do not hold. */
	pangram: number;
	/** Facilitator feedback blocks the table does not hold as the portal has them, and feedback with no block free. */
	feedbackBlocks: number; feedbackSkipped: number;
};

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const said = (m: MembershipApplication) => JSON.stringify(m.reviews.filter(r => !r.pending).map(r => [r.by, r.stance.toLowerCase(), r.note ?? '']).sort());
const block = (f: Record<string, unknown>, n: number): Block => ({
	facilitator: text(f[`AISF review ${n}: Facilitator`]), understanding: text(f[`AISF review ${n}: Understanding of the material`]),
	participation: text(f[`AISF review ${n}: Contribution to discussions`]), interest: text(f[`AISF review ${n}: Interest in AI safety`]), comments: text(f[`AISF review ${n}: Comments`])
});

export function drift(records: AirtableRecord[], membership: MembershipApplication[], people: Person[]): Drift {
	const rows = records.filter(record => current(text(record.fields.Term)));
	const owners = new Set(people.filter(p => reviewCells(p, people, { stance: '' })).map(p => p.id));
	const out: Drift = { rows: rows.length, applications: 0, missing: 0, answers: 0, decision: 0, stage: 0, emailed: 0, maiaId: 0, flag: 0, reviews: 0, reviewsWaiting: 0, pangram: 0, feedbackBlocks: 0, feedbackSkipped: 0 };
	for (const record of rows) {
		const read = tableApplication(record, people, '');
		if (!read) continue;
		out.applications++;
		const known = knownFor(read, membership);
		if (!known) {
			out.missing++;
			continue;
		}
		const expected = mergeApplication(read, known, owners);
		if (JSON.stringify(known.answers.map(a => [a.label, a.text])) !== JSON.stringify(expected.answers.map(a => [a.label, a.text]))) out.answers++;
		if ((known.airtable?.final ?? '') !== (expected.airtable?.final ?? '')) out.decision++;
		if ((known.airtable?.stage ?? '') !== (expected.airtable?.stage ?? '')) out.stage++;
		if ((known.airtable?.emailedAt ?? '') !== (read.airtable?.emailedAt ?? '') && read.airtable?.emailedAt) out.emailed++;
		if ((known.airtable?.maiaId ?? '') !== (expected.airtable?.maiaId ?? '')) out.maiaId++;
		if ((known.airtable?.flag ?? '') !== (expected.airtable?.flag ?? '')) out.flag++;
		if (said(known) !== said({ ...expected, reviews: expected.reviews.filter(r => !r.pending) }) || expected.reviews.some(r => r.pending && !known.reviews.some(k => k.pending && k.by === r.by))) out.reviews++;
		out.reviewsWaiting += known.reviews.filter(r => r.pending).length;
		if (known.ai && !hasPangram(record.fields, pangramCells(known.ai))) out.pangram++;
	}
	for (const fellow of fellows(membership, people)) {
		for (const record of rows) {
			const f = record.fields;
			const row = { id: record.id, maiaId: text(f['MAIA ID']).trim(), email: text(f.Email).trim(), term: text(f.Term), source: text(f['Record Link']).replace(/\/+$/, '').split('/').pop() ?? '', blocks: [block(f, 1), block(f, 2)] as [Block, Block] };
			if (!isTheirs(row, fellow)) continue;
			const { writes, skipped } = assign(row.blocks, fellow.feedback);
			out.feedbackBlocks += writes.length;
			out.feedbackSkipped += skipped.length;
		}
	}
	return out;
}
