// Facilitator feedback given in the portal (the Membership view under AISF facilitation) is copied to the
// Membership Applications table of the base exec decide in, into the "AISF review 1:" and "AISF review 2:"
// columns. This only writes, and only those ten columns. Feedback entered in the table itself is read by sync.ts.
// It runs as the last step of the applications sync (sync.ts).
//   PORTAL_REVIEW_TOKEN  a personal access token that can read and write records in that base
//                        (PORTAL_PEOPLE_TOKEN is tried when it is unset)
// Without a token nothing is sent. Which block a facilitator gets, and what is never overwritten, is decided
// in src/lib/portal/aisfReview.ts.
import { env } from '$env/dynamic/private';
import type { Database } from '$lib/portal/model';
import { isExample } from '$lib/portal/model';
import { EMPTY, assign, current, fellows, isTheirs, type Block, type Row } from '$lib/portal/aisfReview';

const TABLE = 'https://api.airtable.com/v0/app1M6JuPzwIFSo00/tblwEYXTh6rv378Ga';
// Field ids, so a renamed column keeps working.
const F = { maiaId: 'fldJFRKZmGhnsAlHX', email: 'fldgNZ4iL7D8DfAlf', term: 'fldRbe2v2uwjL9MQ1', source: 'fldQ8x7W1NkAuGSpn' };
const BLOCKS: Record<keyof Block, string>[] = [
	{ facilitator: 'fld7ubBazulz5JsR5', understanding: 'fldudcacAaM0s8Z4w', participation: 'fldxzKQGlK0fnJVeT', interest: 'fldRZq6G5XZUAFSwL', comments: 'fldeDghdn5H38scLT' },
	{ facilitator: 'fldHbwqkn7ayGQiOM', understanding: 'fldmgDFJ1PaRqDpbQ', participation: 'fldPxxVJ9qycMtKKX', interest: 'fldqbEh4jcnyZBnEx', comments: 'fldXwpilSp2rf65hX' }
];
const KEYS = Object.keys(EMPTY) as (keyof Block)[];

const token = () => env.PORTAL_REVIEW_TOKEN || env.PORTAL_PEOPLE_TOKEN;
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const text = (value: unknown) => (typeof value === 'string' ? value : '');

async function rows(): Promise<Row[]> {
	const all: Row[] = [];
	let offset: string | undefined;
	do {
		const url = new URL(TABLE);
		url.searchParams.set('pageSize', '100');
		url.searchParams.set('returnFieldsByFieldId', 'true');
		for (const id of [...Object.values(F), ...BLOCKS.flatMap(block => Object.values(block))]) url.searchParams.append('fields[]', id);
		if (offset) url.searchParams.set('offset', offset);
		const response = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(15000) });
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
		const page = (await response.json()) as { records: { id: string; fields: Record<string, unknown> }[]; offset?: string };
		for (const { id, fields } of page.records) {
			const block = (ids: Record<keyof Block, string>) => Object.fromEntries(KEYS.map(key => [key, text(fields[ids[key]])])) as Block;
			all.push({
				id, maiaId: text(fields[F.maiaId]).trim(), email: text(fields[F.email]).trim(), term: text(fields[F.term]),
				source: text(fields[F.source]).replace(/\/+$/, '').split('/').pop() ?? '', blocks: [block(BLOCKS[0]), block(BLOCKS[1])]
			});
		}
		offset = page.offset;
	} while (offset);
	return all;
}

/** What a run did, as counts: nothing here names anyone. */
export type ReviewSync = { entries: number; fellows: number; matched: number; unmatched: number; written: number; skipped: number };

/** Brings the table's review blocks up to date with the portal's facilitator feedback: for one application's
 * fellow, or for everyone. Running it again changes nothing. */
export async function syncFacilitatorFeedback(d: Database, applicationId?: string): Promise<ReviewSync | null> {
	if (!token()) return null;
	const real = { membership: d.membership.filter(m => !isExample(m.id) && !isExample(m.personId)), people: d.people.filter(p => !isExample(p.id)) };
	const everyone = fellows(real.membership, real.people).filter(fellow => !applicationId || fellow.applicationIds.includes(applicationId));
	const run: ReviewSync = { entries: everyone.reduce((sum, fellow) => sum + fellow.feedback.length, 0), fellows: everyone.length, matched: 0, unmatched: 0, written: 0, skipped: 0 };
	if (!everyone.length) return run;
	const table = (await rows()).filter(row => current(row.term));
	const records: { id: string; fields: Record<string, string | null> }[] = [];
	for (const fellow of everyone) {
		const theirs = table.filter(row => isTheirs(row, fellow));
		if (theirs.length) run.matched++;
		else run.unmatched++;
		for (const row of theirs) {
			const { writes, skipped } = assign(row.blocks, fellow.feedback);
			run.skipped += skipped.length;
			if (skipped.length) console.error(`Facilitator feedback not written to Airtable row ${row.id}: both review blocks are taken (${skipped.length} left out)`);
			if (!writes.length) continue;
			run.written += writes.length;
			records.push({ id: row.id, fields: Object.fromEntries(writes.flatMap(({ slot, block }) => KEYS.map(key => [BLOCKS[slot][key], block[key] || null]))) });
		}
	}
	for (let at = 0; at < records.length; at += 10) {
		const response = await fetch(TABLE, { method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000), body: JSON.stringify({ records: records.slice(at, at + 10) }) });
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	}
	return run;
}

/** After a facilitator saves feedback: that fellow's rows, straight away, or everyone's after a ranking. A failure is logged and the scheduled
 * run (/portal/api/applications-sync) catches up; the save itself has already happened. */
export async function pushFacilitatorFeedback(d: Database, applicationId?: string): Promise<void> {
	try {
		await syncFacilitatorFeedback(d, applicationId);
	} catch (problem) {
		console.error('Writing facilitator feedback to Airtable failed', problem);
	}
}
