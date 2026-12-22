// Making someone an organizer or exec from Admin. The change is recorded the official way: a new row in MAIA
// People's Involvement table (never an edit of an old one) with the day it starts and, in Added By, the exec who
// made it. Both people are found in MAIA People by Kerberos or email only, never by name. Once the row is saved,
// the portal's own role follows, as if the exec had changed it on the Community page.
//   PORTAL_PEOPLE_TOKEN  the same token maiaPeople.ts uses; it needs write access to Involvement
import { env } from '$env/dynamic/private';
import { ROLES, isExample, type Role } from '$lib/portal/model';
import { involvementTerm, type AddedRow } from '$lib/portal/involvement';
import { headers, quote, recordsOf } from './maiaPeople';
import { sql } from './db';

export const BASE = 'https://api.airtable.com/v0/appsXTn00J4MHSPWb';
export const INVOLVEMENT = `${BASE}/tblJ6u9Y7XQgLeXni`;
export const PEOPLE = `${BASE}/tblNp7yj8b90SOEXk`;
/** The roles exec can give from Admin, as Involvement writes them. */
export const GIVES: Partial<Record<Role, string>> = { organizer: 'Organizer', exec: 'Exec' };

type Record_ = { id: string; fields: Record<string, unknown> };
type Who = { id: string; email: string; name: string };

/** Why a role was not recorded, said so that an exec knows what to do about it. */
export class NotRecorded extends Error {}

export async function airtable(url: string | URL, init: RequestInit = {}) {
	const response = await fetch(url, { ...init, headers: headers(), signal: AbortSignal.timeout(15000) });
	if (!response.ok) throw new Error(`Airtable responded ${response.status}: ${(await response.text()).slice(0, 200)}`);
	return response.json();
}

export async function list(url: string, formula: string, fields: string[]) {
	const found: Record_[] = [];
	let offset: string | undefined;
	do {
		const page = new URL(url);
		page.searchParams.set('filterByFormula', formula);
		for (const field of fields) page.searchParams.append('fields[]', field);
		if (offset) page.searchParams.set('offset', offset);
		const answer = (await airtable(page)) as { records: Record_[]; offset?: string };
		found.push(...answer.records);
		offset = answer.offset;
	} while (offset);
	return found;
}

/** The one MAIA People record for a portal account, matched by Kerberos or email. */
async function recordOf(person: Who) {
	const found = await recordsOf(person, ['Full Name', 'Involvement']);
	if (found.length !== 1) throw new NotRecorded(found.length ? `${person.name} matches ${found.length} people in MAIA People, so nothing was recorded. Merge the duplicates in Airtable first.` : `${person.name} is not in MAIA People under ${person.email}, so nothing was recorded.`);
	return found[0];
}

const said = (date: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));

/** Appends the Involvement row that makes `personId` an organizer or exec from `started`, added by `byId`. */
export async function recordRole(byId: string, personId: string, role: Role, started: string): Promise<void> {
	if (!env.PORTAL_PEOPLE_TOKEN) throw new NotRecorded('The portal cannot write to MAIA People yet, so nothing was recorded.');
	const label = GIVES[role];
	if (!label || !/^\d{4}-\d{2}-\d{2}$/.test(started) || Number.isNaN(Date.parse(started))) throw new NotRecorded('Choose a role and a start date.');
	const people = await sql()<Who[]>`select id, lower(email) as email, name from portal.people where id in (${byId}, ${personId})`;
	const by = people.find(p => p.id === byId);
	const person = people.find(p => p.id === personId);
	if (!by || !person || isExample(person.id)) throw new NotRecorded('That person is not in the portal.');
	const [byRecord, record] = await Promise.all([recordOf(by), recordOf(person)]);
	const { term, start, year } = involvementTerm(started);

	// The same role in the same term is already on file: a second row would count it twice.
	const links = (record.fields.Involvement as string[] | undefined) ?? [];
	if (links.length) {
		const held = await list(INVOLVEMENT, `OR(${links.map(id => `RECORD_ID() = ${quote(id)}`).join(', ')})`, ['Role', 'Term']);
		if (held.some(row => row.fields.Role === label && row.fields.Term === term)) throw new NotRecorded(`${person.name} is already on file as ${label.toLowerCase()} for ${term}.`);
	}
	await airtable(INVOLVEMENT, {
		method: 'POST',
		body: JSON.stringify({
			typecast: false,
			records: [{
				fields: {
					Name: (record.fields['Full Name'] as string | undefined) || person.name,
					Person: [record.id],
					Role: label,
					Term: term,
					'Term Start': start,
					'School Year': year,
					Started: started,
					'Date Precision': 'Exact day',
					Source: `Portal, ${by.name}, ${said(new Date().toISOString().slice(0, 10))}`,
					'Added By': [byRecord.id]
				}
			}]
		})
	});
}

/** The organizer and exec rows exec have added from Admin, newest first, with the portal accounts they belong to. */
export async function addedRows(): Promise<AddedRow[]> {
	if (!env.PORTAL_PEOPLE_TOKEN) return [];
	const rows = await list(INVOLVEMENT, `{Added By} != ''`, ['Name', 'Person', 'Role', 'Term', 'Started', 'Added By']);
	const ids = [...new Set(rows.flatMap(row => [...((row.fields.Person as string[]) ?? []), ...((row.fields['Added By'] as string[]) ?? [])]))];
	const records = ids.length ? await list(PEOPLE, `OR(${ids.map(id => `RECORD_ID() = ${quote(id)}`).join(', ')})`, ['Full Name', 'Kerberos', 'MIT Email', 'Personal Email']) : [];
	// A record's portal account, by Kerberos or one of its own addresses.
	const accounts = await sql()<{ id: string; email: string }[]>`select id, lower(email) as email from portal.people`;
	const accountOf = (recordId?: string) => {
		const f = records.find(r => r.id === recordId)?.fields ?? {};
		const keys = [f.Kerberos, f['MIT Email'], f['Personal Email']].filter(Boolean).map(value => String(value).toLowerCase());
		return accounts.find(a => keys.includes(a.email) || (a.email.endsWith('@mit.edu') && keys.includes(a.email.split('@')[0])))?.id;
	};
	const nameOf = (recordId?: string) => (records.find(r => r.id === recordId)?.fields['Full Name'] as string | undefined) ?? '';
	return rows
		.map(row => {
			const person = (row.fields.Person as string[] | undefined)?.[0];
			const by = (row.fields['Added By'] as string[] | undefined)?.[0];
			return {
				id: row.id, personId: accountOf(person), name: (row.fields.Name as string) || nameOf(person),
				role: String(row.fields.Role ?? ''), term: String(row.fields.Term ?? ''), started: String(row.fields.Started ?? ''),
				byId: accountOf(by), by: nameOf(by)
			};
		})
		.sort((a, b) => b.started.localeCompare(a.started) || a.name.localeCompare(b.name));
}

/** Whether a role counts as a step up, so the portal's own role should follow the new row. */
export const raises = (from: Role, to: Role) => ROLES[to].rank > ROLES[from].rank;
