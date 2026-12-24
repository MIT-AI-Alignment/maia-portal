// Runs Atlas, the reminder bot (server/portal/atlas.ts). Called every ten minutes by a scheduled job with
// `Authorization: Bearer $CRON_SECRET`, which is the only caller that can make it send. An exec
// signed in to the portal can open it to see what the next run would send, without sending.
import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { alert, markQuiet, runAtlas } from '$lib/server/portal/atlas';
import { syncDocs } from '$lib/server/portal/projectDocs';
import { postSets } from '$lib/server/portal/updatesChannel';
import { calendarsFor } from '$lib/server/portal/calendars';
import { slackChannels } from '$lib/server/portal/slack';
import { syncPhotos } from '$lib/server/portal/photos';
import { can, isExample, type Role } from '$lib/portal/model';

// A message a second to a long list takes minutes; runAtlas stops itself before this runs out.
export const config = { maxDuration: 300 };

export async function GET({ request, cookies }) {
	if (!configured()) error(404);
	const scheduled = !!env.CRON_SECRET && request.headers.get('authorization') === `Bearer ${env.CRON_SECRET}`;
	if (!scheduled) {
		const id = await sessionPerson(cookies);
		const [person] = id && !isExample(id) ? await sql()<{ role: Role }[]>`select role from portal.people where id = ${id}` : [];
		if (!person || !can(person.role, 'approvals')) error(404);
		// A look from the portal never sends.
		const preview = await runAtlas({ send: false });
		return json(preview, { headers: { 'cache-control': 'no-store' } });
	}
	// Keeps the shared copies of the calendars and Slack's channels fresh, so no visit waits for Google or Slack (sharedCopy.ts).
	await Promise.all([calendarsFor(fetch, 'exec'), slackChannels()]).catch(problem => console.error('The calendars and channels were not read', problem));
	// The job also brings profile photos in from Slack, so that does not wait for a visit.
	await syncPhotos();
	await markQuiet().catch(problem => console.error('Marking quiet people inactive failed', problem));
	const run = await runAtlas({ send: true }).catch(async (problem: unknown) => {
		await alert(`A run of Atlas failed: ${problem instanceof Error ? problem.message : 'unknown error'}.`).catch(() => {});
		throw problem;
	});
	if (run.skipped.failed) await alert(`Atlas could not deliver ${run.skipped.failed} ${run.skipped.failed === 1 ? 'message' : 'messages'} this hour. They stay due and will be tried again.`).catch(() => {});
	// Briefs and updates that did not reach their Google Doc when they were saved.
	await load(sql()).then(syncDocs).catch(problem => console.error('The project docs were not checked', problem));
	await load(sql()).then(postSets).catch(problem => console.error('A set of forecasts was not posted to Slack', problem));
	// The scheduler's log gets counts, not names or messages.
	return json({ ...run, preview: [] }, { headers: { 'cache-control': 'no-store' } });
}
