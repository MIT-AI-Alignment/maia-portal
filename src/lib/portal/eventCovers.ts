// What each event's Partiful or Luma page shows, looked up once a visit (api/event-pages): its cover, and how many have signed up.
import { writable } from 'svelte/store';
import { rsvpHost } from './events';

export const covers = writable<Record<string, { image?: string; going?: number }>>({});
const looked = new Set<string>();

export async function look(events: { url?: string }[]) {
	const urls = [...new Set(events.map(event => event.url ?? '').filter(url => rsvpHost(url) && !looked.has(url)))].slice(0, 20);
	if (!urls.length) return;
	urls.forEach(url => looked.add(url));
	try {
		const response = await fetch(`/portal/api/event-pages?${new URLSearchParams(urls.map(url => ['url', url]))}`);
		if (!response.ok) throw new Error(`Event pages responded ${response.status}`);
		const { pages } = await response.json();
		covers.update(known => ({ ...known, ...pages }));
	} catch (error) {
		console.error(error);
	}
}
