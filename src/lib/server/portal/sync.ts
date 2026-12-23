// Keeps membership applications in step with the Membership Applications table in Airtable, the base exec
// decide in. The table is the source: every application, its answers, its decision and each reviewer's rating
// are read from it, and what the table says replaces what the portal held. The portal writes two things back:
// an exec's review, to that reviewer's "<First name> rating" and "<First name> comments" columns, the
// decision its ratings give or an exec picked (decisionRule.ts), to the Decision column, and facilitator feedback, to the "AISF review" columns (aisfReview.ts).
// Feedback entered in those columns directly is read like the ratings, unless the same facilitator gave theirs in the portal. It never
// touches "Send decision email" or "Decision Email Sent", so no email goes out from here.
// One run does all of it, in this order: reviews saved here that the table does not have yet are written, the
// table is read, Pangram results and facilitator feedback are written. It runs every ten minutes on a schedule
// (/portal/api/applications-sync), at most that often when someone opens the portal, and a review is also
// written the moment it is saved. Running it again changes nothing.
//   PORTAL_REVIEW_TOKEN  a personal access token that can read and write records in that base. Without it
//                        PORTAL_PEOPLE_TOKEN is tried, then PORTAL_AIRTABLE_TOKEN (which may only read).
// With PORTAL_PEOPLE_TOKEN, the decision emails MAIA People records also mark who has already heard.
import { env } from '$env/dynamic/private';
import { withTableFeedback } from '$lib/portal/aisfReview';
import { didAisf, fewSessions, settleDecision } from '$lib/portal/decisionRule';
import { absorb, finalCells, hasPangram, knownFor, mergeApplication, mergedFrom, pangramCells, reviewCells, tableApplication, withDecisionEmail } from '$lib/portal/memberApps';
import { drift, type Drift } from '$lib/portal/memberAppsDrift';
import { isExample, type Database, type MembershipApplication } from '$lib/portal/model';
import { syncFacilitatorFeedback, type ReviewSync } from './aisfReview';
import { load, save, sql, transact } from './db';
import { decisionEmails } from './maiaPeople';

const TABLE = 'https://api.airtable.com/v0/app1M6JuPzwIFSo00/tblwEYXTh6rv378Ga';
const EVERY = 10 * 60 * 1000;
let last = 0;
let running: Promise<void> | undefined;

const token = () => env.PORTAL_REVIEW_TOKEN || env.PORTAL_PEOPLE_TOKEN || env.PORTAL_AIRTABLE_TOKEN;
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

async function records() {
	const rows: Parameters<typeof tableApplication>[0][] = [];
	let offset: string | undefined;
	do {
		const url = new URL(TABLE);
		url.searchParams.set('pageSize', '100');
		if (offset) url.searchParams.set('offset', offset);
		const response = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(15000) });
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
		const page = (await response.json()) as { records: typeof rows; offset?: string };
		rows.push(...page.records);
		offset = page.offset;
	} while (offset);
	return rows;
}

/** A value as text with its keys in order and nothing empty, to tell whether two hold the same. */
const canon = (value: unknown): string => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
	? Object.fromEntries(Object.entries(v).filter(([, item]) => item !== null && item !== undefined).sort(([a], [b]) => a.localeCompare(b))) : v));

/** Whether the token can read the table and write to it, as HTTP statuses. The write names a row that does not
 * exist, so nothing changes: 403 means no write access, 404 or 422 means the write was allowed. */
export async function probe(): Promise<{ token: boolean; read?: number; write?: number }> {
	if (!token()) return { token: false };
	const read = await fetch(`${TABLE}?maxRecords=1&fields%5B%5D=Term`, { headers: headers(), signal: AbortSignal.timeout(15000) });
	const write = await fetch(TABLE, { method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000), body: JSON.stringify({ records: [{ id: 'rec00000000000000', fields: {} }] }) });
	return { token: true, read: read.status, write: write.status };
}

type Review = MembershipApplication['reviews'][number];
const same = (a: Review, b: Review) => a.by === b.by && a.stance === b.stance && (a.note ?? '') === (b.note ?? '');

/** Writes reviews saved in the portal to their reviewers' columns, and decisions and statuses to the row's
 * Decision and Review status, then marks them as written. Only for `applicationId` when one is given. Gives back how many reviews were
 * written and how many could not be. */
