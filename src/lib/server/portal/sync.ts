// Keeps membership applications in step with the application form's Airtable table.
// Runs at most every ten minutes, when someone opens the portal. Airtable supplies
// what applicants wrote and any final decision recorded there; views and decisions
// made in the portal are kept.
//   PORTAL_AIRTABLE_TOKEN       a read-only personal access token
//   PORTAL_MEMBER_APPLICATIONS  the table, as "appXXXXXXXX/tblXXXXXXXX"
//   PORTAL_OPS_APPLICATIONS     optional: the Applications table of the newer base the
//                               membership form writes to, as "appXXXXXXXX/Applications"
// With PORTAL_PEOPLE_TOKEN, the decision emails MAIA People records mark who has already heard.
import { env } from '$env/dynamic/private';
import { memberApplication, opsApplication, withDecisionEmail } from '$lib/portal/memberApps';
import { save, transact } from './db';
import { decisionEmails } from './maiaPeople';

const EVERY = 10 * 60 * 1000;
let last = 0;
let running: Promise<void> | undefined;

async function records(table: string) {
	const rows: Parameters<typeof memberApplication>[0][] = [];
	let offset: string | undefined;
	do {
		const url = new URL(`https://api.airtable.com/v0/${table}`);
		url.searchParams.set('pageSize', '100');
		if (offset) url.searchParams.set('offset', offset);
		const response = await fetch(url, { headers: { Authorization: `Bearer ${env.PORTAL_AIRTABLE_TOKEN}` }, signal: AbortSignal.timeout(15000) });
		if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
		const page = (await response.json()) as { records: typeof rows; offset?: string };
		rows.push(...page.records);
		offset = page.offset;
	} while (offset);
	return rows;
}

export function syncMemberApplications(): Promise<void> | undefined {
	if (!env.PORTAL_AIRTABLE_TOKEN || !env.PORTAL_MEMBER_APPLICATIONS || Date.now() - last < EVERY) return running;
	last = Date.now();
	running = (async () => {
		try {
			const [rows, newer, emails] = await Promise.all([
				records(env.PORTAL_MEMBER_APPLICATIONS!), env.PORTAL_OPS_APPLICATIONS ? records(env.PORTAL_OPS_APPLICATIONS) : [],
				// A failed read leaves the applications as the tables have them.
				decisionEmails().catch(error => (console.error('Reading decision emails from MAIA People failed', error), new Map()))
			]);
			await transact(async (tx, d) => {
				const current = new Map(d.membership.map(m => [m.id, m]));
				const fresh = [...rows.flatMap(row => memberApplication(row, d.people) ?? []), ...newer.flatMap(row => opsApplication(row, d.people) ?? [])].map(application => withDecisionEmail(application, emails)).map(application => {
					const known = current.get(application.id);
					if (!known) return application;
					// Views given in the portal win over the table's columns for the same reviewer.
					const reviews = [...application.reviews.filter(r => !known.reviews.some(k => k.by === r.by)), ...known.reviews];
					// A fuller name found elsewhere (scripts/portal-applicant-context.mjs) and the applicant's history stay.
					const name = known.name.length > application.name.length && known.name.startsWith(application.name.split(' ')[0]) ? known.name : application.name;
					const airtable = { ...application.airtable, maiaId: known.airtable?.maiaId, past: known.airtable?.past };
					return { ...application, name, airtable, ai: known.ai, reviews, status: application.status === 'pending' ? known.status : application.status };
				});
				const synced = new Set(fresh.map(m => m.id));
				const membership = [...fresh, ...d.membership.filter(m => !synced.has(m.id))].sort((a, b) => b.at.localeCompare(a.at));
				await save(tx, d, { ...d, membership });
			});
		} catch (error) {
			console.error('Member application sync failed', error);
		}
	})();
	return running;
}
