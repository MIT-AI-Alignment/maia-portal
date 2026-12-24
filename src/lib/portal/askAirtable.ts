// What Atlas may read in Airtable: MAIA People and MAIA Operations 2026-27, for exec, in a direct message or exec's
// own channels (ask.ts). It only ever reads, and only these two bases, whatever else the portal's key can open.
// The server's side, with the key, is server/portal/airtable.ts; `Get` stands for it here.
import { CURRENT } from './roleRows.ts';

/** `tables` has each table's id, so Atlas can link to the table itself when the key may not read the layout. */
export const BASES = {
	people: { id: 'appsXTn00J4MHSPWb', name: 'MAIA People', tables: { People: 'tblNp7yj8b90SOEXk', Prospects: 'tblxNhGmooRhl4Bkg', History: 'tblJkAJFjLUfOyBLt', 'Match review': 'tblvIDGuN4T9sM8s5', Papers: 'tblgCIPsSDJKFDXb1' } },
	operations: { id: 'app1M6JuPzwIFSo00', name: 'MAIA Operations 2026-27', tables: {
		'Membership Applications': 'tblwEYXTh6rv378Ga', 'Member Check-ins': 'tblfa5mouDg0ujCqn', Reimbursements: 'tblS6qESExhgA4G0R', 'AISF Referrals': 'tblXb1EOPIgBc4sQd', 'Membership Referrals': 'tblRMRjTyw8IwFF3C', 'Conference Travel Requests': 'tblTc4KXdZDKwzJIz',
		'AISF Fellow Referrals': 'tblNtZYNyU0WOytqR', 'Organizing Interest': 'tblvxmv3CfqofmBeh', 'Portal Support': 'tblLe6zTPDwPW3oS1'
	} }
} as const;
export type Base = keyof typeof BASES;
/** Asks Airtable for an address under /v0/. Throws when it refuses. */
export type Get = (base: Base, path: string, params: [string, string][]) => Promise<unknown>;

type Field = { name: string; type?: string };
type Table = { name: string; id: string; fields: Field[] };
export const WAYS = ['contains', 'is', 'before', 'after', 'empty', 'filled'] as const;
export type Asked = { base: Base; table?: string; where?: { field: string; how: (typeof WAYS)[number]; value?: string }[]; fields?: string[]; count_by?: string };

/** Kept from everyone, exec included: how someone is paid, and feedback that may be anonymous (David decides on that). */
const TABLES_HELD = /feedback|payroll/i;
/** MAIA People's old role table, which nothing writes to since History took it over (roleRows.ts): its answers would be out of date. */
const OLD = 'tblJ6u9Y7XQgLeXni';
const HELD = /payroll|salary|\bpay rate|bank|routing|account number|pay ?pal|venmo|zelle|password|\bssn\b|social security|passport/i;
/** Said in a direct message only. */
const PERSONAL = /phone|dietary|allerg|home address/i;

