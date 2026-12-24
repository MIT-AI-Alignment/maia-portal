// MAIA's past events as far back as the calendars go, and where the photos of those in pastEvents.ts are, for Past on
// the Events page and an event opened in someone's own history. Organizers and exec only: they are who the photo folders
// are shared with, and who the Events page is open to.
import { error, json } from '@sveltejs/kit';
import { insider } from '$lib/portal/opening';
import { photoLinks } from '$lib/portal/pastEvents';
import { calendarsFor } from '$lib/server/portal/calendars';
import { configured, load, sql } from '$lib/server/portal/db';
import { driveConfigured, driveFolders } from '$lib/server/portal/drive';
import { eventShots, type Shot } from '$lib/server/portal/eventShots';
import { sessionPerson } from '$lib/server/portal/session';

export async function GET({ cookies, fetch }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const me = (await sql().begin(tx => load(tx))).people.find(p => p.id === personId);
	if (!insider(me)) error(403);
	const now = new Date().toISOString();
	const none: Record<string, Shot[]> = {};
	const [calendars, photos, shots] = await Promise.all([
		calendarsFor(fetch, me!.role, true),
		driveConfigured() ? driveFolders().then(photoLinks).catch(problem => (console.error('Finding the photo folders in Drive failed', problem), {})) : {},
		driveConfigured() ? eventShots().catch(problem => (console.error('Finding the event photos in Drive failed', problem), none)) : none
	]);
	return json({ events: calendars.calendar.filter(event => (event.end ?? event.start) < now), photos, shots: Object.fromEntries(Object.entries(shots).map(([id, files]) => [id, files.map(file => file.name.trim())])) }, { headers: { 'cache-control': 'private, max-age=300' } });
}
