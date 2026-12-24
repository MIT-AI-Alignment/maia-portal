// Merges portal accounts that are the same person: every reference to the dropped id, in any table,
// becomes the kept id, and the dropped person row is removed. Blanks on the kept person are filled
// from the dropped one and their earlier terms are combined; the higher role is kept.
//
//   node scripts/portal-merge-people.mjs keep=drop [keep=drop …] [--write] [--not-local]
// Without --write it only reports what it would change.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const url = process.env.PORTAL_DATABASE_URL ?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url);
if (!local && !process.argv.includes('--not-local')) throw new Error('That is not a local database. Pass --not-local to change it anyway.');
const write = process.argv.includes('--write');
const pairs = process.argv.slice(2).filter(arg => arg.includes('=')).map(arg => arg.split('='));
if (!pairs.length) throw new Error('Name the merges as keep=drop.');

const RANK = { fellow: 0, member: 1, organizer: 2, exec: 3 };
// Sign-in and reminder bookkeeping for the dropped account is simply removed.
const FORGET = ['sessions', 'login_links', 'atlas_sent', 'atlas_asks', 'slack_people', 'drive_shares'];

const sql = postgres(url, { ssl: local ? false : 'require', max: 1 });
const columns = await sql`select c.table_name, c.column_name, c.data_type from information_schema.columns c
	join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
	where c.table_schema = 'portal' and c.table_name <> 'people' and c.data_type in ('text', 'ARRAY', 'jsonb')`;

class DryRun extends Error {}
try {
	await sql.begin(async tx => {
		for (const [keep, drop] of pairs) {
			const [k] = await tx`select * from portal.people where id = ${keep}`;
			const [d] = await tx`select * from portal.people where id = ${drop}`;
			if (!k || !d) throw new Error(`Not found: ${!k ? keep : drop}`);
			const touched = [];
			for (const table of FORGET) {
				const column = table === 'slack_people' || table.startsWith('atlas') || table === 'sessions' || table === 'login_links' || table === 'drive_shares' ? 'person_id' : 'personId';
				const gone = await tx`delete from portal.${tx(table)} where ${tx(column)} = ${drop}`;
				if (gone.count) touched.push(`${table} −${gone.count}`);
			}
			for (const { table_name: table, column_name: column, data_type: type } of columns) {
				if (FORGET.includes(table) || column === 'id') continue;
				const done = type === 'text'
					? await tx`update portal.${tx(table)} set ${tx(column)} = ${keep} where ${tx(column)} = ${drop}`
					: type === 'ARRAY'
						? await tx`update portal.${tx(table)} set ${tx(column)} = (select array_agg(distinct v) from unnest(array_replace(${tx(column)}, ${drop}, ${keep})) v) where ${drop} = any(${tx(column)})`
						: await tx`update portal.${tx(table)} set ${tx(column)} = replace(${tx(column)}::text, ${`"${drop}"`}, ${`"${keep}"`})::jsonb where ${tx(column)}::text like ${`%"${drop}"%`}`;
				if (done.count) touched.push(`${table}.${column} ${done.count}`);
			}
			// The person: blanks filled, earlier terms combined, the higher role.
			const history = [...(k.history ?? []), ...(d.history ?? []).filter(h => !(k.history ?? []).some(x => x.what === h.what && x.when === h.when))];
			const fill = Object.fromEntries(['photo', 'bio', 'phone', 'dietary', 'year', 'course', 'joined', 'roleSince', 'cohortId', 'card', 'channelsOff'].filter(key => !k[key] && d[key]).map(key => [key, d[key]]));
			const role = RANK[d.role] > RANK[k.role] ? d.role : k.role;
			const titles = [...new Set([...(k.titles ?? []), ...(d.titles ?? [])])];
			await tx`delete from portal.people where id = ${drop}`;
			await tx`update portal.people set ${tx({ ...fill, role, history: history.length ? tx.json(history) : null, titles: titles.length ? titles : null })} where id = ${keep}`;
			console.log(`${drop} → ${keep} (${k.name}): ${touched.join(', ') || 'no references'}${Object.keys(fill).length ? `; filled ${Object.keys(fill).join(', ')}` : ''}${role !== k.role ? `; role ${role}` : ''}`);
		}
		if (!write) throw new DryRun();
	});
	console.log('Written.');
} catch (problem) {
	if (!(problem instanceof DryRun)) throw problem;
	console.log('Dry run: nothing written. Run with --write to apply.');
}
await sql.end();
