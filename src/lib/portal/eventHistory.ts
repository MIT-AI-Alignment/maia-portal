// Past events and their photo folders (api/event-history), read once and shared by the Events page and History.
import { writable } from 'svelte/store';
import type { PortalEvent } from './model';

export const eventHistory = writable<{ events: PortalEvent[]; photos: Record<string, string>; shots: Record<string, string[]> }>({ events: [], photos: {}, shots: {} });
/** The address of one of an event's photos, about as wide as asked. */
export const photoUrl = (event: string, name: string, width: 800 | 1600) => `/portal/api/event-photo/?${new URLSearchParams({ event, name, width: String(width) })}`;
export const eventHistoryState = writable<'idle' | 'loading' | 'done' | 'failed'>('idle');

let asked = false;
/** For organizers and exec; anyone else is refused. */
export async function readEventHistory() {
	if (asked) return;
	asked = true;
	eventHistoryState.set('loading');
	const response = await fetch('/portal/api/event-history/').catch(() => null);
	const body = response?.ok ? await response.json().catch(() => null) : null;
	if (body) eventHistory.set(body);
	// The example portal has no history to give (404). After any other failure the next page that needs it asks again.
	asked = !!body || response?.status === 404;
	eventHistoryState.set(asked ? 'done' : 'failed');
}
