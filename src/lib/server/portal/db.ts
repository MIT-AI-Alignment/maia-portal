// The portal database: a Postgres schema (supabase/migrations) whose tables mirror
// the collections of the Database type. At club scale the server works from the whole
// thing for each request, applies one action, and writes back the rows that changed. It
// fetches only the rows it does not already hold (held.ts).
import postgres from 'postgres';
import { env } from '$env/dynamic/private';
import type { Database } from '$lib/portal/model';
import { NAMES, TABLES } from '$lib/portal/tables';
import { reader, type Rows } from './held';
import { sharedCopies } from './sharedCopy';
import { onVercel } from './later';

type Row = Record<string, unknown>;
type Sql = postgres.Sql | postgres.TransactionSql;

export const configured = () => !!env.PORTAL_DATABASE_URL;

let client: postgres.Sql | undefined;
export function sql(): postgres.Sql {
	// `prepare: false` keeps this working through Supabase's connection pooler.
	// Anywhere but this computer the connection has to be encrypted, whatever the address asks for.
	const host = new URL(env.PORTAL_DATABASE_URL!).hostname;
	const ssl = ['127.0.0.1', 'localhost', '::1'].includes(host) ? undefined : 'require';
	client ??= postgres(env.PORTAL_DATABASE_URL!, { max: 5, idle_timeout: 20, prepare: false, onnotice: () => {}, ...(ssl ? { ssl } : {}) });
	return client;
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

let reading: ReturnType<typeof reader> | undefined;
const tables = () => (reading ??= reader(onVercel() ? sharedCopies(env.PORTAL_DATABASE_URL!) : undefined));
function read(tx: Sql, sources: Record<string, string>) {
	return tables()(tx, sources, tx !== client);
}
/** The rows in order, read from JSON afresh each time: what one request does to its copy never reaches another's. */
const parsed = <T>(rows: Rows, newestFirst = false): T[] => {
	const list = [...rows.values()].sort((a, b) => (newestFirst ? b.seq - a.seq : a.seq - b.seq));
	return JSON.parse(`[${list.map(row => row.json).join(',')}]`);
};

export async function load(tx: Sql): Promise<Database> {
	// A new server fetches the shared copies while it is still connecting to the database.
	tables().prepare(NAMES);
	const known = await tableColumns(tx);
	// Code can reach a deployment before its migration has run. A list still to be made reads as empty and a map is left out,
	// so the portal stays up; Heart.svelte is not shown until `hearts` is there.
	const found = await read(tx, Object.fromEntries(NAMES.filter(name => known.has(name)).map(name => [name, `portal.${quote(name)}`])));
	const out: Record<string, unknown> = {};
	for (const name of NAMES) {
		if (TABLES[name].byEvent && !known.has(name)) continue;
		const list = known.has(name) ? parsed<Row>(found.get(name)!, TABLES[name].newestFirst) : [];
		out[name] = TABLES[name].byEvent ? Object.fromEntries(list.map(row => [row.id, row.people])) : list;
	}
	return out as Database;
}

/** The key of every reminder Atlas has sent or recorded. */
export async function sentKeys(): Promise<Set<string>> {
	const found = await read(sql(), { atlas_sent: '(select key, 0 as _seq from portal.atlas_sent)' });
	return new Set(parsed<{ key: string }>(found.get('atlas_sent')!).map(row => row.key));
}

function rows(d: Database, name: keyof Database): Row[] {
	const value = d[name];
	return Array.isArray(value)
		? (value as Row[])
		: Object.entries(value ?? {}).filter(([, people]) => people.length).map(([id, people]) => ({ id, people }));
}

let columns: Promise<Map<string, string[]>> | undefined;
let lookAgain = Infinity;
function tableColumns(tx: Sql) {
	if (Date.now() > lookAgain) columns = undefined;
	columns ??= tx<{ table_name: string; column_name: string }[]>`
		select table_name, column_name from information_schema.columns
		where table_schema = 'portal' and column_name <> '_seq' order by ordinal_position`
		.then(found => {
			const map = new Map<string, string[]>();
			for (const { table_name, column_name } of found) map.set(table_name, [...(map.get(table_name) ?? []), column_name]);
			// Looked up again in a minute while a table is missing, so one that is added is found.
			lookAgain = NAMES.some(name => !map.has(name)) ? Date.now() + 60_000 : Infinity;
			return map;
		});
	return columns;
}

/** Writes the rows that differ between two versions of the database. */
export async function save(tx: Sql, before: Database, after: Database) {
	let cols = await tableColumns(tx);
	let looked = false;
	for (const name of NAMES) {
		if (before[name] === after[name]) continue;
		// A server still running from before a migration looks again, so a value for a new column is not lost.
		if (!looked && rows(after, name).some(row => Object.keys(row).some(key => !cols.get(name)?.includes(key)))) {
			looked = true;
			columns = undefined;
			cols = await tableColumns(tx);
		}
		if (!cols.has(name) && !rows(after, name).length) continue;
		if (!cols.has(name)) throw new Error(`portal.${name} does not exist yet: run its migration.`);
		const { key, newestFirst } = TABLES[name];
		const id = (row: Row) => key.map(column => row[column]).join('\u0000');
		const old = new Map(rows(before, name).map(row => [id(row), row]));
		const next = rows(after, name);
		const kept = new Set(next.map(id));
		const table = `portal.${quote(name)}`;
		const where = key.map((column, index) => `${quote(column)}::text = $${index + 1}`).join(' and ');

		for (const [rowId, row] of old) {
			if (!kept.has(rowId)) await tx.unsafe(`delete from ${table} where ${where}`, key.map(column => String(row[column])));
		}
		const list = cols.get(name)!.map(quote);
		const upsert = `insert into ${table} (${list.join(', ')})
			select ${list.join(', ')} from jsonb_populate_record(null::${table}, $1::text::jsonb)
			on conflict (${key.map(quote).join(', ')}) do update set ${list.map(column => `${column} = excluded.${column}`).join(', ')}`;
		// New rows get their order from when they are inserted, so follow the collection's direction.
		for (const row of newestFirst ? [...next].reverse() : next) {
			const earlier = old.get(id(row));
			if (!earlier || JSON.stringify(earlier) !== JSON.stringify(row)) await tx.unsafe(upsert, [JSON.stringify(row)]);
		}
	}
}

/** Runs `change` on the current database with every other writer held off. */
export function transact<T>(change: (tx: postgres.TransactionSql, d: Database) => Promise<T>): Promise<T> {
	return sql().begin(async tx => {
		await tx`select pg_advisory_xact_lock(7426)`;
		return change(tx, await load(tx));
	}) as Promise<T>;
}
