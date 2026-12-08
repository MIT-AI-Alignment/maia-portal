// Copies every facilitator's feedback on membership applicants to the Membership Applications table in Airtable
// (server/portal/aisfReview.ts). Feedback is also written when it is saved; this hourly run fills in an
// application that reached the table after its feedback was given. Called by a scheduled job with
// `Authorization: Bearer $CRON_SECRET`, and by nobody else.
import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured, load, sql } from '$lib/server/portal/db';
import { syncFacilitatorFeedback } from '$lib/server/portal/aisfReview';

export const config = { maxDuration: 60 };

export async function GET({ request }) {
	if (!configured() || !env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) error(404);
	// The scheduler's log gets counts, not names.
	const run = await syncFacilitatorFeedback(await load(sql()));
	return json(run ?? { configured: false }, { headers: { 'cache-control': 'no-store' } });
}
