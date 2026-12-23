// Facilitator feedback on a membership applicant (giveContext), laid out for the Membership Applications
// table of the Airtable base exec decide in: two blocks of columns, "AISF review 1:" and "AISF review 2:",
// each a facilitator's name, a standing on each of CONTEXT_AXES and their comments.
// Feedback entered in those columns directly is read back the same way (withTableFeedback).
// Nothing here talks to Airtable; src/lib/server/portal/aisfReview.ts and sync.ts do.
import { CONTEXT_AXES, PERCENTILES, type ContextAxis, type Database, type MembershipApplication, type Person } from './model.ts';

/** One block as the table holds it: empty cells are ''. */
export type Block = { facilitator: string; comments: string } & Record<ContextAxis, string>;
/** One facilitator's feedback on one fellow, ready to write. */
export type Feedback = Block;
/** A row of the table: its two blocks and what identifies the applicant. */
export type Row = { id: string; maiaId: string; email: string; term: string; source: string; blocks: [Block, Block] };
/** A fellow with feedback: every way a row can be theirs, and the feedback, oldest first. */
export type Fellow = { applicationIds: string[]; maiaId: string; emails: string[]; feedback: Feedback[] };

export const EMPTY: Block = { facilitator: '', understanding: '', participation: '', interest: '', comments: '' };
const KEYS = ['facilitator', ...Object.keys(CONTEXT_AXES), 'comments'] as (keyof Block)[];
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const blank = (block: Block) => KEYS.every(key => !block[key].trim());
const equal = (a: Block, b: Block) => KEYS.every(key => a[key].trim() === b[key].trim());

/** The term codes the table uses (FA26, IAP27, SP27, SU27), in the order they happen. */
export function termRank(term: string): number {
	const [, season, year] = term.match(/^(IAP|SP|SU|FA)(\d{2})$/) ?? [];
	return season ? Number(year) * 10 + ['IAP', 'SP', 'SU', 'FA'].indexOf(season) : -1;
}
/** Feedback is written to applications from this term on; earlier ones are history. */
export const FROM_TERM = 'FA26';
export const current = (term: string) => termRank(term) >= termRank(FROM_TERM);

/** What one entry of an application's `context` becomes, with the option names the table's columns have. */
export function feedbackOf(entry: NonNullable<MembershipApplication['context']>[number], people: Pick<Person, 'id' | 'name'>[]): Feedback | null {
	const name = people.find(p => p.id === entry.by)?.name.trim();
	if (!name) return null;
	const standing = (axis: ContextAxis) => PERCENTILES[entry.ratings[axis] as keyof typeof PERCENTILES] ?? '';
	return { facilitator: name, understanding: standing('understanding'), participation: standing('participation'), interest: standing('interest'), comments: entry.note?.trim() ?? '' };
}

const cell = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
/** One of a row's two blocks, read by column name. */
export const blockOf = (fields: Record<string, unknown>, n: 1 | 2): Block => ({
	facilitator: cell(fields[`AISF review ${n}: Facilitator`]), understanding: cell(fields[`AISF review ${n}: Understanding of the material`]),
	participation: cell(fields[`AISF review ${n}: Contribution to discussions`]), interest: cell(fields[`AISF review ${n}: Interest in AI safety`]), comments: cell(fields[`AISF review ${n}: Comments`])
});

/** The application with the feedback its row holds. Feedback given in the portal stays as it is, and is written over the
 * table's. Any other comes from the table and follows it: changed there, it changes here, and emptied there, it goes.
 * A block counts when its name is a facilitator's, one of the applicant's own cohort first, and nobody else's. */
