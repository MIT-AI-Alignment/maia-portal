// Fills in what reviewers need to know about each membership applicant, matched by email:
// a full name where the form kept only a first name, and what MAIA's records hold from before
// (past AISF and other programs, roles, earlier applications) from MAIA People's History table.
// The name is taken from the roster, MAIA People or an AISF application with the same address and
// first name; the history is kept on the application (airtable.past), so the sync leaves it alone.
//
//   AIRTABLE_TOKEN=… node scripts/portal-applicant-context.mjs [--write] [--not-local]
// The token must read MAIA People. Without --write it only says what would change.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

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
// "SU26" as "SU'26", like the portal writes terms.
const term = value => clean(value).replace(/^([A-Z]+)(\d\d)$/, "$1'$2");

// What counts as someone's part in a program, strongest first. Interest forms, mailing lists and
// surveys say little about a person and are left out.
const KINDS = ['Organized', 'Facilitated', 'Role', 'Attended', 'Accepted', 'Confirmed', 'Enrolled', 'Waitlisted', 'Not accepted', 'Withdrew', 'Applied'];
const LABEL = { Role: 'Took part', Facilitated: 'Facilitator', Organized: 'Organizer' };

const [people, history, form] = await Promise.all([all('tblNp7yj8b90SOEXk'), all('History'), all(env('PORTAL_MEMBER_APPLICATIONS'))]);
// The older membership form asked for the last name apart, as the sync now joins it.
const joined = new Map(form.map(({ id, fields: f }) => {
	const given = clean(f.Name), last = clean(f['Last Name']);
	return [id, last && !given.toLowerCase().endsWith(last.toLowerCase()) ? `${given} ${last}` : given];
}));
const byAddress = new Map();
for (const { id, fields: f } of people) {
	if (f['Merged Into']?.length) continue;
	const keys = [f['MIT Email'], f['Personal Email'], ...String(f['Other Emails'] ?? '').split(/[\s,;]+/), f.Kerberos && `${f.Kerberos}@mit.edu`].filter(Boolean).map(key => clean(key).toLowerCase());
	for (const key of keys) byAddress.set(key, byAddress.has(key) && byAddress.get(key).id !== id ? null : { id, fields: f });
}
// MAIA People still holds some people twice under different addresses (a summer fellowship under a
// personal email, say). A record with exactly the applicant's full name, and the only other one with it, counts too.
const fold = name => clean(name).normalize('NFKD').toLowerCase().replace(/[^a-z ]/g, '');
const byName = new Map();
for (const row of people) {
	if (row.fields['Merged Into']?.length || !full(row.fields['Full Name'])) continue;
	const key = fold(row.fields['Full Name']);
	byName.set(key, [...(byName.get(key) ?? []), row]);
}
const historyOf = new Map();
for (const { fields: f } of history) for (const person of f.Person ?? []) historyOf.set(person, [...(historyOf.get(person) ?? []), f]);

/** One line per program and term, the strongest part they had in it, newest first. */
function past(rows) {
	const best = new Map();
	for (const f of rows) {
		const kind = f.Kind === 'Other' && /^Enrolled/.test(clean(f.Detail)) ? 'Enrolled' : f.Kind;
		const program = clean(f.Program);
		if (!KINDS.includes(kind) || !program || program === 'Mailing list') continue;
		const key = `${program}|${clean(f.Term)}`;
		const held = best.get(key);
		if (held && KINDS.indexOf(held.kind) <= KINDS.indexOf(kind)) continue;
		best.set(key, { kind, program, term: clean(f.Term), date: clean(f.Date), detail: clean(f.Detail).replace(/,? from .+$/, '') });
	}
	const order = item => item.date || `20${item.term.slice(-2)}-${{ IAP: '01', SP: '03', SU: '07', FA: '10' }[item.term.replace(/\d+$/, '')] ?? '06'}`;
	return [...best.values()].sort((a, b) => order(b).localeCompare(order(a))).map(item => ({
		what: `${item.program}: ${(LABEL[item.kind] ?? item.kind).toLowerCase()}`, when: term(item.term), note: item.detail || undefined
	}));
}

const sql = postgres(url, { onnotice: () => {} });
const roster = await sql`select id, name, lower(email) as email from portal.people where id not like 'example-%'`;
const aisf = await sql`select name, lower(email) as email from portal.applications`;
const applications = await sql`select id, name, lower(email) as email, airtable from portal.membership`;

let named = 0, withPast = 0, matched = 0, left = 0, twinned = 0;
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
	const twins = (byName.get(fold(better ?? application.name)) ?? []).filter(row => row.id !== record?.id);
	const also = twins.length === 1 && full(better ?? application.name) ? twins : [];
	if (also.length) twinned += 1;
	const lines = past([record, ...also].filter(Boolean).flatMap(row => historyOf.get(row.id) ?? []));
	if (record) matched += 1;
	const airtable = { ...(application.airtable ?? {}), maiaId: record?.fields['MAIA ID'] || also[0]?.fields['MAIA ID'] || undefined, past: lines.length ? lines : undefined };
	if (better) named += 1;
	if (!full(better ?? application.name)) left += 1;
	if (lines.length) withPast += 1;
	if (write) await sql`update portal.membership set name = ${better ?? application.name}, airtable = ${sql.json(JSON.parse(JSON.stringify(airtable)))} where id = ${application.id}`;
}
console.log(`${applications.length} applications: ${named} names completed, ${left} still a single name, ${withPast} with past MAIA involvement, ${matched} matched in MAIA People by email, ${twinned} also by name to a second record.${write ? '' : ' Nothing written (pass --write).'}`);
await sql.end();
