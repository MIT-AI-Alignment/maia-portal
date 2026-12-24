// Reads tables without fetching what this server already holds. Supabase bills for data sent out of the
// database, and the whole portal is about 4 MB (December 2026), so reading it for every request used 82 GB in
// twenty days. Nothing is ever answered from memory without asking the database first, so a change made by
// another server or by hand in the SQL Editor is always seen. It is asked in two steps:
// 1. A stamp of each table, made from where its rows are kept and which transaction wrote them (Postgres's ctid
//    and xmin) and from its columns. Postgres never changes a row in place, so the same stamp means the same
//    rows. This does not read what is in the rows: hashing all of them took 150 ms on the hosted database, for
//    every open tab every 15 seconds.
// 2. Only for a table whose stamp differs, a hash of each row, and the rows that are new or changed.
//
// A server that has just started holds nothing, and Vercel starts them often. It begins from a copy other
// servers left (sharedCopy.ts), which goes through the same check, so an old copy costs a little and is never wrong.
import type postgres from 'postgres';

type Sql = postgres.Sql | postgres.TransactionSql;
/** A row's hash, and the row as JSON with its place in the table's order. */
export type Rows = Map<string, { seq: number; json: string }>;
/** A table's rows, and the stamp it had just before they were read. */
export type Copy = { rows: Rows; stamp: string };
type Held = Copy & { unsaved: number };
/** What to read, by name: anything that can follow `from`, with a `_seq` column that gives the order. Rows must differ. */
export type Sources = Record<string, string>;
export type Copies = {
	get(name: string): Promise<Copy | undefined>;
	set(name: string, copy: Copy): void;
};

/** The stamp of a source, as SQL. One that is not simply a table is stamped with the hashes of its rows. */
const stampSql = (source: string) => /^[\w."]+$/.test(source)
	? `md5((select coalesce(string_agg(whole.ctid::text || whole.xmin::text, ',' order by whole.ctid), '') from ${source} whole)
		|| (select string_agg(attnum || ':' || xmin::text, ',' order by attnum) from pg_attribute where attrelid = '${source.replace(/'/g, "''")}'::regclass and attnum > 0))`
	: `(select md5(coalesce(string_agg(h, '' order by h collate "C"), '')) from (select md5(whole::text) as h from ${source} whole) x)`;
const sizeOf = (rows: Rows) => [...rows.values()].reduce((sum, row) => sum + row.json.length, 0);

export function reader(copies?: Copies) {
	const held = new Map<string, Held>();
	let starting: Promise<unknown> | undefined;

	// The shared copies being fetched, each once however many requests arrive together.
	const begun = new Map<string, Promise<Held>>();
	function begin(name: string): Promise<Held> {
		let one = begun.get(name);
		if (!one) begun.set(name, (one = (async () => ({ rows: new Map(), stamp: '', ...(await copies?.get(name)), unsaved: 0 }))()));
		return one;
	}

	async function check(tx: Sql, sources: Sources): Promise<Map<string, Rows>> {
		const names = Object.keys(sources);
		if (!names.length) return new Map();
		const started = Date.now();
		const now = new Map(await Promise.all(names.map(async name => [name, held.get(name) ?? (await begin(name))] as const)));
		const copied = Date.now();
		const stamps = names.map((name, index) => `select ${index} as n, ${stampSql(sources[name])} as s`).join(' union all ');
		const differ = await tx.unsafe<{ n: number; s: string }[]>(
			`select n, s from (${stamps}) y where s is distinct from ($1::text::jsonb ->> n)`,
			[JSON.stringify(names.map(name => now.get(name)!.stamp))]
		);
		const stamped = Date.now();
		const read: [string, number][] = [];
		await Promise.all(differ.map(async ({ n, s: stamp }) => {
			const name = names[n];
			const before = now.get(name)!;
			// New rows whole, and the hashes of rows that are gone. A changed row is one of each.
			const found = await tx.unsafe<{ h: string; seq: number | null; doc: string | null }[]>(`
				with held as materialized (select jsonb_array_elements_text($1::text::jsonb) as h),
				hashed as materialized (select md5(whole::text) as h, whole._seq::float8 as seq, whole from ${sources[name]} whole)
				select h, seq, jsonb_strip_nulls(to_jsonb(whole) - '_seq')::text as doc
				from hashed where not exists (select 1 from held where held.h = hashed.h)
				union all
				select h, null, null from held where not exists (select 1 from hashed where hashed.h = held.h)`,
				[JSON.stringify([...before.rows.keys()])]
			);
			const rows: Rows = new Map(before.rows);
			let got = 0;
			for (const { h, seq, doc } of found) {
				if (doc === null) { rows.delete(h); continue; }
				rows.set(h, { seq: Number(seq), json: doc });
				got += doc.length;
			}
			// The stamp is from before the rows were read. If they changed in between, the next check finds it differs.
			const after = { rows, stamp, unsaved: before.unsaved + got };
			// The copy for other servers is renewed once it is a fiftieth out of date, not for every change.
			if (copies && after.unsaved > sizeOf(rows) / 50) {
				after.unsaved = 0;
				copies.set(name, { rows, stamp });
			}
			now.set(name, after);
			read.push([name, got]);
		}));
		for (const [name, one] of now) {
			held.set(name, one);
			begun.delete(name);
		}
		noteRead(read);
		// Which step was slow, for the logs.
		if (Date.now() - started > 400) console.log(`Portal tables took ${Date.now() - started} ms: shared copies ${copied - started}, stamps ${stamped - copied}, ${differ.length} changed ${Date.now() - stamped}`);
		return new Map([...now].map(([name, one]) => [name, one.rows]));
	}

	/** Each source's rows as they are now. `inside` says the caller is in a transaction. */
	async function read(tx: Sql, sources: Sources, inside: boolean): Promise<Map<string, Rows>> {
		// Requests that reach a new server together share its first full read. One inside a transaction never waits: it
		// holds a connection that the read it would wait for may need.
		if (!inside && starting) await starting.catch(() => {});
		if (!Object.keys(sources).every(name => held.has(name))) {
			const first = check(tx, sources);
			starting = first;
			try { return await first; } finally { if (starting === first) starting = undefined; }
		}
		return check(tx, sources);
	}
	/** Starts fetching the shared copies a new server lacks, for a `read` that has something to wait for first. */
	const prepare = (names: string[]) => names.forEach(name => held.has(name) || begin(name).catch(() => {}));
	return Object.assign(read, { prepare });
}

/** Large reads, for the logs: which tables, in KB. Never the contents. */
function noteRead(read: [string, number][]) {
	const total = read.reduce((sum, [, size]) => sum + size, 0);
	if (total < 100 * 1024) return;
	const largest = read.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, size]) => `${name} ${Math.round(size / 1024)}`).join(', ');
	console.log(`Portal database read: ${Math.round(total / 1024)} KB (${largest})`);
}
