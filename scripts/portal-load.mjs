// Replaces everything in the portal database with one Database-shaped JSON file,
// or with the example data. Signs everyone out. Meant for a local database.
//
//   node --experimental-strip-types scripts/portal-load.mjs --seed
//   node --experimental-strip-types scripts/portal-load.mjs tmp/portal-data.json
//
// Reads PORTAL_DATABASE_URL from the environment or .env.local. Real member data
// belongs in a file under tmp/ (ignored by git), never in the repository.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import postgres from 'postgres';
import { NAMES, TABLES } from '../src/lib/portal/tables.ts';

const source = process.argv[2];
if (!source) throw new Error('Pass --seed or the path of a JSON file.');
const url = process.env.PORTAL_DATABASE_URL
	?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) {
	throw new Error('That is not a local database. Pass --not-local to replace its contents anyway.');
}

const data = source === '--seed'
	? (await import('../src/lib/portal/seed.ts')).seed()
	: JSON.parse(readFileSync(source, 'utf8'));
// Through JSON, as the server sees it: fields that are undefined do not exist.
const wanted = JSON.parse(JSON.stringify(data));
const rows = name => (TABLES[name].byEvent
	? Object.entries(wanted[name]).filter(([, people]) => people.length).map(([id, people]) => ({ id, people }))
	: wanted[name]);

const sql = postgres(url, { onnotice: () => {} });
await sql.begin(async tx => {
	await tx.unsafe(`truncate ${[...NAMES, 'sessions', 'login_links', 'phone_codes'].map(name => `portal."${name}"`).join(', ')} restart identity`);
	const found = await tx`
		select table_name, column_name from information_schema.columns
		where table_schema = 'portal' and column_name <> '_seq' order by ordinal_position`;
	for (const name of NAMES) {
		const columns = found.filter(column => column.table_name === name).map(column => `"${column.column_name}"`).join(', ');
		const list = TABLES[name].newestFirst ? [...rows(name)].reverse() : rows(name);
		for (const row of list) {
			await tx.unsafe(
				`insert into portal."${name}" (${columns}) select ${columns} from jsonb_populate_record(null::portal."${name}", $1::text::jsonb)`,
				[JSON.stringify(row)]);
		}
	}
	// Read everything back the way the server does. A difference means a field in
	// model.ts has no column in supabase/migrations and would be silently dropped.
	for (const name of NAMES) {
		const back = (await tx.unsafe(
			`select jsonb_strip_nulls(to_jsonb(t) - '_seq') as doc from portal."${name}" t order by _seq ${TABLES[name].newestFirst ? 'desc' : 'asc'}`
		)).map(row => row.doc);
		if (!isDeepStrictEqual(back, rows(name))) throw new Error(`"${name}" did not survive the round trip; nothing was changed.`);
		console.log(`${name}: ${back.length}`);
	}
});
await sql.end();
