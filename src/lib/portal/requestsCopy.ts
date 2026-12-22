// The last copy of the requests this tab was sent, so Admin > Requests opens with it and is brought up to date
// behind it. Held in memory only: money and receipts never go into browser storage.
import type { Kind, Request } from './requests';

export type Copy = { requests: Request[]; unread: Kind[]; /** The server's own last copy, not yet checked against Airtable. */ old?: boolean };

let held: (Copy & { who: string }) | undefined;
let coming: { who: string; answer: Promise<Copy | null> } | undefined;
// How many decisions this tab has made. A read that began before one would put the old row back.
let decided = 0;

export const heldFor = (who: string): Copy | undefined => (held?.who === who ? held : undefined);

async function fetched(who: string, last: boolean): Promise<Copy | null> {
	const at = decided;
	const response = await fetch(`/portal/api/requests/${last ? '?last' : ''}`).catch(() => null);
	const sent = response?.ok ? ((await response.json().catch(() => null)) as Copy | null) : null;
	if (!sent) return null;
	const had = heldFor(who);
	if (had && at !== decided) return had;
	// A table that could not be read keeps the rows it had.
	held = { ...sent, who, requests: [...sent.requests, ...(had?.requests.filter(one => sent.unread.includes(one.kind)) ?? [])] };
	return held;
}

/** Something to show at once: this tab's copy, one already on its way, or the server's last. Null if there is none to be had. */
export function first(who: string): Promise<Copy | null> {
	const have = heldFor(who);
	if (have) return Promise.resolve({ ...have, old: true });
	if (coming?.who !== who) {
		const mine = { who, answer: fetched(who, true).finally(() => { if (coming === mine) coming = undefined; }) };
		coming = mine;
	}
	return coming!.answer;
}

/** The requests as Airtable has them now. */
export const latest = (who: string) => fetched(who, false);

/** Keeps a decision this tab has just made. */
export function keep(who: string, request: Request) {
	decided++;
	if (held?.who === who) held = { ...held, requests: held.requests.map(one => (one.id === request.id ? request : one)) };
}
