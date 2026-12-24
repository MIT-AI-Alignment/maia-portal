// One photo of a past event, 400, 800 or 1600 wide, from its folder in Drive. Organizers and exec only, as the folders are
// (api/event-history), and only the photos named in pastEvents.ts.
import { error } from '@sveltejs/kit';
import type { Person } from '$lib/portal/model';
import { insider } from '$lib/portal/opening';
import { configured, sql } from '$lib/server/portal/db';
import { driveConfigured, driveImage } from '$lib/server/portal/drive';
import { eventShots } from '$lib/server/portal/eventShots';
import { sessionPerson } from '$lib/server/portal/session';

export async function GET({ cookies, url }) {
	if (!configured() || !driveConfigured()) error(404);
	// Found while the reader is being looked up; nothing is sent before they are known.
	const shots = eventShots();
	shots.catch(() => {});
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const [me] = await sql()<Person[]>`select id, role, titles, active, alum from portal.people where id = ${personId}`;
	if (!insider(me)) error(403);
	const shot = (await shots)[url.searchParams.get('event') ?? '']?.find(file => file.name.trim() === url.searchParams.get('name'));
	if (!shot?.thumbnailLink) error(404);
	const image = await driveImage(shot.thumbnailLink, [400, 1600].find(width => String(width) === url.searchParams.get('width')) ?? 800).catch(problem => (console.error('Reading an event photo failed', problem), null));
	if (!image) error(502);
	return new Response(image.body, { headers: { 'content-type': image.type, 'cache-control': 'private, max-age=604800', 'x-content-type-options': 'nosniff' } });
}