export async function pushReviews(d: Database, applicationId?: string): Promise<{ written: number; waiting: number }> {
	const people = d.people.filter(p => !isExample(p.id));
	const done: { id: string; review: Review }[] = [];
	type Taken = { id: string; by: string; note?: string };
	const emptied: Taken[] = [];
	type Final = { id: string; value?: string; stage?: string };
	const patches: { id: string; fields: Record<string, string | null>; reviews: { id: string; review: Review }[]; taken: Taken[]; final?: Final }[] = [];
	const finals: Final[] = [];
	let waiting = 0;
	for (const m of d.membership) {
		if (applicationId && m.id !== applicationId) continue;
		const patch = { id: m.airtable?.row ?? '', fields: {} as Record<string, string | null>, reviews: [] as { id: string; review: Review }[], taken: [] as Taken[] };
		for (const review of m.reviews.filter(r => r.pending)) {
			const person = people.find(p => p.id === review.by);
			const cells = person && reviewCells(person, people, review);
			// No row in the table, or no columns for this reviewer: it stays in the portal, and Checks says so.
			if (!patch.id || !cells) waiting++;
			else Object.assign(patch.fields, cells), patch.reviews.push({ id: m.id, review });
		}
		// A rating taken back: its cell is emptied, and the comment left with it is kept.
		for (const { by, note, pending } of m.airtable?.withdrawn ?? []) {
			if (!pending) continue;
			const person = people.find(p => p.id === by);
			const cells = person && reviewCells(person, people, { stance: '', note });
			if (!patch.id || !cells) waiting++;
			else Object.assign(patch.fields, cells), patch.taken.push({ id: m.id, by, note });
		}
		// A decision or review status saved here: the option, or an empty cell. Nothing else on the row changes.
		const cells = finalCells(m);
		const final = cells ? { id: m.id, value: 'Decision' in cells ? cells.Decision ?? '' : undefined, stage: 'Review status' in cells ? cells['Review status'] ?? '' : undefined } : undefined;
		if (cells) Object.assign(patch.fields, cells);
		if (patch.reviews.length || patch.taken.length || final) patches.push({ ...patch, final });
	}
	if (patches.length && !token()) return { written: 0, waiting: waiting + patches.reduce((sum, p) => sum + p.reviews.length, 0) };
	// typecast: a rating, Decision or Review status option the table doesn't list yet (AISF apply, say) is added on first use.
	for (let at = 0; at < patches.length; at += 10) {
		const batch = patches.slice(at, at + 10);
		const response = await fetch(TABLE, { method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000), body: JSON.stringify({ records: batch.map(({ id, fields }) => ({ id, fields })), typecast: true }) });
		if (response.ok) done.push(...batch.flatMap(patch => patch.reviews)), emptied.push(...batch.flatMap(patch => patch.taken)), finals.push(...batch.flatMap(patch => (patch.final ? [patch.final] : [])));
		else {
			waiting += batch.reduce((sum, patch) => sum + patch.reviews.length, 0);
			console.error(`Writing exec reviews to Airtable failed: ${response.status} ${(await response.text()).slice(0, 200)}`);
		}
	}
	if (done.length || emptied.length || finals.length) {
		await transact(async (tx, now) => {
			// A review or decision changed again since it was read is still to be written.
			const membership = now.membership.map(m => {
				const final = finals.find(item => item.id === m.id && m.airtable?.finalPending && (m.airtable.final ?? '') === item.value);
				if (final) m = { ...m, airtable: { ...m.airtable, finalPending: undefined } };
				const stage = finals.find(item => item.id === m.id && m.airtable?.stagePending && (m.airtable.stage ?? '') === item.stage);
				if (stage) m = { ...m, airtable: { ...m.airtable, stagePending: undefined } };
				const gone = (w: { by: string; note?: string }) => emptied.some(item => item.id === m.id && item.by === w.by && item.note === w.note);
				if (m.airtable?.withdrawn?.some(w => w.pending && gone(w))) m = { ...m, airtable: { ...m.airtable, withdrawn: m.airtable.withdrawn.map(w => (w.pending && gone(w) ? { by: w.by, note: w.note } : w)) } };
				const written = done.filter(item => item.id === m.id);
				if (!written.some(item => m.reviews.some(r => r.pending && same(r, item.review)))) return m;
				return { ...m, reviews: m.reviews.map(r => (r.pending && written.some(item => same(r, item.review)) ? { by: r.by, stance: r.stance, note: r.note, scores: r.scores, at: r.at } : r)) };
			});
			await save(tx, now, { ...now, membership });
		});
	}
	return { written: done.length, waiting };
}

/** After an exec saves a review: to the table straight away. A failure is logged and the scheduled run tries
 * again; the save itself has already happened. */
export async function pushReview(d: Database, applicationId: string): Promise<void> {
	try {
		await pushReviews(d, applicationId);
	} catch (problem) {
		console.error('Writing an exec review to Airtable failed', problem);
	}
}

/** What a run did, as counts: nothing here names anyone. */
export type ApplicationSync = {
	rows: number; applications: number; added: number; changed: number; outside: number;
	reviewsWritten: number; reviewsWaiting: number; pangramWritten: number; feedback: ReviewSync | null;
};

