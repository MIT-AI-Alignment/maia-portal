// The rows behind Admin > Requests (lib/portal/requests.ts), read from Airtable and written back when someone
// acts on one. The server holds its last reading in memory, so the page has something to show while it reads again. Reimbursements,
// Conference Travel Requests and Portal Support are in MAIA Operations 2026-27. Compute
// Requests is CBAI's table, shared with AISST, so only the rows marked MAIA are read or changed.
//   PORTAL_FORMS_TOKEN, PORTAL_REVIEW_TOKEN, PORTAL_PEOPLE_TOKEN  tried in that order, as each opens different bases
import { env } from '$env/dynamic/private';
import { money } from '$lib/portal/portalForms';
import { MOVES, dollars, noteLine, stageOf, statusAfter, statusLabel, type Kind, type Request } from '$lib/portal/requests';
import { dayKey } from '$lib/portal/format';
import { Refused } from './act';

type Row = { id: string; createdTime: string; fields: Record<string, unknown> };
type Source = {
	base: string;
	table: string;
	status: string;
	/** Exec's own notes on the row, where the table has a place for them. */
	notes?: string;
	/** Who approved it, by name. */
	by?: string;
	/** The amount approved. */
	approved?: string;
	/** Which rows are MAIA's. */
	ours?: (fields: Row['fields']) => boolean;
	read: (row: Row) => Omit<Request, 'id' | 'kind' | 'sent' | 'status' | 'notes' | 'approved'>;
};

type Attached = { filename: string; url: string }[] | undefined;
const attached = (value: unknown) => ((value as Attached) ?? []).map(file => ({ name: file.filename, url: file.url }));
const text = (value: unknown) => (Array.isArray(value) ? value.join(', ') : value === undefined || value === null ? '' : String(value)).trim();
const amount = (value: unknown) => (typeof value === 'number' ? value : null);
const cash = (value: unknown) => (typeof value === 'number' ? dollars(value) : '');
/** The lines that have something in them. */
const filled = (lines: [string, string][]) => lines.filter(([, value]) => value).map(([label, value]) => ({ label, value }));

