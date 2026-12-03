// Copies the application files in tmp/portal-files (or PORTAL_FILES_DIR) into the database's
// portal.files, which is where a deployment reads them from: it has no folder of its own.
// Files already there are replaced; nothing is removed.
//
//   node scripts/portal-files-load.mjs               the local database
//   node scripts/portal-files-load.mjs --not-local   whichever database PORTAL_DATABASE_URL names
//
// These are real people's résumés. Only put them in a hosted database the exec board has agreed to.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import postgres from 'postgres';

const url = process.env.PORTAL_DATABASE_URL
	?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) {
	throw new Error('That is not a local database. Pass --not-local to copy real files into it anyway.');
}
const dir = process.env.PORTAL_FILES_DIR ?? 'tmp/portal-files';

const sql = postgres(url, { prepare: false, onnotice: () => {} });
let copied = 0;
for (const id of readdirSync(dir)) {
	if (!statSync(`${dir}/${id}`).isDirectory()) continue;
	for (const name of readdirSync(`${dir}/${id}`)) {
		const body = readFileSync(`${dir}/${id}/${name}`);
		await sql`insert into portal.files (application_id, name, body) values (${id}, ${name}, ${body})
			on conflict (application_id, name) do update set body = excluded.body`;
		copied += 1;
	}
}
await sql.end();
console.log(`${copied} files copied.`);
