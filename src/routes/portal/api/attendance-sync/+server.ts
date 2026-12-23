// Attendance (server/portal/attendanceSync.ts). With `Authorization: Bearer $CRON_SECRET` it runs the sync: weekly forms every
// two hours, and the whole check in the 10:00 UTC run (or with ?check=1). For exec it gives what the last check found.
import { error, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { lastCheck, syncAttendance } from '$lib/server/portal/attendanceSync';
import { configured, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { can, isExample, type Person } from '$lib/portal/model';

export const config = { maxDuration: 300 };

export async function GET({ request, url, cookies }) {
	if (!configured()) error(404);
	const options = { headers: { 'cache-control': 'private, no-store' } };
	if (env.CRON_SECRET && request.headers.get('authorization') === `Bearer ${env.CRON_SECRET}`) {
		const run = await syncAttendance(url.searchParams.has('check') || new Date().getUTCHours() === 10);
		console.log('Attendance sync', JSON.stringify(run));
		return json(run, options);
	}
	const id = await sessionPerson(cookies);
	if (!id) error(401, 'Sign in again');
	const [person] = await sql()<Pick<Person, 'id' | 'role'>[]>`select id, role from portal.people where id = ${id}`;
	if (!person || isExample(person.id) || !can(person.role, 'roles')) error(403);
	return json(await lastCheck(), options);
}