const OPERATIONS_BASE = 'app1M6JuPzwIFSo00';
// Field ids, so a renamed column keeps working.
const SOURCES: Record<Kind, Source> = {
	reimbursement: {
		base: OPERATIONS_BASE, table: 'tblS6qESExhgA4G0R', status: 'flddPaAEeMC2bdeCo', notes: 'fld9UbXRNAHN2IChk', by: 'fldtkzoNKaKVjfm4c',
		read: ({ fields: f }) => ({
			name: text(f.fldAlcmVwpERRNk4G), email: text(f.fldrszq41ZHdDYBYb), what: text(f.fldPh0jFvnbwJ8Oz3) || text(f.fldtq0YU4cIA9iInE), spent: text(f.fld7sSsJan6s15vkZ) || undefined, amount: amount(f.fldRquJSa9ox87zVZ),
			details: filled([
				['Event', text(f.fldtq0YU4cIA9iInE) || text(f.fldziDiPObxv8Nrpa)], ['Expense date', text(f.fld7sSsJan6s15vkZ)], ['Payment', text(f.fld88w3aCKooAulEh)],
				['PayPal email', text(f.fldLLIqMNyzZgbZKz)], ['Approved by', text(f.fldtkzoNKaKVjfm4c)], ['Notes', text(f.fldJS0ahlJXVYKFIc)]
			]),
			files: attached(f.fld2PXEpxQB1IRPnl)
		})
	},
	travel: {
		base: OPERATIONS_BASE, table: 'tblTc4KXdZDKwzJIz', status: 'fldASg75xCqOWCVs5', notes: 'fldlhMYRsTc44v9A0', approved: 'fldrybyD7yBKLgJWf',
		read: ({ fields: f }) => ({
			name: text(f.fld2IaTr2CoU6oHV4), email: text(f.fld7j3aqZkJeQxZvM), what: text(f.fldzzEBsSHIaXcci8), amount: amount(f.fld6wukgGWek5jFZO), by: text(f.fldjix2VEdVHRtSAG) || undefined,
			details: filled([
				['In MAIA', text(f.fldg2phh3ajzlTf5t)], ['Where', text(f.fldTGzPHT4PdMcUlr)], ['Dates', [...new Set([text(f.fldEl6AvHEh3LpxhF), text(f.fldT47QhAQZpRrU3G)])].filter(Boolean).join(' to ')],
				['Website', text(f.fld1R4vY3n47suSZg)], ['Registration', text(f.fldlXJrIZeSR0Zuz1)], ['Why they want to go', text(f.fld1wv2khRaOyZ2JN)], ['What MAIA would pay for', text(f.fldOCQUIRPvYc8PrY)],
				['Whole trip', cash(f.fldFAQZIvxhIC5UCH)], ['Cost breakdown', text(f.fld3hwvmmjQICWiRS)], ['Other funding', text(f.fldm4UXG887wB5w37)], ['Can pay upfront', text(f.fldpG3qAOQHoaHMDE)],
				['Travel dates, where from, and room sharing', text(f.fldeJUrDLG7mJJWz8)], ['Notes', text(f.fldA0mqr3s5QiIbHW)]
			]),
			files: []
		})
	},
	compute: {
		base: 'appTt9u5DVOpinDbq', table: 'tblz2B5yJQDwlYcQh', status: 'fldlOfeqFUprcAXB3', ours: f => f.fld7Da1JSkv7L91PI === 'MAIA',
		read: ({ fields: f }) => {
			const use = text(f.fldVPwQzs9RYZVMay);
			return {
				name: text(f.fldETzz8ZsRz5MaOo), email: text(f.fld8Ntje4Z2Q5iLjw), amount: money(text(f.fldvOn8takyL6vPoP)),
				// The portal's own form opens with what they need access to; CBAI's form goes straight to the use, so its first line stands in.
				what: use.match(/^Access to: (.+)/)?.[1] ?? use.split('\n')[0],
				details: filled([
					['Use', use.replace(/^Access to: .+\s*/, '')],
					// The row shows a plain amount. Anything else they wrote ("~$800-900") is shown as written.
					['Estimated cost', money(text(f.fldvOn8takyL6vPoP)) === null ? text(f.fldvOn8takyL6vPoP) : ''], ['Needed until', text(f.fldDb3rBefxAdWTHD)], ['Notes', text(f.fldaRUtRKBbdoZzzl)]
				]),
				files: []
			};
		}
	},
	support: {
		base: OPERATIONS_BASE, table: 'tblLe6zTPDwPW3oS1', status: 'fld8BkYU04H47N0BN',
		read: ({ fields: f }) => ({
			name: text(f.fldUpwhNBa4k4bC17), email: text(f.fldK7QQshPDBQDzhI), what: text(f.fld8j9ZblwaPEhzod), amount: null,
			details: filled([
				['Assigned to', text((f.fldP24dMrHfOaf9pD as { name?: string } | undefined)?.name)], ['Email they log in with', text(f.fldT5V0skGbLM22Iq)],
				['New sign-in email', text(f.fldB6nkPYqsJdlxAq)], ['Already used by', text(f.fldVDkaSHXwNzY5To)], ['Other emails', text(f.fld00QhnfkycrO7K1)],
				['Details', text(f.fldsZjdc2cjhFkizQ)]
			]),
			files: attached(f.fld6L8scwi0oj4Bdj)
		})
	}
};

const keys = () => [...new Set([env.PORTAL_FORMS_TOKEN, env.PORTAL_REVIEW_TOKEN, env.PORTAL_PEOPLE_TOKEN].filter(Boolean))] as string[];