/** One full run. `dry` reads and compares, and writes nothing anywhere. */
export async function syncApplications(dry = false): Promise<ApplicationSync | null> {
	if (!token()) return null;
	const pushed = dry ? { written: 0, waiting: 0 } : await pushReviews(await load(sql()));
	const [rows, emails] = await Promise.all([
		records(),
		// A failed read leaves the applications as the table has them.
		decisionEmails().catch(error => (console.error('Reading decision emails from MAIA People failed', error), new Map()))
	]);
	const today = new Date().toISOString().slice(0, 10);
	const run = await transact(async (tx, d) => {
		const owners = new Set(d.people.filter(p => !isExample(p.id) && reviewCells(p, d.people, { stance: '' })).map(p => p.id));
		const claimed = new Set<string>();
		let added = 0;
		let changed = 0;
		const fresh = rows.flatMap(row => {
			const read = tableApplication(row, d.people, today);
			if (!read) return [];
			const known = knownFor(read, d.membership.filter(m => !claimed.has(m.id)));
			const joined = withTableFeedback(mergeApplication(withDecisionEmail(read, emails), known, owners), row.fields, d, today);
			const merged = settleDecision(joined, didAisf(d, joined), !!fewSessions(d, joined));
			// Two rows copied from the same application: the first is the application, the second is skipped.
			if (claimed.has(merged.id)) return (console.error(`Membership Applications row ${row.id} repeats another row's application and was skipped`), []);
			claimed.add(merged.id);
			if (!known) added++;
			else if (canon(known) !== canon(merged)) changed++;
			return [merged];
		});
		// A row merged into another is gone from the table: what the portal held for it moves to the row that
		// took it in, and its own entry goes.
		const tookIn = new Map(rows.flatMap(row => mergedFrom(row.fields).map(id => [id, row.id] as const)));
		const left = d.membership.filter(m => !claimed.has(m.id));
		const merged = left.filter(gone => {
			const at = fresh.findIndex(m => m.airtable?.row === (tookIn.get(gone.id) ?? tookIn.get(gone.airtable?.row ?? '')));
			if (at >= 0) fresh[at] = absorb(fresh[at], gone);
			return at >= 0;
		});
		// Applications sent from the portal's account page have no row. They stay as they are.
		const outside = left.filter(m => !merged.includes(m));
		const membership = [...fresh, ...outside].sort((a, b) => b.at.localeCompare(a.at));
		if (!dry) await save(tx, d, { ...d, membership });
		return { rows: rows.length, applications: fresh.length, added, changed, outside: outside.length, next: { ...d, membership } };
	});
	const { next, ...counts } = run;
	// A status or decision the run just gave goes to the table now, before anyone there picks one over the old.
	if (!dry && next.membership.some(m => m.airtable?.stagePending || m.airtable?.finalPending)) await pushReviews(next);
	// Pangram results are the portal's: each goes to its row's four Pangram cells, where they differ.
	const cells = new Map(rows.map(row => [row.id, row.fields]));
	const results = next.membership.flatMap(m => {
		const fields = m.ai && m.airtable?.row ? cells.get(m.airtable.row) : undefined;
		const wanted = m.ai && fields ? pangramCells(m.ai) : undefined;
		return wanted && !hasPangram(fields!, wanted) ? [{ id: m.airtable!.row!, fields: Object.fromEntries(Object.entries(wanted).map(([key, value]) => [key, value === '' ? null : value])) }] : [];
	});
	let pangramWritten = 0;
	for (let at = 0; !dry && at < results.length; at += 10) {
		// typecast: a label Pangram has not used before becomes a new option of the column.
		const response = await fetch(TABLE, { method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000), body: JSON.stringify({ records: results.slice(at, at + 10), typecast: true }) });
		if (response.ok) pangramWritten += Math.min(10, results.length - at);
		else console.error(`Writing Pangram results to Airtable failed: ${response.status} ${(await response.text()).slice(0, 200)}`);
	}
	const feedback = dry ? null : await syncFacilitatorFeedback(next);
	return { ...counts, pangramWritten: dry ? results.length : pangramWritten, reviewsWritten: pushed.written, reviewsWaiting: next.membership.reduce((sum, m) => sum + m.reviews.filter(r => r.pending).length, 0), feedback };
}

/** Where the portal and the table disagree right now, as counts. Changes nothing. */
export async function driftNow(): Promise<Drift | null> {
	if (!token()) return null;
	const [rows, d] = await Promise.all([records(), load(sql())]);
	return drift(rows, d.membership, d.people.filter(p => !isExample(p.id)));
}

/** The run for when someone opens the portal: at most every ten minutes, and never an error to the page. */
export function syncMemberApplications(): Promise<void> | undefined {
	if (!token() || Date.now() - last < EVERY) return running;
	last = Date.now();
	running = syncApplications().then(() => undefined, error => console.error('Member application sync failed', error));
	return running;
}
