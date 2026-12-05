// One person's full history from MAIA People's History table, for exec only: every application,
// attendance, role and decision email the old bases and the exec mailbox hold, matched by MAIA ID.
import { error, json } from '@sveltejs/kit';
import { configured, load, sql } from '$lib/server/portal/db';
import { sessionPerson } from '$lib/server/portal/session';
import { personHistory } from '$lib/server/portal/maiaPeople';
import { can, isExample } from '$lib/portal/model';

export async function GET({ params, cookies }) {
	if (!configured()) error(404);
	const personId = await sessionPerson(cookies);
	if (!personId) error(401, 'Sign in again');
	const d = await sql().begin(tx => load(tx));
	const me = d.people.find(p => p.id === personId);
	if (!me || !can(me.role, 'approvals')) error(403);
	const person = d.people.find(p => p.id === params.id);
	if (!person || isExample(person.id)) error(404);
	const found = await personHistory(person.email).catch(problem => (console.error('Reading history from MAIA People failed', problem), undefined));
	if (found === undefined) error(502, 'MAIA People could not be read just now.');
	return json(found ?? { maiaId: null, rows: [] });
}