export function withTableFeedback(m: MembershipApplication, fields: Record<string, unknown>, d: Pick<Database, 'people' | 'cohorts'>, today: string): MembershipApplication {
	const own = (m.context ?? []).filter(entry => !entry.table);
	const cohortId = d.people.find(p => p.id === m.personId)?.cohortId;
	const leads = (ids: string[], name: string) => d.people.filter(p => ids.includes(p.id) && same(p.name, name));
	const read: NonNullable<MembershipApplication['context']> = [];
	for (const block of [blockOf(fields, 1), blockOf(fields, 2)]) {
		if (!block.facilitator) continue;
		const theirs = leads(d.cohorts.find(c => c.id === cohortId)?.facilitatorIds ?? [], block.facilitator);
		const named = theirs.length ? theirs : leads(d.cohorts.flatMap(c => c.facilitatorIds), block.facilitator);
		const by = named.length === 1 ? named[0].id : undefined;
		if (!by || [...own, ...read].some(entry => entry.by === by)) continue;
		const ratings = Object.fromEntries((Object.keys(CONTEXT_AXES) as ContextAxis[]).flatMap(axis => {
			const standing = Object.entries(PERCENTILES).find(([, label]) => same(label, block[axis]));
			return standing ? [[axis, Number(standing[0])]] : [];
		}));
		if (!Object.keys(ratings).length && !block.comments) continue;
		const entry = { by, ratings, note: block.comments || undefined, table: true as const };
		const known = m.context?.find(k => k.by === by && (k.note ?? '') === block.comments && Object.keys(CONTEXT_AXES).every(axis => k.ratings[axis as ContextAxis] === entry.ratings[axis as keyof typeof entry.ratings]));
		read.push({ ...entry, at: known?.at ?? today });
	}
	const context = [...own, ...read];
	return { ...m, context: context.length ? context : m.context && [] };
}

/** Everyone with feedback given in the portal, one entry per fellow however many applications they have. A facilitator
 * who gave feedback on two of a fellow's applications counts once, with the later of the two. */
export function fellows(membership: MembershipApplication[], people: Pick<Person, 'id' | 'name' | 'email'>[]): Fellow[] {
	type Gathering = Fellow & { entries: Map<string, { at: string; feedback: Feedback }> };
	const byKey = new Map<string, Gathering>();
	for (const application of membership) {
		const given = application.context?.filter(entry => !entry.table);
		if (!given?.length) continue;
		const person = people.find(p => p.id === application.personId);
		const maiaId = application.airtable?.maiaId?.trim() ?? '';
		const key = application.personId || maiaId || application.email.toLowerCase();
		const fellow: Gathering = byKey.get(key) ?? { applicationIds: [], maiaId: '', emails: [], feedback: [], entries: new Map() };
		byKey.set(key, fellow);
		fellow.applicationIds.push(application.id);
		fellow.maiaId ||= maiaId;
		for (const email of [application.email, person?.email]) if (email && !fellow.emails.includes(email.toLowerCase())) fellow.emails.push(email.toLowerCase());
		for (const entry of given) {
			const feedback = feedbackOf(entry, people);
			const known = fellow.entries.get(entry.by);
			if (feedback && (!known || entry.at >= known.at)) fellow.entries.set(entry.by, { at: entry.at, feedback });
		}
	}
	return [...byKey.values()].map(({ entries, ...fellow }) => ({
		...fellow, feedback: [...entries.values()].sort((a, b) => a.at.localeCompare(b.at) || a.feedback.facilitator.localeCompare(b.feedback.facilitator)).map(e => e.feedback)
	}));
}

/** Whether a row of the table is this fellow's: the application itself (the table's Record Link ends in the
 * application's id), their MAIA ID, or, when the portal has no MAIA ID for them, their address. */
export function isTheirs(row: Row, fellow: Fellow): boolean {
	if (fellow.applicationIds.includes(row.source)) return true;
	if (fellow.maiaId) return !!row.maiaId && row.maiaId === fellow.maiaId;
	return !!row.email && fellow.emails.includes(row.email.toLowerCase());
}

/** Where each facilitator's feedback goes on one row. A facilitator already named in a block keeps it; a new
 * one takes the first block with nothing in it; with both blocks taken a third is left out and named in
 * `skipped`. A block naming someone else, or filled in by hand, is never touched. */
export function assign(blocks: [Block, Block], feedback: Feedback[]): { writes: { slot: 0 | 1; block: Block }[]; skipped: string[] } {
	const next: Block[] = [...blocks];
	const writes: { slot: 0 | 1; block: Block }[] = [];
	const skipped: string[] = [];
	const put = (slot: number, block: Block) => {
		if (!equal(next[slot], block)) writes.push({ slot: slot as 0 | 1, block });
		next[slot] = block;
	};
	const waiting: Feedback[] = [];
	for (const entry of feedback) {
		const slot = next.findIndex(block => same(block.facilitator, entry.facilitator));
		if (slot >= 0) put(slot, entry);
		else waiting.push(entry);
	}
	for (const entry of waiting) {
		const slot = next.findIndex(blank);
		if (slot >= 0) put(slot, entry);
		else skipped.push(entry.facilitator);
	}
	return { writes, skipped };
}
