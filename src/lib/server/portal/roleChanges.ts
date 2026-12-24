// A role changed on the Community page (Edit roles) is recorded in MAIA People before the portal's own role changes,
// so no change goes unrecorded. Every change is a new row in its History table: the old and new role, the day, and
// the exec who made it. It replaces the person's row for the role they held that term, if there is one; no older row is
// edited (roleRows.ts). The portal's roles are synced from the same rows. Both people are found by Kerberos or email, never by name.
//   PORTAL_PEOPLE_TOKEN  the same token maiaPeople.ts uses; it needs write access to History
// Refusals are shown by the page followed by ". Your last change was not saved.", so they end without a full stop.
import { env } from '$env/dynamic/private';
import { ACTIONS } from '$lib/portal/actions';
import { ROLES, isExample, type Role } from '$lib/portal/model';
import { dayKey } from '$lib/portal/format';
import { involvementTerm } from '$lib/portal/involvement';
import { memberTerm } from '$lib/portal/reviewCycle';
import { CURRENT } from '$lib/portal/roleRows';
import { Refused } from './act';
import { load, sql } from './db';
import { HISTORY, airtable, list } from './maiaBase';
import { quote, recordsOf } from './maiaPeople';

const PROGRAM: Record<Role, string> = { fellow: 'AISF', member: 'Membership', organizer: 'Organizing', exec: 'Organizing' };

type Row = { id: string; fields: Record<string, unknown> };
type Account = { id: string; email: string; name: string };

const append = async (table: string, fields: Record<string, unknown>) =>
	((await airtable(table, { method: 'POST', body: JSON.stringify({ records: [{ fields }] }) })) as { records: Row[] }).records[0];

/** The one MAIA People record for a portal account. */
async function recordOf(person: Account): Promise<Row> {
	const found = await recordsOf({ id: person.id, email: person.email.toLowerCase() }, ['MAIA ID', 'Full Name']);
	if (found.length === 1 && found[0].fields['MAIA ID']) return found[0];
	throw new Refused(409, found.length > 1 ? `${person.name} matches ${found.length} records in MAIA People` : `${person.name} has no MAIA People record for ${person.email}`);
}

/** The person's rows for being a member, organizer or exec in this term: one role a term, so a new one replaces them.
 * An acceptance stays, and so does having facilitated a program. */
const heldIn = (maiaId: string, term: string) =>
	list(HISTORY, `AND({Person} = ${quote(maiaId)}, {Term} = ${quote(term)}, {Kind} = 'Role', {Role} != '', {Role} != 'Fellow', OR({Program} = 'Membership', {Program} = 'Organizing'), ${CURRENT})`, ['Role']);

/** Records a role change that is about to be made. Throws Refused, and so stops the change, when it cannot be recorded. */
export async function recordRoleChange(byId: string, args: unknown[]): Promise<void> {
	if (isExample(byId)) return;
	const [personId, role] = args as [string, Role];
	const d = await sql().begin(tx => load(tx));
	const by = d.people.find(p => p.id === byId);
	const person = d.people.find(p => p.id === personId);
	if (!by || !person || isExample(person.id) || person.role === role) return;
	// The change is tried first on a copy: one the portal would refuse is left for it to refuse, and is not recorded.
	const tried = ACTIONS.setRole({ d, me: by, uid: () => '', now: () => new Date().toISOString() }, personId, role);
	if (!tried || typeof tried === 'string') return;
	if (!env.PORTAL_PEOPLE_TOKEN) throw new Refused(503, 'The portal is not connected to MAIA People');
	try {
		const [record, byRecord] = await Promise.all([recordOf(person), recordOf(by)]);
		const today = dayKey(new Date());
		// A fellow made a member at the end of a term is one from the next.
		const when = person.role === 'fellow' && role === 'member' ? memberTerm(today) : involvementTerm(today);
		const { term } = when;
		const maiaId = String(record.fields['MAIA ID']);
		const now = new Date().toISOString();
		// A fellow holds none of the three roles: the row says so in words, and the older rows stay as they are.
		const held = role === 'fellow' ? [] : await heldIn(maiaId, term);
		await append(HISTORY, {
			Summary: `${maiaId} · Role · ${PROGRAM[role]} · ${term}`,
			Person: [record.id], Kind: 'Role', Program: PROGRAM[role], Term: term, Date: today, 'Date Precision': 'Exact day',
			Detail: `${ROLES[role].label}, was ${ROLES[person.role].label}, changed by ${by.name} (${byRecord.fields['MAIA ID']})`,
			...(role === 'fellow' ? {} : { Role: ROLES[role].label, Started: today }),
			Recorded: now, 'Recorded By': [byRecord.id], ...(held.length ? { Replaces: held.map(row => row.id) } : {}),
			'Source Base': 'MAIA People', 'Source Table': 'Portal',
			'Source Key': `portal/setRole/${maiaId}/${role}/${now}`,
			'Matched By': 'MAIA ID'
		});
	} catch (problem) {
		if (problem instanceof Refused) throw problem;
		console.error('Recording a role change in MAIA People failed', problem);
		throw new Refused(502, 'MAIA People could not be updated');
	}
}
