// Brings the portal's AISF records up to date with Airtable without touching anything
// else. Run it after a fresh export and import:
//
//   AIRTABLE_TOKEN=… node tmp/airtable-dump.mjs                      (Airtable → tmp/airtable-raw.json)
//   node --experimental-strip-types scripts/portal-import.mjs        (→ tmp/portal-data.json)
//   node --experimental-strip-types scripts/portal-refresh-aisf.mjs  (→ the local database)
//
// What changes: weekly forms, attendance that came from a form or from Airtable's
// attendance table, make-ups and cohort changes, and standouts from facilitator reflections.
// What is kept: attendance a facilitator marked in the portal (unless Airtable's attendance
// table says otherwise), standouts and notes written in the portal, and every other table.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const url = process.env.PORTAL_DATABASE_URL ?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) throw new Error('That is not a local database. Pass --not-local to change it anyway.');

const fresh = JSON.parse(readFileSync(process.argv[2] ?? 'tmp/portal-data.json', 'utf8'));
const sql = postgres(url, { onnotice: () => {} });
const UUID = '^[0-9a-f]{8}-[0-9a-f]{4}-';

await sql.begin(async tx => {
	const count = async table => Number((await tx.unsafe(`select count(*) from portal."${table}"`))[0].count);
	const before = { forms: await count('forms'), register: await count('register'), switches: await count('switches'), standouts: await count('standouts') };
	const found = await tx`select table_name, column_name from information_schema.columns where table_schema = 'portal' and column_name <> '_seq' order by ordinal_position`;
	const columns = table => found.filter(column => column.table_name === table).map(column => `"${column.column_name}"`).join(', ');
	const put = (table, row) => tx.unsafe(
		`insert into portal."${table}" (${columns(table)}) select ${columns(table)} from jsonb_populate_record(null::portal."${table}", $1::text::jsonb) on conflict do nothing`,
		[JSON.stringify(row)]);
	const known = new Set((await tx`select id from portal.people`).map(row => row.id));
	const mine = rows => rows.filter(row => known.has(row.personId));

	// Weekly forms: Airtable's rows replace the earlier copy of Airtable's rows.
	await tx`delete from portal.forms where id like 'rec%'`;
	for (const form of mine(fresh.forms)) await put('forms', form);

	// Attendance: what a form or Airtable said is replaced; a mark made in the portal stays,
	// except where Airtable's attendance table has that fellow and week.
	// A check-in time the portal recorded is kept when Airtable's row has none.
	const times = new Map((await tx`select "personId", week, at from portal.register where at is not null`).map(row => [`${row.personId}:${row.week}`, row.at]));
	await tx`delete from portal.register where "by" in ('weekly-form', 'airtable')`;
	for (const entry of mine(fresh.register)) {
		if (entry.by === 'airtable') await tx`delete from portal.register where "personId" = ${entry.personId} and week = ${entry.week}`;
		const at = entry.at ?? (['present', 'makeup'].includes(entry.status) ? times.get(`${entry.personId}:${entry.week}`) : undefined);
		await put('register', at ? { ...entry, at } : entry);
	}

	// Make-ups and cohort changes that came from Airtable (its record ids, or the ids the import makes).
	await tx.unsafe(`delete from portal.switches where id like 'rec%' or id ~ '${UUID}'`);
	for (const move of mine(fresh.switches)) await put('switches', move);

	// Standouts: new ones are added; one already here keeps its note unless it has none.
	for (const standout of mine(fresh.standouts)) {
		const [held] = await tx`select note from portal.standouts where "personId" = ${standout.personId} and week = ${standout.week}`;
		if (!held) await put('standouts', standout);
		else if (!held.note && standout.note) await tx`update portal.standouts set note = ${standout.note} where "personId" = ${standout.personId} and week = ${standout.week}`;
	}

	for (const table of Object.keys(before)) console.log(`${table}: ${before[table]} → ${await count(table)}`);
});
await sql.end();
