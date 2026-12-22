// What exec have written about one person in Slack (server/portal/execNotes.ts), for exec only.
import { error, json } from '@sveltejs/kit';
import { configured, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { notesOn, notesReady } from '$lib/server/portal/execNotes';
import { can, isExample, type Person } from '$lib/portal/model';

export async function GET({ params, cookies }) {
	if (!configured() || !notesReady()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const found = await sql()<Pick<Person, 'id' | 'email' | 'role'>[]>`select id, email, role from portal.people where id in ${sql()([personId, params.id])}`;
	const me = found.find(p => p.id === personId);
	if (!me || !can(me.role, 'approvals')) error(403);
	const person = found.find(p => p.id === params.id);
	if (!person || isExample(person.id)) error(404);
	const notes = await notesOn({ id: person.id, email: (person.email ?? '').toLowerCase() }).catch(problem => (console.error('Reading notes from MAIA People failed', problem), undefined));
	if (notes === undefined) error(502, 'MAIA People could not be read just now.');
	return json({ notes: notes ?? [] }, { headers: { 'cache-control': 'private, no-store' } });
}
