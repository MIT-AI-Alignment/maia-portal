// The Luma event of a member meeting: made when the meeting is added, changed with it, and cancelled when it is
// deleted. It is private, which on Luma means only people with its link find it. What to send is worked out here;
// the key, the database and the network are in server/portal/luma.ts.
import { sectionPlace } from './events.ts';
import { isExample, type Database, type PortalEvent } from './model.ts';
import { TOPICS } from './topics.ts';

export type LumaChange = { type: 'create' | 'update' | 'cancel'; event: PortalEvent };

const over = (event: PortalEvent, now: string) => (event.end ?? event.start) < now;

/** What Luma is told about a meeting. */
export function lumaBody(event: PortalEvent) {
	const sections = event.sections ?? [];
	const readings = (event.readings ?? []).map(item => (item.url ? `- [${item.title.replace(/[[\]]/g, '')}](${item.url})` : `- ${item.title}`));
	const topics = (event.topics ?? []).map(id => TOPICS[id].label);
	const seats = sections.map(section => section.capacity ?? Infinity).reduce((sum, count) => sum + count, 0);
	const place = [...new Set(sections.map(sectionPlace))].join(' or ') || event.location;
	return {
		name: event.title,
		start_at: event.start,
		end_at: event.end ?? new Date(Date.parse(event.start) + 90 * 60_000).toISOString(),
		timezone: 'America/New_York',
		description_md: [event.description, readings.length ? `**Reading**\n\n${readings.join('\n')}` : '', topics.length ? `Topics: ${topics.join(', ')}` : ''].filter(Boolean).join('\n\n'),
		visibility: 'private',
		location_visibility: 'guests-only',
		...(place ? { geo_address_json: { type: 'manual', address: place } } : {}),
		max_capacity: sections.length && Number.isFinite(seats) ? seats : null
	};
}
const same = (a: PortalEvent, b: PortalEvent) => JSON.stringify(lumaBody(a)) === JSON.stringify(lumaBody(b));

/** What a saved change calls for on Luma. A meeting with a sign-up link of its own, or already over, is left alone. */
export function lumaChanges(before: Database, after: Database, now: string): LumaChange[] {
	if (before.events === after.events) return [];
	const old = new Map(before.events.map(event => [event.id, event]));
	const left = new Set(after.events.map(event => event.id));
	const changes: LumaChange[] = [];
	for (const event of after.events) {
		const earlier = old.get(event.id);
		if (earlier === event || event.source !== 'portal' || isExample(event.id) || over(event, now)) continue;
		if (event.lumaId) {
			if (earlier && !same(earlier, event)) changes.push({ type: 'update', event });
		} else if (event.kind === 'meeting' && !event.url) changes.push({ type: 'create', event });
	}
	for (const event of before.events) if (event.lumaId && !left.has(event.id) && !over(event, now)) changes.push({ type: 'cancel', event });
	return changes;
}

export type LumaTools = {
	/** One request to Luma's API; throws when it is refused. */
	call: (method: 'GET' | 'POST', path: string, body?: Record<string, unknown>) => Promise<Record<string, unknown>>;
	/** Takes the making of a meeting's Luma event, so that it is made once. False when it is taken already. */
	claim: (eventId: string) => Promise<boolean>;
	release: (eventId: string) => Promise<void>;
	/** The meeting as it is now. */
	current: (eventId: string) => Promise<PortalEvent | undefined>;
	/** Puts the Luma event on the meeting. Gives the meeting back, or nothing when it is gone or has another link. */
	store: (eventId: string, lumaId: string, url: string) => Promise<PortalEvent | undefined>;
};

async function cancel(lumaId: string, { call }: LumaTools) {
	const { cancellation_token } = await call('POST', '/v1/events/cancel/request', { event_id: lumaId });
	await call('POST', '/v1/events/cancel', { event_id: lumaId, cancellation_token });
}

export async function runLuma({ type, event }: LumaChange, tools: LumaTools): Promise<void> {
	if (type === 'cancel') return cancel(event.lumaId!, tools);
	// Always from the meeting as it is now: a later change may have been saved since this one.
	const meeting = await tools.current(event.id);
	if (!meeting) return;
	if (type === 'update') {
		if (meeting.lumaId) await tools.call('POST', '/v1/events/update', { event_id: meeting.lumaId, ...lumaBody(meeting) });
		return;
	}
	if (meeting.lumaId || meeting.url || !(await tools.claim(event.id))) return;
	let lumaId = '';
	try {
		lumaId = String((await tools.call('POST', '/v1/events/create', lumaBody(meeting))).id ?? '');
		if (!lumaId) throw new Error('Luma gave no id');
		const { url } = await tools.call('GET', `/v1/events/get?event_id=${encodeURIComponent(lumaId)}`);
		if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url)) throw new Error('Luma gave no link');
		const now = await tools.store(event.id, lumaId, url);
		// Deleted, or given another link, while Luma was making it.
		if (!now) await cancel(lumaId, tools);
		else if (!same(meeting, now)) await tools.call('POST', '/v1/events/update', { event_id: lumaId, ...lumaBody(now) });
	} catch (problem) {
		// The next change to the meeting tries again, without leaving a second event behind.
		const kept = await tools.current(event.id).catch(() => undefined);
		if (!kept?.lumaId) {
			if (lumaId) await cancel(lumaId, tools).catch(() => {});
			await tools.release(event.id);
		}
		throw problem;
	}
}
