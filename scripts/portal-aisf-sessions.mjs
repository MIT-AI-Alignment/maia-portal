// Puts this term's AISF attendance from the portal into MAIA People, so its Involvement and History rows say how
// many of the eight sessions each fellow came to. The counts there for Fall 2026 came from Ops Hub, which counted
// every attendance record linked to a person (up to 20, with weeks numbered up to 30). The portal's own count is
// the one the AISF pages use: a weekly form for that week's session, or an organizer's present mark in Airtable.
//
//   AIRTABLE_TOKEN=… PORTAL_DATABASE_URL=… node scripts/portal-aisf-sessions.mjs [--write]
// Without --write it only says what would change.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const env = name => process.env[name] ?? readFileSync('.env.local', 'utf8').match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1];
const token = process.env.AIRTABLE_TOKEN;
if (!token) throw new Error('Set AIRTABLE_TOKEN to a token that can write MAIA People.');
const write = process.argv.includes('--write');
const BASE = 'appsXTn00J4MHSPWb', INVOLVEMENT = 'tblJ6u9Y7XQgLeXni', PEOPLE = 'tblNp7yj8b90SOEXk', TERM = 'FA26', WEEKS = 8;

async function all(table, formula) {
	const rows = [];
	let offset;
	do {
		const query = new URLSearchParams({ pageSize: '100', ...(formula ? { filterByFormula: formula } : {}), ...(offset ? { offset } : {}) });
		const response = await fetch(`https://api.airtable.com/v0/${BASE}/${table}?${query}`, { headers: { Authorization: `Bearer ${token}` } });
		if (!response.ok) throw new Error(`Airtable responded ${response.status} for ${table}`);
		const page = await response.json();
		rows.push(...page.records);
		offset = page.offset;
	} while (offset);
	return rows;
}
async function update(table, records) {
	for (let i = 0; i < records.length; i += 10) {
		const response = await fetch(`https://api.airtable.com/v0/${BASE}/${table}`, {
			method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ records: records.slice(i, i + 10) })
		});
		if (!response.ok) throw new Error(`Airtable responded ${response.status} updating ${table}: ${await response.text()}`);
	}
}

const sql = postgres(env('PORTAL_DATABASE_URL'), { onnotice: () => {} });
const [forms, register, portalPeople] = await Promise.all([
	sql`select "personId", week from portal.forms`,
	sql`select "personId", week from portal.register where status = 'present' and by = 'airtable'`,
	sql`select id, email from portal.people`
]);
await sql.end();
const weeksOf = new Map();
for (const { personId, week } of [...forms, ...register]) if (week >= 1 && week <= WEEKS) weeksOf.set(personId, new Set([...(weeksOf.get(personId) ?? []), week]));
const portalId = new Map(portalPeople.map(p => [String(p.email).toLowerCase(), p.id]));

const [rows, people, history] = await Promise.all([
	all(INVOLVEMENT, `AND({Program}='AISF',{Term}='${TERM}',{Role}='Fellow')`),
	all(PEOPLE),
	all('History', `AND({Program}='AISF',{Term}='${TERM}',{Kind}='Role')`)
]);
const maiaId = new Map(people.map(({ id, fields: f }) => [id, f['MAIA ID']]));
const addresses = new Map(people.map(({ id, fields: f }) => [id, [f['MIT Email'], f['Personal Email'], ...String(f['Other Emails'] ?? '').split(/[\s,;]+/), f.Kerberos && `${f.Kerberos}@mit.edu`].filter(Boolean).map(a => String(a).trim().toLowerCase())]));

const involvement = [], details = [], unmatched = [];
for (const { id, fields: f } of rows) {
	const person = (f.Person ?? []).flatMap(p => addresses.get(p) ?? []).map(a => portalId.get(a)).find(Boolean);
	if (!person) { unmatched.push(f.Name); continue; }
	const weeks = [...(weeksOf.get(person) ?? [])].sort((a, b) => a - b);
	const fields = { 'Sessions Attended': weeks.length, 'Weeks Attended': weeks.join(', ') };
	if (f['Sessions Attended'] !== fields['Sessions Attended'] || (f['Weeks Attended'] ?? '') !== fields['Weeks Attended']) involvement.push({ id, fields });
	// Their one History row for the term (history/aisf.py) carries the count too.
	const keys = (f.Person ?? []).map(p => `aisf/${TERM}/${maiaId.get(p)}`);
	for (const h of history.filter(h => keys.includes(h.fields['Source Key']))) {
		const detail = `Fellow${weeks.length ? `, ${weeks.length} ${weeks.length === 1 ? 'session' : 'sessions'}` : ''}`;
		if (detail !== h.fields.Detail) details.push({ id: h.id, fields: { Detail: detail } });
	}
}
console.log(`${rows.length} Fall 2026 fellows in Involvement: ${involvement.length} counts to correct, ${details.length} History details, ${unmatched.length} not in the portal${unmatched.length ? ` (${unmatched.join(', ')})` : ''}.`);
const most = Math.max(0, ...involvement.map(r => r.fields['Sessions Attended']));
if (most > WEEKS) throw new Error(`A count of ${most} is more than the ${WEEKS} sessions in a term.`);
if (write) {
	await update(INVOLVEMENT, involvement);
	await update('History', details);
	console.log('Written.');
}
