// Copies the profile photos in static/portal-photos into the database's portal.photos, which is where a
// deployment reads them from: it has no folder of its own. Each is shrunk to 400 pixels and saved as a JPEG
// first (with sips, so this runs on a Mac). Photos already there are replaced; nothing is removed.
//
//   node scripts/portal-photos-load.mjs               the local database
//   node scripts/portal-photos-load.mjs --not-local   whichever database PORTAL_DATABASE_URL names
//
// These are real people's faces. Only put them in a hosted database the exec board has agreed to.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import postgres from 'postgres';

const url = process.env.PORTAL_DATABASE_URL
	?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) {
	throw new Error('That is not a local database. Pass --not-local to copy real photos into it anyway.');
}
const dir = 'static/portal-photos';
const work = mkdtempSync(`${tmpdir()}/portal-photos-`);

const sql = postgres(url, { prepare: false, onnotice: () => {} });
let copied = 0;
for (const name of readdirSync(dir)) {
	if (name.startsWith('.')) continue;
	execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '400', `${dir}/${name}`, '--out', `${work}/photo.jpg`], { stdio: 'ignore' });
	await sql`insert into portal.photos (name, type, body) values (${name}, 'image/jpeg', ${readFileSync(`${work}/photo.jpg`)})
		on conflict (name) do update set type = excluded.type, body = excluded.body`;
	copied += 1;
}
await sql.end();
rmSync(work, { recursive: true });
console.log(`${copied} photos copied.`);
