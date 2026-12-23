// A role changed on the Community page (Edit roles) is recorded in MAIA People before the portal's own role changes,
// so no change goes unrecorded. Every change is a new row in its History table: the old and new role, the day, and
// the exec who made it. Involvement, which is where the portal's roles are synced from, holds one role per person and
// term: this term's row is given the new role, or a step up with no row yet adds one, with that exec in Added By.
// Rows of other terms are never edited. Both people are found by Kerberos or email, never by name.
//   PORTAL_PEOPLE_TOKEN  the same token maiaPeople.ts uses; it needs write access to Involvement and History
// Refusals are shown by the page followed by ". Your last change was not saved.", so they end without a full stop.
import { env } from '$env/dynamic/private';
import { ACTIONS } from '$lib/portal/actions';
import { ROLES, isExample, type Role } from '$lib/portal/model';
import { dayKey } from '$lib/portal/format';
import { involvementTerm } from '$lib/portal/involvement';
import { memberTerm } from '$lib/portal/reviewCycle';
import { Refused } from './act';
import { load, sql } from './db';
import { HISTORY, INVOLVEMENT, airtable, list } from './maiaBase';
import { quote, recordsOf } from './maiaPeople';

const PROGRAM: Record<Role, string> = { fellow: 'AISF', member: 'Membership', organizer: 'Organizing', exec: 'Organizing' };

type Row = { id: string; fields: Record<string, unknown> };
type Account = { id: string; email: string; name: string };

const append = async (table: string, fields: Record<string, unknown>) =>
	((await airtable(table, { method: 'POST', body: JSON.stringify({ records: [{ fields }] }) })) as { records: Row[] }).records[0];

/** The one MAIA People record for a portal account. */
async function recordOf(person: Account): Promise<Row> {
	const found = await recordsOf({ id: person.id, email: person.email.toLowerCase() }, ['MAIA ID', 'Full Name', 'Involvement']);
	if (found.length === 1 && found[0].fields['MAIA ID']) return found[0];
	throw new Refused(409, found.length > 1 ? `${person.name} matches ${found.length} records in MAIA People` : `${person.name} has no MAIA People record for ${person.email}`);
}

type Term = ReturnType<typeof involvementTerm>;

/** Puts this role on the person's Involvement rows for the term, which hold one role between them, and adds a row for a step
 * up when there is none. Gives the row that says it, if any. Fellow is no row's to say here: the History row settles that. */
async function involvement(record: Row, by: Row, byName: string, role: Role, up: boolean, { term, start, year }: Term, today: string): Promise<string | undefined> {
	if (role === 'fellow') return undefined;
	const label = ROLES[role].label;
	const said = { Role: label, Started: today, 'Date Precision': 'Exact day', Source: `Portal, ${byName}, ${today}`, 'Added By': [by.id] };
	const links = (record.fields.Involvement as string[] | undefined) ?? [];
	if (links.length) {
		const formula = `AND({Role} != 'Fellow', {Term} = ${quote(term)}, OR(${links.map(id => `RECORD_ID() = ${quote(id)}`).join(', ')}))`;
		const held = await list(INVOLVEMENT, formula, ['Role', 'Term', 'Program']);
		// A row with Program AISF says they facilitated: it takes the role and keeps the rest.
		const own = held.filter(row => row.fields.Program !== 'AISF');
		const records = held.filter(row => row.fields.Role !== label).map(row => ({ id: row.id, fields: own.includes(row) ? said : { Role: label } }));
		for (let at = 0; at < records.length; at += 10) await airtable(INVOLVEMENT, { method: 'PATCH', body: JSON.stringify({ records: records.slice(at, at + 10) }) });
		if (own.length) return own[0].id;
	}
	if (!up) return undefined;
	return (await append(INVOLVEMENT, { Name: record.fields['Full Name'], Person: [record.id], ...said, Term: term, 'Term Start': start, 'School Year': year })).id;
}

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
		const row = await involvement(record, byRecord, by.name, role, ROLES[role].rank > ROLES[person.role].rank, when, today);
		await append(HISTORY, {
			Event: `${maiaId} · Role · ${PROGRAM[role]} · ${term}`,
			Person: [record.id], 'MAIA ID': maiaId, Kind: 'Role', Program: PROGRAM[role], Term: term, Date: today, 'Date Precision': 'Exact day',
			Detail: `${ROLES[role].label}, was ${ROLES[person.role].label}, changed by ${by.name} (${byRecord.fields['MAIA ID']})`,
			'Source Base': 'MAIA People', 'Source Table': row ? 'Involvement' : 'Portal',
			...(row ? { 'Source Record': `${INVOLVEMENT.replace('api.airtable.com/v0', 'airtable.com')}/${row}` } : {}),
			'Source Key': `portal/setRole/${maiaId}/${role}/${new Date().toISOString()}`,
			'Matched By': 'MAIA ID'
		});
	} catch (problem) {
		if (problem instanceof Refused) throw problem;
		console.error('Recording a role change in MAIA People failed', problem);
		throw new Refused(502, 'MAIA People could not be updated');
	}
}
