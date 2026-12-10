// Runs Pangram's AI-writing check on membership applications that are still undecided and have no result
// yet, and saves each result on the application, where reviewers see it. Each check is billed (about $0.49
// in December 2026), so without --run it only counts and prices them.
//
// In scope: applications whose row in the Membership Applications table is from fall 2026 or later and has
// an empty Decision, with no result in the portal and enough written to judge. An application that has a
// result is never checked again, and each result is saved before the next check starts, so a run that stops
// midway can simply be started again.
//
//   PANGRAM_API_KEY=… AIRTABLE_TOKEN=… node --experimental-strip-types scripts/portal-pangram.mjs [--run] [--max 50] [--decided] [--not-local]
// PORTAL_DATABASE_URL is read from the environment or .env.local; --not-local is needed for the hosted
// database. The applications sync then copies the results to the table's Pangram columns.
//
// --decided takes in the applications from fall 2026 on that already have a decision as well.
//
// --incomplete checks again, instead, the applications of any term whose stored highlights cover less than
// the share Pangram reported. Checks made up to December 8, 2026 lost highlights, and their full results
// were not kept. A result that carries Pangram's id for the check (`task`) is never checked again.
import { existsSync, readFileSync } from 'node:fs';
import postgres from 'postgres';
import { current } from '../src/lib/portal/aisfReview.ts';
import { essay, essayParts } from '../src/lib/portal/memberApps.ts';
import { detect } from '../src/lib/portal/pangramCheck.ts';

const PRICE = 0.49;
const env = name => process.env[name] ?? (existsSync('.env.local') ? readFileSync('.env.local', 'utf8').match(new RegExp(`^${name}="?([^"\n]+)"?$`, 'm'))?.[1] : undefined);
const flag = name => process.argv.includes(name);
const url = env('PORTAL_DATABASE_URL');
if (!url) throw new Error('Set PORTAL_DATABASE_URL.');
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url) && !flag('--not-local')) throw new Error('That is not a local database. Pass --not-local to use it anyway.');
const token = env('AIRTABLE_TOKEN') ?? env('PORTAL_REVIEW_TOKEN') ?? env('PORTAL_AIRTABLE_TOKEN');
if (!token) throw new Error('Set AIRTABLE_TOKEN to a token that can read the Membership Applications table.');
const max = flag('--max') ? Number(process.argv[process.argv.indexOf('--max') + 1]) : 50;

const undecided = new Set();
let offset;
do {
	const response = await fetch(`https://api.airtable.com/v0/app1M6JuPzwIFSo00/tblwEYXTh6rv378Ga?pageSize=100&fields%5B%5D=Term&fields%5B%5D=Decision${offset ? `&offset=${offset}` : ''}`, { headers: { Authorization: `Bearer ${token}` } });
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	const page = await response.json();
	for (const { id, fields } of page.records) if (current(fields.Term ?? '') && (flag('--decided') || !fields.Decision)) undecided.add(id);
	offset = page.offset;
} while (offset);

const sql = postgres(url, { max: 1 });
try {
	const held = await sql`select id, answers, airtable, ai from portal.membership`;
	const mine = held.filter(m => undecided.has(m.airtable?.row));
	const again = flag('--incomplete');
	const covered = m => (m.ai.marks ?? []).reduce((n, mark) => n + mark.e - mark.s, 0) / (essayParts(m).reduce((n, part) => n + part.text.length, 0) || 1);
	const short = m => m.ai && !m.ai.task && essay(m) && m.ai.ai + m.ai.assisted - covered(m) > 0.05;
	const waiting = (again ? held.filter(short) : mine.filter(m => !m.ai && essay(m))).sort((a, b) => a.id.localeCompare(b.id));
	if (again) console.log(`${waiting.length} results with incomplete highlights to check again: about $${(waiting.length * PRICE).toFixed(2)}.`);
	else console.log(`${undecided.size} ${flag('--decided') ? '' : 'undecided '}rows from fall 2026 on. ${mine.filter(m => m.ai).length} already have a result, ${mine.filter(m => !m.ai && !essay(m)).length} wrote too little to check, ${waiting.length} to check: about $${(waiting.length * PRICE).toFixed(2)}.`);
	if (!flag('--run')) console.log('Nothing was sent. Pass --run to check them.');
	else if (waiting.length > max) console.log(`That is more than --max ${max}. Nothing was sent.`);
	else {
		const key = env('PANGRAM_API_KEY');
		if (!key) throw new Error('Set PANGRAM_API_KEY.');
		const labels = {};
		let done = 0;
		for (const application of waiting) {
			// Someone else may have checked it since the list was made.
			const [{ ai }] = await sql`select ai from portal.membership where id = ${application.id}`;
			if (again ? !short({ ...application, ai }) : ai) continue;
			let result;
			try {
				result = await detect(application, key, env('PANGRAM_MODEL'));
			} catch (problem) {
				console.log(`Stopped after ${done} checks: ${problem.message}. If Pangram took too long, that one check may have been billed with no result saved.`);
				break;
			}
			// Under the portal's own lock (transact in db.ts): a sync or a saved change that read the applications
			// before this result was written would otherwise write them back without it.
			await sql.begin(async tx => {
				await tx`select pg_advisory_xact_lock(7426)`;
				if (again) await tx`update portal.membership set ai = ${tx.json(result)} where id = ${application.id} and ai->>'task' is null`;
				else await tx`update portal.membership set ai = ${tx.json(result)} where id = ${application.id} and ai is null`;
			});
			console.log(`saved ${application.id} ${result.task ?? ''}`);
			done++;
			labels[result.label] = (labels[result.label] ?? 0) + 1;
		}
		console.log(`${done} checked, about $${(done * PRICE).toFixed(2)}.`, labels);
	}
} finally {
	await sql.end();
}
