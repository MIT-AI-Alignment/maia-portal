// Points people whose photo is still an old /portal-photos/NAME path (a file a deployment never has) at
// /portal/api/photo/NAME, which serves the copy in portal.photos. Only people whose file is in portal.photos are
// changed, so run scripts/portal-photos-load.mjs first. Prints counts only; changes nothing without --apply.
//
//   node scripts/portal-photos-repoint.mjs                          the local database, a dry run
//   node scripts/portal-photos-repoint.mjs --apply                  the local database
//   node scripts/portal-photos-repoint.mjs --not-local [--apply]    whichever database PORTAL_DATABASE_URL names
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const url = process.env.PORTAL_DATABASE_URL
	?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) {
	throw new Error('That is not a local database. Pass --not-local to change it anyway.');
}
const apply = process.argv.includes('--apply');

const sql = postgres(url, { prepare: false, onnotice: () => {} });
const old = await sql`select p.id, substring(p.photo from length('/portal-photos/') + 1) as name, f.name is not null as kept
	from portal.people p left join portal.photos f on f.name = substring(p.photo from length('/portal-photos/') + 1)
	where p.photo like '/portal-photos/%'`;
const ready = old.filter(row => row.kept);
if (apply && ready.length) {
	await sql.begin(async tx => {
		for (const row of ready) await tx`update portal.people set photo = ${`/portal/api/photo/${row.name}`} where id = ${row.id} and photo = ${`/portal-photos/${row.name}`}`;
	});
}
await sql.end();
console.log(`${old.length} people with an old /portal-photos/ path: ${ready.length} have their file in portal.photos, ${old.length - ready.length} do not.`);
console.log(apply ? `${ready.length} repointed.` : 'Dry run: nothing changed. Pass --apply to repoint them.');
