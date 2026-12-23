// Posts briefs and sessions in #organizers-updates, and project updates in their team's channel, and the Forum's news in #team-forum (lib/portal/updatesChannel.ts), as soon as they are saved, and
// changes the message when one is changed. PORTAL_ONLY does not hold these: they are what someone just wrote, not reminders,
// and nobody is @ed. Each is kept in portal.atlas_sent under what its heart button carries, so it is posted once and hearts.ts finds it.
import { env } from '$env/dynamic/private';
import type { Database } from '$lib/portal/model';
import { ROUNDS } from '$lib/portal/rounds';
import { channelChanges, setChange, setKey, type Change } from '$lib/portal/updatesChannel';
import { alert, slack } from './atlas';
import { sql } from './db';
import { heartCount } from './hearts';

async function send({ on, isNew, channel: to, draw }: Change) {
	const look = { origin: (env.PORTAL_ORIGIN || 'https://portal.mitaialignment.org').replace(/\/$/, ''), hearts: !!env.ATLAS_SIGNING_SECRET };
	if (!isNew) {
		// One from before the channel was there has no message, and gets none for being edited.
		const [place] = await sql()<{ channel: string; ts: string }[]>`select slack_channel as channel, slack_ts as ts from portal.atlas_sent where key = ${on} and slack_ts is not null`;
		if (!place) return;
		const { text, blocks } = draw({ ...look, count: await heartCount(on) });
		const edited = await slack('chat.update', { ...place, text, blocks: JSON.stringify(blocks) });
		if (!edited.ok) throw new Error(`Slack responded ${edited.error}`);
		await sql()`update portal.atlas_messages set text = ${text}, blocks = ${sql().json(blocks as never)} where slack_channel = ${place.channel} and slack_ts = ${place.ts}`;
		return;
	}
	const [claimed] = await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${on}, '', 'slack') on conflict (key) do nothing returning key`;
	if (!claimed) return;
	const { text, blocks } = draw(look);
	const posted: Awaited<ReturnType<typeof slack>> = await slack('chat.postMessage', { channel: to.id, text, blocks: JSON.stringify(blocks), unfurl_links: 'false' }).catch((problem: unknown) => ({ ok: false, error: String(problem) }));
	if (!posted.ok || !posted.ts) {
		await sql()`delete from portal.atlas_sent where key = ${on} and slack_ts is null`;
		throw new Error(`Slack responded ${posted.error}`);
	}
	const channel = posted.channel ?? to.id;
	await sql()`insert into portal.atlas_messages (slack_channel, slack_ts, text, blocks) values (${channel}, ${posted.ts}, ${text}, ${sql().json(blocks as never)}) on conflict do nothing`;
	await sql()`update portal.atlas_sent set slack_channel = ${channel}, slack_ts = ${posted.ts}, block_id = 'r0' where key = ${on}`;
}

// One after another, so an edit made while the first message is on its way finds it.
let queue: Promise<void> = Promise.resolve();

export function postUpdates(before: Database, after: Database): Promise<void> {
	if (!env.ATLAS_SLACK_TOKEN) return Promise.resolve();
	for (const change of channelChanges(before, after)) queue = queue.then(() => send(change)).catch(async problem => {
		console.error('An update was not posted to Slack', change.on, problem);
		await alert(`${change.on.startsWith('forum:') ? 'Something new in the Forum' : change.on.startsWith('news:') ? 'A project update' : 'A brief or session'} was saved in the portal but could not be posted in #${change.channel.name}.`).catch(() => {});
	});
	return queue;
}

/** Posts each open set of forecasts whose questions are in the database, once. One that fails is tried again on the next run. */
export async function postSets(d: Database): Promise<void> {
	if (!env.ATLAS_SLACK_TOKEN || env.ATLAS_SEND !== 'true') return;
	for (const round of ROUNDS) {
		if (Date.parse(round.closes) < Date.now() || !d.questions.some(q => q.round === round.id)) continue;
		const [done] = await sql()`select 1 from portal.atlas_sent where key = ${setKey(round)}`;
		if (!done) await send(setChange(round, d.questions));
	}
}
