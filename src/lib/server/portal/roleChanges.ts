// A role changed on the Community page (Edit roles) is recorded in MAIA People before the portal's own role changes,
// so no change goes unrecorded. Every change is a new row in its History table: the old and new role, the day, and
// the exec who made it. A step up is also a new Involvement row, which is where the portal's roles are synced from,
// with that exec in Added By. Old rows are never edited. Both people are found by Kerberos or email, never by name.
//   PORTAL_PEOPLE_TOKEN  the same token maiaPeople.ts uses; it needs write access to Involvement and History
// Refusals are shown by the page followed by ". Your last change was not saved.", so they end without a full stop.
import { env } from '$env/dynamic/private';
import { ACTIONS } from '$lib/portal/actions';
import { ROLES, isExample, type Role } from '$lib/portal/model';
import { dayKey } from '$lib/portal/format';
import { involvementTerm } from '$lib/portal/involvement';
import { Refused } from './act';
import { load, sql } from './db';
import { headers, quote, recordsOf } from './maiaPeople';

const BASE = 'appsXTn00J4MHSPWb';
const INVOLVEMENT = 'tblJ6u9Y7XQgLeXni';
const HISTORY = 'tblJkAJFjLUfOyBLt';
const PROGRAM: Record<Role, string> = { fellow: 'AISF', member: 'Membership', organizer: 'Organizing', exec: 'Organizing' };

type Row = { id: string; fields: Record<string, unknown> };
type Account = { id: string; email: string; name: string };

async function airtable(table: string, search = '', init: RequestInit = {}) {
	const response = await fetch(`https://api.airtable.com/v0/${BASE}/${table}${search}`, { ...init, headers: headers(), signal: AbortSignal.timeout(15000) });
	if (!response.ok) throw new Error(`Airtable responded ${response.status}: ${(await response.text()).slice(0, 200)}`);
	return (await response.json()) as { records: Row[] };
}
const append = async (table: string, fields: Record<string, unknown>) =>
	(await airtable(table, '', { method: 'POST', body: JSON.stringify({ records: [{ fields }] }) })).records[0];

/** The one MAIA People record for a portal account. */
async function recordOf(person: Account): Promise<Row> {
	const found = await recordsOf({ id: person.id, email: person.email.toLowerCase() }, ['MAIA ID', 'Full Name', 'Involvement']);
	if (found.length === 1 && found[0].fields['MAIA ID']) return found[0];
	throw new Refused(409, found.length > 1 ? `${person.name} matches ${found.length} records in MAIA People` : `${person.name} has no MAIA People record for ${person.email}`);
}

/** The Involvement row for this role in this term: the one already on file, or a new one. */
async function involvement(record: Row, by: Row, byName: string, role: Role, today: string): Promise<string> {
	const { term, start, year } = involvementTerm(today);
	const label = ROLES[role].label;
	const links = (record.fields.Involvement as string[] | undefined) ?? [];
	if (links.length) {
		const formula = `AND({Role} = ${quote(label)}, {Term} = ${quote(term)}, OR(${links.map(id => `RECORD_ID() = ${quote(id)}`).join(', ')}))`;
		const held = (await airtable(INVOLVEMENT, `?${new URLSearchParams({ filterByFormula: formula })}`)).records;
		if (held.length) return held[0].id;
	}
	return (await append(INVOLVEMENT, {
		Name: record.fields['Full Name'], Person: [record.id], Role: label, Term: term, 'Term Start': start, 'School Year': year,
		Started: today, 'Date Precision': 'Exact day', Source: `Portal, ${byName}, ${today}`, 'Added By': [by.id]
	})).id;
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
		const { term } = involvementTerm(today);
		const maiaId = String(record.fields['MAIA ID']);
		const row = ROLES[role].rank > ROLES[person.role].rank ? await involvement(record, byRecord, by.name, role, today) : null;
		await append(HISTORY, {
			Event: `${maiaId} · Role · ${PROGRAM[role]} · ${term}`,
			Person: [record.id], 'MAIA ID': maiaId, Kind: 'Role', Program: PROGRAM[role], Term: term, Date: today, 'Date Precision': 'Exact day',
			Detail: `${ROLES[role].label}, was ${ROLES[person.role].label}, changed by ${by.name} (${byRecord.fields['MAIA ID']})`,
			'Source Base': 'MAIA People', 'Source Table': row ? 'Involvement' : 'Portal',
			...(row ? { 'Source Record': `https://airtable.com/${BASE}/${INVOLVEMENT}/${row}` } : {}),
			'Source Key': `portal/setRole/${maiaId}/${role}/${new Date().toISOString()}`,
			'Matched By': 'MAIA ID'
		});
	} catch (problem) {
		if (problem instanceof Refused) throw problem;
		console.error('Recording a role change in MAIA People failed', problem);
		throw new Refused(502, 'MAIA People could not be updated');
	}
}
