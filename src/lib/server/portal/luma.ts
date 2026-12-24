// Keeps each member meeting's Luma event in step with the portal (lib/portal/luma.ts). Needs LUMA_API_KEY, which Luma
// gives for one calendar on Luma Plus; without it nothing here runs and people sign up in the portal.
import { env } from '$env/dynamic/private';
import { lumaChanges, runLuma, type LumaTools } from '../../portal/luma.ts';
import type { Database } from '../../portal/model.ts';
import { alert } from './atlas.ts';
import { readingCover } from './cover.ts';
import { load, save, sql, transact } from './db.ts';

export const lumaConnected = () => !!env.LUMA_API_KEY;

const key = (eventId: string) => `luma:${eventId}`;
const tools: LumaTools = {
	async call(method, path, body) {
		const response = await fetch(`https://public-api.luma.com${path}`, {
			method, headers: { 'x-luma-api-key': env.LUMA_API_KEY!, 'content-type': 'application/json' },
			body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000)
		});
		if (!response.ok) throw new Error(`Luma responded ${response.status} to ${path.split('?')[0]}: ${(await response.text().catch(() => '')).slice(0, 300)}`);
		return (await response.json().catch(() => ({}))) as Record<string, unknown>;
	},
	async cover(event) {
		try {
			const picture = await readingCover(event.readings?.[0]);
			if (!picture) return;
			const { upload_url, file_url } = await tools.call('POST', '/v1/images/create-upload-url', { content_type: 'image/png' });
			const sent = await fetch(String(upload_url), { method: 'PUT', headers: { 'content-type': 'image/png' }, body: picture as Uint8Array<ArrayBuffer>, signal: AbortSignal.timeout(15_000) });
			if (!sent.ok) throw new Error(`The upload was answered ${sent.status}`);
			return String(file_url);
		} catch (problem) {
			// The event matters more than its picture: Luma puts one of its own on it.
			console.error('A Luma event has no picture of its reading', event.id, problem);
		}
	},
	async claim(eventId) {
		const [first] = await sql()`insert into portal.atlas_sent (key, person_id, channel) values (${key(eventId)}, '', 'luma') on conflict (key) do nothing returning key`;
		return !!first;
	},
	async release(eventId) {
		await sql()`delete from portal.atlas_sent where key = ${key(eventId)}`;
	},
	current: async eventId => (await load(sql())).events.find(event => event.id === eventId),
	store: (eventId, lumaId, url) => transact(async (tx, d) => {
		const event = d.events.find(item => item.id === eventId);
		if (!event || event.url) return undefined;
		const linked = { ...event, lumaId, url };
		await save(tx, d, { ...d, events: d.events.map(item => (item === event ? linked : item)) });
		return linked;
	})
};

// One after another, so a change made while the event is being made on Luma finds it.
let queue: Promise<void> = Promise.resolve();

/** After a change is saved. */
export function syncLuma(before: Database, after: Database): Promise<void> {
	if (!lumaConnected()) return Promise.resolve();
	for (const change of lumaChanges(before, after, new Date().toISOString())) queue = queue.then(() => runLuma(change, tools)).catch(async problem => {
		console.error(`A member meeting was not brought to Luma (${change.type})`, change.event.id, problem);
		await alert('A member meeting was saved in the portal, but its Luma event could not be made, changed or cancelled. Saving the meeting again with a change tries once more.').catch(() => {});
	});
	return queue;
}