const quoted = (text: string) => `'${String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const plain = (text: string) => text.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
/** Values as the person sees them in Airtable, so a linked record reads as its name. */
const SHOWN: [string, string][] = [['cellFormat', 'string'], ['timeZone', 'America/New_York'], ['userLocale', 'en-us'], ['pageSize', '100']];
type Page = { records: { fields: Record<string, unknown> }[]; offset?: string };

/** The tables of a base that may be read, with their fields. Without leave to read the layout, fields come from the first rows. */
async function tablesOf(get: Get, base: Base): Promise<Table[]> {
	try {
		const { tables } = (await get(base, `meta/bases/${BASES[base].id}/tables`, [])) as { tables: Table[] };
		return tables.filter(table => !TABLES_HELD.test(table.name) && table.id !== OLD);
	} catch {
		return Object.entries(BASES[base].tables).map(([name, id]) => ({ name, id, fields: [] }));
	}
}
async function fieldsOf(get: Get, base: Base, table: Table): Promise<Field[]> {
	if (table.fields.length) return table.fields;
	const { records } = (await get(base, `${BASES[base].id}/${encodeURIComponent(table.id)}`, SHOWN)) as Page;
	return [...new Set(records.flatMap(row => Object.keys(row.fields)))].map(name => ({ name }));
}

const PAGES = 60;
const ROWS = 25;
export async function readAirtable(get: Get, asked: Asked, dm: boolean, now = () => Date.now()): Promise<string> {
	const base = BASES[asked.base];
	if (!base) return 'Only MAIA People and MAIA Operations 2026-27 can be read.';
	const tables = await tablesOf(get, asked.base);
	if (!asked.table) return `${base.name} has these tables: ${tables.map(table => table.name).join(', ')}. Ask for one to read it.`;
	const table = tables.find(one => plain(one.name) === plain(asked.table!));
	if (!table) return TABLES_HELD.test(asked.table) ? 'That table is kept out of Atlas for everyone. Say so if they ask for it.' : `${base.name} has no table of that name. It has: ${tables.map(one => one.name).join(', ')}.`;
	const all = await fieldsOf(get, asked.base, table);
	const open = all.filter(field => !HELD.test(field.name) && (dm || !PERSONAL.test(field.name)));
	const known = (name: string) => open.find(field => plain(field.name) === plain(name))?.name;
	const used = [...(asked.where ?? []).map(one => one.field), ...(asked.fields ?? []), ...(asked.count_by ? [asked.count_by] : [])];
	const wrong = used.filter(name => !known(name));
	if (wrong.length) {
		const held = wrong.filter(name => all.some(field => plain(field.name) === plain(name)));
		return `${held.length ? `${held.join(', ')} can't be given ${dm || held.some(name => HELD.test(name)) ? 'here' : 'in a channel, only in a direct message'}. ` : ''}${wrong.length > held.length ? `${table.name} has no field ${wrong.filter(name => !held.includes(name)).join(', ')}. ` : ''}Its fields: ${open.map(field => field.name).join(', ')}.`;
	}
	const tests = (asked.where ?? []).map(({ field, how, value = '' }) => {
		const cell = `{${known(field)}}`;
		if (how === 'empty') return `(${cell} & '') = ''`;
		if (how === 'filled') return `(${cell} & '') != ''`;
		if (how === 'before' || how === 'after') return `IS_${how.toUpperCase()}(${cell}, ${quoted(value)})`;
		return how === 'is' ? `LOWER(${cell} & '') = ${quoted(value.toLowerCase())}` : `FIND(${quoted(value.toLowerCase())}, LOWER(${cell} & ''))`;
	});
	// A row that a later one replaced is no longer true, so it is only given when asked for.
	if (table.id === BASES.people.tables.History && !used.some(name => plain(name) === 'replaced by')) tests.push(CURRENT);
	// A list shows the fields asked for. Without any, everything of a few rows, and the first fields of many.
	const wanted = (asked.fields ?? []).map(name => known(name)!);
	const by = asked.count_by && known(asked.count_by);
	const asking = by && !wanted.length ? [by] : wanted;
	const params: [string, string][] = [...SHOWN, ...(tests.length ? [['filterByFormula', tests.length > 1 ? `AND(${tests.join(', ')})` : tests[0]] as [string, string]] : []), ...asking.map((name): [string, string] => ['fields[]', name])];
	const rows: Page['records'] = [];
	let offset: string | undefined, whole = true;
	const until = now() + 25_000;
	for (let page = 0; ; page++) {
		const got = (await get(asked.base, `${base.id}/${encodeURIComponent(table.id)}`, [...params, ...(offset ? [['offset', offset] as [string, string]] : [])])) as Page;
		rows.push(...got.records);
		offset = got.offset;
		if (!offset) break;
		if (page + 1 >= PAGES || now() > until) { whole = false; break; }
	}
	const lines = [`${table.name} in ${base.name}: ${whole ? '' : 'more than '}${rows.length} ${rows.length === 1 ? 'row' : 'rows'}${asked.where?.length ? ' match' : ''}.`];
	if (!rows.length) return `${lines[0]} Say what you looked for and where.`;
	if (by) {
		const counts = new Map<string, number>();
		for (const row of rows) { const value = String(row.fields[by] ?? '').trim() || '(empty)'; counts.set(value, (counts.get(value) ?? 0) + 1); }
		const sorted = [...counts].sort((a, b) => b[1] - a[1]);
		lines.push(`By ${by}: ${sorted.slice(0, 60).map(([value, n]) => `${cut(value, 60)} ${n}`).join('; ')}${sorted.length > 60 ? `; and ${sorted.length - 60} more values` : ''}.`);
	}
	if (!by || wanted.length) {
		const names = wanted.length ? wanted : open.map(field => field.name).slice(0, rows.length > 3 ? 8 : undefined);
		for (const row of rows.slice(0, ROWS)) lines.push(`- ${names.filter(name => String(row.fields[name] ?? '').trim()).map(name => `${name}: ${cut(String(row.fields[name]).replace(/\s+/g, ' '), rows.length > 3 ? 200 : 1500)}`).join('; ') || '(empty row)'}`);
		if (rows.length > ROWS) lines.push(`${rows.length - ROWS} more are not listed. Narrow it with where, or use count_by.`);
	}
	if (!asked.fields?.length) lines.push(`Fields: ${open.map(field => field.name).join(', ')}.`);
	lines.push(`Table: https://airtable.com/${base.id}/${table.id}`);
	return cut(lines.join('\n'), 20_000);
}
