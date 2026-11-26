// Brings applications fully into the portal: for AISF applications everything the form and
// its reviewers recorded (answers, links, each director's stance, the AI reviews and scores),
// and for both AISF and membership applications the files attached to the form.
//
//   node --experimental-strip-types scripts/portal-refresh-apps.mjs            detail from tmp/airtable-raw.json
//   node --experimental-strip-types scripts/portal-refresh-apps.mjs --files    also fetch the tables again and copy the attachments
//
// Files go to tmp/portal-files/<record id>/<name> (or PORTAL_FILES_DIR), never into the site:
// the portal serves them only to people allowed to read that application. Airtable's links to
// attachments expire within hours, which is why --files asks Airtable again instead of using the export.
// What is kept: the final decision, and any stance a director gave in the portal.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import postgres from 'postgres';

const env = name => process.env[name] ?? readFileSync('.env.local', 'utf8').match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1];
const url = env('PORTAL_DATABASE_URL');
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !process.argv.includes('--not-local')) throw new Error('That is not a local database. Pass --not-local to change it anyway.');
const withFiles = process.argv.includes('--files');
const dir = env('PORTAL_FILES_DIR') ?? 'tmp/portal-files';
// The term's AISF applications table, as "appXXXXXXXX/tblXXXXXXXX". Only --files needs it.
const AISF_TABLE = env('PORTAL_AISF_APPLICATIONS');
if (withFiles && !AISF_TABLE) throw new Error('Set PORTAL_AISF_APPLICATIONS to the applications table to copy its attachments.');

const clean = value => String(value ?? '').trim();
const first = name => clean(name).normalize('NFKD').toLowerCase().replace(/[^a-z ]/g, '').split(' ')[0];
const STANCE = /^(strong accept|accept|weak accept|spring accept|advanced|distance|reapply|reject|weak reject|strong reject|interview|harvard)$/i;
const ESSAYS = [
	['What made you interested in AI safety? (2–4 sentences)', 'What made you interested in AI safety?'],
	['Overall, how impactful do you expect AI to be? (2–4 sentences)', 'How impactful do you expect AI to be?'],
	['What’s one way AI could make the world substantially better, and one way it could make it worse? What would each outcome depend on? (4–6 sentences)', 'One way AI could make the world better, and one way worse'],
	['List three topics or questions that you would like to better understand through AISF (three bullet points)', 'Three topics to understand through AISF'],
	['Prior AI experience', 'Prior AI experience'], ['Anything else?', 'Anything else'],
	['Please provide the names of any friends who recommended AISF to you.', 'Friends who recommended AISF'],
	['Other applicants who you would like to be placed in the same group with', 'Wants to be grouped with'],
	['Which MAIA CPW events did you attend?', 'CPW events attended']
];
const SCORES = [['Technical excellence score', 'Technical excellence', 'Technical excellence'], ['Engagement score', 'Engagement', 'Engagement'], ['ML/AI score (1–5)', 'ML/AI experience & familiarity (1–5)', 'ML and AI experience']];
// The star-rating columns are written "⭐⭐ **2/5** (the reason)": keep the reason.
const reason = value => clean(value).match(/\(([\s\S]+)\)\s*$/)?.[1] ?? '';
const safe = name => clean(name).replace(/[^\w.\- ()]+/g, '_').slice(0, 120) || 'file';

async function table(path) {
	const rows = [];
	let offset = '';
	do {
		const response = await fetch(`https://api.airtable.com/v0/${path}?pageSize=100${offset ? `&offset=${offset}` : ''}`, { headers: { Authorization: `Bearer ${env('PORTAL_AIRTABLE_TOKEN') ?? readFileSync('tmp/airtable-token', 'utf8').trim()}` } });
		if (!response.ok) throw new Error(`Airtable responded ${response.status} for ${path}`);
		const page = await response.json();
		rows.push(...page.records);
		offset = page.offset ?? '';
	} while (offset);
	return rows;
}
// Copies a record's attachments down, skipping ones already here, and says what it holds.
async function copy(id, attachments) {
	const files = [];
	for (const item of attachments ?? []) {
		const name = safe(item.filename);
		const path = `${dir}/${id}/${name}`;
		if (!existsSync(path)) {
			const response = await fetch(item.url);
			if (!response.ok) { console.log(`Could not fetch ${name} for ${id}: ${response.status}`); continue; }
			mkdirSync(`${dir}/${id}`, { recursive: true });
			writeFileSync(path, Buffer.from(await response.arrayBuffer()));
		}
		files.push({ name, size: item.size });
	}
	return files;
}