// The key that last opened each base, tried first the next time.
const opened = new Map<string, string>();
/** Asks Airtable with each key until one is let in. */
async function ask(path: string, init: RequestInit = {}) {
	const base = path.split('/')[0];
	const known = opened.get(base);
	let response: Response | undefined;
	for (const key of keys().sort((a, b) => Number(b === known) - Number(a === known))) {
		response = await fetch(`https://api.airtable.com/v0/${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000) });
		if (response.ok) opened.set(base, key);
		if (![401, 403, 404].includes(response.status)) break;
	}
	if (!response?.ok) throw new Error(`Airtable responded ${response?.status ?? 'nothing, as the portal has no key'}`);
	return response.json();
}

const shaped = (kind: Kind, row: Row): Request => {
	const source = SOURCES[kind];
	const approved = source.approved ? amount(row.fields[source.approved]) : null;
	return {
		id: row.id, kind, sent: row.createdTime, status: text(row.fields[source.status]), notes: source.notes ? text(row.fields[source.notes]) : '',
		...(approved !== null ? { approved } : {}), ...source.read(row)
	};
};

async function readKind(kind: Kind): Promise<Request[]> {
	const { base, table, ours } = SOURCES[kind];
	const found: Request[] = [];
	let offset = '';
	do {
		const page = (await ask(`${base}/${table}?${new URLSearchParams({ returnFieldsByFieldId: 'true', ...(offset ? { offset } : {}) })}`)) as { records: Row[]; offset?: string };
		// A row someone added in Airtable and never filled in is not a request.
		for (const row of page.records) if (Object.keys(row.fields).length && (!ours || ours(row.fields))) found.push(shaped(kind, row));
		offset = page.offset ?? '';
	} while (offset);
	return found;
}

let last: { requests: Request[]; at: number } | undefined;
// How many decisions this server has made. A reading that began before one is not held, as it may miss it.
let decided = 0;
// Airtable's links to receipts stop working after two hours.
const GOOD_FOR = 60 * 60_000;
/** The last full reading, if this server has a recent one. */
export const lastRequests = () => (last && Date.now() - last.at < GOOD_FOR ? { requests: last.requests, unread: [] as Kind[], old: true } : undefined);

/** Every request, and the kinds that could not be read. */
export async function readRequests(): Promise<{ requests: Request[]; unread: Kind[] }> {
	const kinds = Object.keys(SOURCES) as Kind[];
	const before = decided;
	const at = Date.now();
	const read = await Promise.allSettled(kinds.map(readKind));
	const unread = kinds.filter((kind, index) => {
		const one = read[index];
		if (one.status === 'rejected') console.error(`Reading ${kind} requests failed`, one.reason);
		return one.status === 'rejected';
	});
	const requests = read.flatMap(one => (one.status === 'fulfilled' ? one.value : []));
	if (!unread.length && before === decided) last = { requests, at };
	return { requests, unread };
}

export type Decision = { kind: Kind; id: string; move: string; seen: string; note: string; approved: string };

/** Makes one change, and returns the request as it is afterwards. */
export async function decide(who: string, asked: Decision): Promise<Request> {
	const source = SOURCES[asked.kind];
	const path = `${source.base}/${source.table}/${asked.id}?returnFieldsByFieldId=true`;
	const row = (await ask(path)) as Row;
	if (source.ours && !source.ours(row.fields)) throw new Refused(404, 'That request is not MAIA’s');
	const now = shaped(asked.kind, row);
	if (now.status !== asked.seen) throw new Refused(409, `Someone has already set this to ${statusLabel(now.status) || 'new'}`);
	const move = MOVES[asked.kind].find(one => one.id === asked.move);
	if (!move || !move.from.includes(stageOf(now))) throw new Refused(400, 'That change is not possible here');
	const approving = move.id === 'approve';
	const approved = approving && source.approved ? money(asked.approved) : null;
	if (approving && source.approved && approved === null) throw new Refused(400, 'Enter an amount, such as 420');
	const status = statusAfter(now, move, approved);
	const did = move.id === 'reopen' ? 'Reopened' : approved !== null ? `${status} ${dollars(approved)}` : move.id === 'paid' ? 'Marked as paid' : statusLabel(status);
	const fields: Record<string, unknown> = { [source.status]: status || null };
	if (source.notes) fields[source.notes] = [now.notes, noteLine(dayKey(new Date()), who, did, asked.note)].filter(Boolean).join('\n');
	if (source.by && move.id !== 'paid') fields[source.by] = approving ? who : '';
	if (source.approved && (approving || move.id === 'reopen')) fields[source.approved] = approved;
	const table = `${source.base}/${source.table}`;
	const { records } = (await ask(table, { method: 'PATCH', body: JSON.stringify({ returnFieldsByFieldId: true, records: [{ id: asked.id, fields }] }) })) as { records: Row[] };
	const after = shaped(asked.kind, records[0]);
	decided++;
	if (last) last = { ...last, requests: last.requests.map(one => (one.id === after.id ? after : one)) };
	return after;
}
