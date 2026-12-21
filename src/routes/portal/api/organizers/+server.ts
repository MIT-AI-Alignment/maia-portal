// Admin > Organizers, for exec: the organizer and exec rows added from the portal (GET), and adding one (POST).
// A new row goes to MAIA People's Involvement table first, with the exec who added it; only once it is saved does
// the person's portal role follow (organizers.ts).
import { error, json } from '@sveltejs/kit';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { perform } from '$lib/server/portal/act';
import { GIVES, NotRecorded, addedRows, raises, recordRole } from '$lib/server/portal/organizers';
import { can, isExample, type Role } from '$lib/portal/model';

async function exec(cookies: Parameters<typeof sessionPerson>[0]) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const d = await sql().begin(tx => load(tx));
	const me = d.people.find(p => p.id === personId);
	if (!me || !can(me.role, 'roles')) error(403);
	return { d, me };
}

export async function GET({ cookies }) {
	const { me } = await exec(cookies);
	if (isExample(me.id)) return json({ rows: [] });
	const rows = await addedRows().catch(problem => (console.error('Reading Involvement from MAIA People failed', problem), undefined));
	if (!rows) error(502, 'MAIA People could not be read just now.');
	return json({ rows });
}

export async function POST({ request, cookies }) {
	const { d, me } = await exec(cookies);
	const { personId, role, started } = (await request.json().catch(() => ({}))) as { personId?: string; role?: Role; started?: string };
	const person = d.people.find(p => p.id === personId);
	if (!person || !role || !GIVES[role] || typeof started !== 'string') error(400, 'Choose a person, a role and a start date.');
	if (isExample(person.id) !== isExample(me.id)) error(404);
	// Example accounts change only example people, and nothing of theirs goes to Airtable.
	if (!isExample(me.id)) {
		try {
			await recordRole(me.id, person.id, role, started);
		} catch (problem) {
			if (problem instanceof NotRecorded) error(409, problem.message);
			console.error('Writing Involvement to MAIA People failed', problem);
			error(502, 'MAIA People could not be written to just now, so nothing changed. Try again in a minute.');
		}
	}
	// The row is on file. The portal role follows now, unless the role starts later or the person already holds more.
	const today = new Date().toISOString().slice(0, 10);
	const { state } = started <= today && raises(person.role, role)
		? await perform(me.id, 'setRole', [person.id, role], Array.from(crypto.getRandomValues(new Uint8Array(8)), n => (n % 36).toString(36)).join(''))
		: { state: undefined };
	return json({ ok: true, state });
}
