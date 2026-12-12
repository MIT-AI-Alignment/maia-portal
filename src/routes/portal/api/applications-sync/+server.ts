// The scheduled run that keeps membership applications in step with the Membership Applications table in
// Airtable (server/portal/sync.ts): exec reviews saved in the portal are written to the table, the table is
// read, and facilitator feedback is written. New applications are then checked by Pangram
// (server/portal/pangram.ts); the next run writes those results to the table. Called every ten minutes by a scheduled job with
// `Authorization: Bearer $CRON_SECRET`, and by nobody else. A run that fails answers 500, which the
// scheduler's log shows.
//   ?dry=1    read and compare only: what a run would change, with nothing written anywhere
//   ?probe=1  whether the portal's token can read the table and write to it
//   ?drift=1  where the portal and the table disagree right now, as counts (scripts/portal-member-apps-drift.mjs)
import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured } from '$lib/server/portal/db';
import { checkApplications } from '$lib/server/portal/pangram';
import { driftNow, probe, syncApplications } from '$lib/server/portal/sync';

export const config = { maxDuration: 300 };

export async function GET({ request, url }) {
	if (!configured() || !env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) error(404);
	// The scheduler's log gets counts, not names.
	const run = url.searchParams.has('probe') ? await probe() : url.searchParams.has('drift') ? await driftNow() : await syncApplications(url.searchParams.has('dry'));
	const plain = !['probe', 'drift', 'dry'].some(name => url.searchParams.has(name));
	const pangramChecked = plain ? await checkApplications() : 0;
	return json(run ? { ...run, pangramChecked } : { configured: false }, { headers: { 'cache-control': 'no-store' } });
}
