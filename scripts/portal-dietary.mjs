// Fills in what people cannot eat (people.dietary) from what they already told MAIA on Airtable
// forms, so Operations has it in the portal. Only blanks are filled: an answer someone typed on
// their account page is never replaced, unless --overwrite.
//
// Inputs, all exported to tmp/ (git-ignored, real names), newest answer first:
//   tmp/airtable-raw.json          { logistics, facilitators }: this term's fellows and facilitators
//   tmp/airtable-organizers.json   the organizer intake form
//   tmp/airtable-members.json      the member records
//   tmp/airtable-spring26.json     { aisf }: last spring's fellowship
//
//   node scripts/portal-dietary.mjs [--dry] [--overwrite] [--not-local]
import { existsSync, readFileSync } from 'node:fs';
import postgres from 'postgres';

const url = process.env.PORTAL_DATABASE_URL ?? readFileSync('.env.local', 'utf8').match(/^PORTAL_DATABASE_URL=(.+)$/m)?.[1];
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url);
if (!local && !process.argv.includes('--not-local')) throw new Error('That is not a local database. Pass --not-local to change it anyway.');
const dry = process.argv.includes('--dry');
const overwrite = process.argv.includes('--overwrite');
const read = path => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined);

// "None", "n/a" and the forms' own "No restrictions" all mean there is nothing to record.
const NOTHING = /^(none|no|nil|n\/?a|nope|nothing|other|no restrictions?|no dietary restrictions?|no allergies|other \(explain below\))[.!]?$/i;
const clean = value => [].concat(value ?? []).flatMap(item => String(item).split('\n')).map(item => item.replace(/^Previous Members entry:/i, '').trim().replace(/\s+/g, ' ')).filter(item => item && !NOTHING.test(item));
// The same thing ticked and then typed out is said once.
const answer = (...values) => values.flatMap(clean).flatMap(item => item.split(/,\s*/)).filter((item, index, all) => all.findIndex(other => other.toLowerCase().replace(/\W/g, '') === item.toLowerCase().replace(/\W/g, '')) === index).join(', ').slice(0, 200);

const found = new Map();
const take = (rows, pick) => {
	for (const { fields } of rows ?? []) {
		const email = String(fields.Email ?? '').trim().toLowerCase();
		const said = pick(fields);
		if (email && said && !found.has(email)) found.set(email, said);
	}
};
const raw = read('tmp/airtable-raw.json');
take(raw?.logistics, f => answer(f['Dietary/access needs']));
take(raw?.facilitators, f => answer(f['Dietary Restrictions ']));
take(read('tmp/airtable-organizers.json'), f => answer(f['Dietary (intake)'], f['Dietary details (intake)']));
take(read('tmp/airtable-members.json'), f => answer(f['Dietary preferences'], f['Dietary details']) || answer(f.dietary_restrictions));
take(read('tmp/airtable-spring26.json')?.aisf, f => answer(f['Dietary Restrictions']));

const sql = postgres(url, { ssl: local ? false : 'require', max: 1 });
const people = await sql`select id, lower(email) as email, dietary from portal.people`;
let filled = 0, kept = 0;
for (const person of people) {
	const said = found.get(person.email);
	if (!said) continue;
	if (person.dietary && !overwrite) { kept++; continue; }
	if (!dry) await sql`update portal.people set dietary = ${said} where id = ${person.id}`;
	filled++;
}
// Counts only: what anyone cannot eat is never printed.
console.log(`${found.size} answers found, ${filled} ${dry ? 'would be ' : ''}filled in, ${kept} left as the person wrote them, ${found.size - filled - kept} from people not on the roster.`);
await sql.end();
