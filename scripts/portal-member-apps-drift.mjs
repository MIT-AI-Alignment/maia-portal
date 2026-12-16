// Says where the portal's membership applications and the Membership Applications table in Airtable
// disagree, for the rows of fall 2026 and later. It prints counts and changes nothing, in either place.
// All zeros (apart from rows and applications) means the two are in step.
//
//   AIRTABLE_TOKEN=… node --experimental-strip-types scripts/portal-member-apps-drift.mjs
// PORTAL_DATABASE_URL is read from the environment or .env.local. The token must read the MAIA Operations 2026-27 base;
// PORTAL_REVIEW_TOKEN and PORTAL_AIRTABLE_TOKEN are tried when AIRTABLE_TOKEN is unset.
// The hosted portal answers the same from /portal/api/applications-sync?drift=1 (with the cron secret).
import { existsSync, readFileSync } from 'node:fs';
import postgres from 'postgres';
import { drift } from '../src/lib/portal/memberAppsDrift.ts';

const env = name => process.env[name] ?? (existsSync('.env.local') ? readFileSync('.env.local', 'utf8').match(new RegExp(`^${name}="?([^"\n]+)"?$`, 'm'))?.[1] : undefined);
const url = env('PORTAL_DATABASE_URL');
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
const token = env('AIRTABLE_TOKEN') ?? env('PORTAL_REVIEW_TOKEN') ?? env('PORTAL_AIRTABLE_TOKEN');
if (!token) throw new Error('Set AIRTABLE_TOKEN to a token that can read the Membership Applications table.');

const records = [];
let offset;
do {
	const response = await fetch(`https://api.airtable.com/v0/app1M6JuPzwIFSo00/tblwEYXTh6rv378Ga?pageSize=100${offset ? `&offset=${offset}` : ''}`, { headers: { Authorization: `Bearer ${token}` } });
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	const page = await response.json();
	records.push(...page.records);
	offset = page.offset;
} while (offset);

const sql = postgres(url, { max: 1 });
const [membership, people] = await Promise.all([sql`select * from portal.membership`, sql`select * from portal.people`]);
await sql.end();
// The database stores an empty value as null; the portal reads those as not set.
const tidy = row => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null));
const found = drift(records, membership.map(tidy), people.map(tidy));
console.log(found);
const differing = found.missing + found.answers + found.decision + found.emailed + found.maiaId + found.flag + found.reviews + found.reviewsWaiting + found.pangram + found.feedbackBlocks;
console.log(differing ? `${differing} differences. The next sync run settles them, unless reviews are waiting on Airtable access.` : 'In step.');
process.exitCode = differing ? 1 : 0;
