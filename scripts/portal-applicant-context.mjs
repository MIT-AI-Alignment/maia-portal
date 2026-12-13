// Fills in what reviewers need to know about each membership applicant, matched by email:
// a full name where the form kept only a first name, and what MAIA's records hold from before
// (past AISF and other programs, roles, earlier applications) from MAIA People's History table.
// The name is taken from the roster, MAIA People or an AISF application with the same address and
// first name; the history is kept on the application (airtable.past), so the sync leaves it alone.
// History comes only from the People record that holds the applicant's address or Kerberos. A record
// with the same name is another person until someone says otherwise. Lines from before an undergraduate
// could have arrived, or still waiting in MAIA People's Match review table, are kept apart in
// airtable.pastFlagged with the reason, and exec see them on Checks (src/lib/portal/applicantPast.ts).
//
//   AIRTABLE_TOKEN=… node --experimental-strip-types scripts/portal-applicant-context.mjs [--write] [--not-local]
// The token must read MAIA People. Without --write it only says what would change.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { applicantPast, byAddress as addresses } from '../src/lib/portal/applicantPast.ts';

const env = name => process.env[name] ?? readFileSync('.env.local', 'utf8').match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1];
const url = env('PORTAL_DATABASE_URL');
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) throw new Error('That is not a local database. Pass --not-local to change it anyway.');
const token = process.env.AIRTABLE_TOKEN ?? process.env.PORTAL_PEOPLE_TOKEN;
if (!token) throw new Error('Set AIRTABLE_TOKEN to a token that can read MAIA People.');
const write = process.argv.includes('--write');

async function all(path) {
	const rows = [];
	let offset;
	do {
		const response = await fetch(`https://api.airtable.com/v0/${path.includes('/') ? path : `appsXTn00J4MHSPWb/${path}`}?pageSize=100${offset ? `&offset=${offset}` : ''}`, { headers: { Authorization: `Bearer ${token}` } });
		if (!response.ok) throw new Error(`Airtable responded ${response.status} for ${path}`);
		const page = await response.json();
		rows.push(...page.records);
		offset = page.offset;
	} while (offset);
	return rows;
}

const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const first = name => clean(name).normalize('NFKD').toLowerCase().replace(/[^a-z ]/g, '').split(' ')[0];
const full = name => clean(name).includes(' ');

const [people, history, review, form] = await Promise.all([all('tblNp7yj8b90SOEXk'), all('History'), all('Match%20review'), all(env('PORTAL_MEMBER_APPLICATIONS'))]);
// The older membership form asked for the last name apart, as the sync now joins it.
const joined = new Map(form.map(({ id, fields: f }) => {
	const given = clean(f.Name), last = clean(f['Last Name']);
	return [id, last && !given.toLowerCase().endsWith(last.toLowerCase()) ? `${given} ${last}` : given];
}));
const byAddress = addresses(people);
const historyOf = new Map();
for (const { fields: f } of history) for (const person of f.Person ?? []) historyOf.set(person, [...(historyOf.get(person) ?? []), f]);
// Lines nobody has confirmed yet: everything in Match review that is not marked as the same person.
const inReview = new Set(review.filter(row => row.fields.Status !== 'Confirmed same person').map(row => clean(row.fields['Source Key'])).filter(Boolean));

// The term an application falls in, as MAIA People writes terms: January IAP, to May SP, to August SU, else FA.
const termOf = date => {
	const month = Number(String(date).slice(5, 7));
	return month ? `${month === 1 ? 'IAP' : month <= 5 ? 'SP' : month <= 8 ? 'SU' : 'FA'}${String(date).slice(2, 4)}` : '';
};

const sql = postgres(url, { onnotice: () => {} });
const roster = await sql`select id, name, lower(email) as email from portal.people where id not like 'example-%'`;
const aisf = await sql`select name, lower(email) as email from portal.applications`;
const applications = await sql`select id, name, lower(email) as email, airtable, at from portal.membership`;

let named = 0, withPast = 0, matched = 0, left = 0, changed = 0, flaggedLines = 0, flaggedApplications = 0;
for (const application of applications) {
	const record = byAddress.get(application.email);
	const candidates = [
		roster.find(p => p.email === application.email)?.name,
		record && (clean(record.fields['Full Name']) || [record.fields['First Name'], record.fields['Last Name']].map(clean).filter(Boolean).join(' ')),
		aisf.find(a => a.email === application.email)?.name
	].map(clean).filter(Boolean);
	// A fuller name with the same first name; a single name may also be a nickname of the record's first name.
	const fromForm = joined.get(application.id);
	const better = fromForm && fromForm !== application.name && fromForm.startsWith(application.name) ? fromForm
		: full(application.name) ? undefined
		: candidates.find(name => full(name) && first(name) === first(application.name))
		?? candidates.find(name => full(name) && name.toLowerCase().includes(application.name.toLowerCase()));
	const { past: lines, flagged } = applicantPast(record, record ? historyOf.get(record.id) ?? [] : [], termOf(application.at), inReview);
	if (record) matched += 1;
	const airtable = { ...(application.airtable ?? {}), maiaId: record?.fields['MAIA ID'] || undefined, past: lines.length ? lines : undefined, pastFlagged: flagged.length ? flagged : undefined };
	const shown = list => (list ?? []).map(line => `${line.what}|${line.when}|${line.note ?? ''}`).join('\n');
	if (shown(application.airtable?.past) !== shown(lines)) { changed += 1; if (process.argv.includes('--list')) console.log(`${application.id}\n  was: ${shown(application.airtable?.past).replace(/\n/g, '; ')}\n  now: ${shown(lines).replace(/\n/g, '; ')}${flagged.length ? `\n  held back: ${flagged.map(line => `${line.what}|${line.when}: ${line.why}`).join('; ')}` : ''}`); }
	flaggedLines += flagged.length;
	if (flagged.length) flaggedApplications += 1;
	if (better) named += 1;
	if (!full(better ?? application.name)) left += 1;
	if (lines.length) withPast += 1;
	if (write) await sql`update portal.membership set name = ${better ?? application.name}, airtable = ${sql.json(JSON.parse(JSON.stringify(airtable)))} where id = ${application.id}`;
}
console.log(`${applications.length} applications: ${named} names completed, ${left} still a single name, ${withPast} with past MAIA involvement, ${matched} matched in MAIA People by email. ${changed} with a different past than before; ${flaggedLines} lines on ${flaggedApplications} applications held back.${write ? '' : ' Nothing written (pass --write).'}`);
await sql.end();