const sql = postgres(url, { onnotice: () => {} });
const people = await sql`select id, name, role from portal.people where role in ('organizer', 'exec')`;
const who = column => {
	const match = people.filter(p => first(p.name) === first(column));
	return match.length === 1 ? match[0].id : column;
};

const records = withFiles ? await table(AISF_TABLE) : JSON.parse(readFileSync('tmp/airtable-raw.json', 'utf8')).applications;
const known = new Map((await sql`select id, detail from portal.applications`).map(row => [row.id, row.detail]));
let detailed = 0, copied = 0;
for (const { id, fields: f } of records) {
	if (!known.has(id)) continue;
	const before = known.get(id) ?? {};
	// A reviewer's column is named for them and holds one of the stances.
	const columns = Object.keys(f).filter(key => /^[A-Z][a-z]+$/.test(key) && key !== 'Final' && key !== 'Email' && key !== 'Cohort' && STANCE.test(clean(f[key])));
	const fromTable = columns.map(key => ({ by: who(key), stance: clean(f[key]) }));
	// A stance given in the portal wins over the table's column for the same person.
	const mine = (before.reviews ?? []).filter(review => !fromTable.some(other => other.by === review.by) || review.portal);
	const files = withFiles ? await copy(id, f.Resume) : before.files;
	if (withFiles) copied += files.length;
	const detail = {
		university: clean(f.University === 'Other' ? f['University (other)'] : f.University) || undefined,
		previous: clean(f['Applied previously?']) || undefined,
		answers: ESSAYS.map(([key, label]) => ({ label, text: clean(f[key]) })).filter(answer => answer.text),
		links: [['LinkedIn', f.LinkedIn], ['GitHub', f.GitHub], ['Other links', f['Other links (optional)']]].map(([label, value]) => ({ label, url: clean(value) })).filter(link => /^https?:\/\//.test(link.url) || /^www\./.test(link.url)),
		files: files?.length ? files : undefined,
		reviews: [...fromTable.filter(review => !mine.some(other => other.by === review.by)), ...mine],
		ai: [
			{ by: 'Opus 5.5', verdict: clean(f['opus 5.5 review']) || undefined },
			{ by: 'Astra', verdict: clean(f['astra review']) || undefined, note: clean(f.Reasoning) || undefined },
			{ by: 'Summary', note: clean(f['AI summary']) || undefined }
		].filter(item => item.verdict || item.note),
		scores: SCORES.flatMap(([score, note, label]) => (Number(f[score]) ? [{ label, value: Number(f[score]), note: reason(f[note]) || undefined }] : [])),
		notes: [clean(f['Organizer notes']), clean(f['Vibes Box'])].filter(Boolean).join('\n') || undefined
	};
	await sql`update portal.applications set detail = ${sql.json(JSON.parse(JSON.stringify(detail)))} where id = ${id}`;
	detailed += 1;
}
console.log(`AISF applications given their detail: ${detailed}${withFiles ? `, files copied or already here: ${copied}` : ''}.`);

if (withFiles && env('PORTAL_MEMBER_APPLICATIONS')) {
	const ids = new Set((await sql`select id from portal.membership`).map(row => row.id));
	let held = 0;
	for (const { id, fields: f } of await table(env('PORTAL_MEMBER_APPLICATIONS'))) {
		if (!ids.has(id)) continue;
		const files = await copy(id, f.respondent_resume);
		if (!files.length) continue;
		await sql`update portal.membership set files = ${sql.json(files)} where id = ${id}`;
		held += files.length;
	}
	console.log(`Membership application files copied or already here: ${held}.`);
}
await sql.end();
