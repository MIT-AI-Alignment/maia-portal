// Where the portal's own forms (src/lib/portal/portalForms.ts) are kept: one row per answer sent, in that
// form's table of MAIA Operations 2026-27, where exec work through them. Nothing is kept in the portal.
//   PORTAL_FORMS_TOKEN  a personal access token that can read and write records in that base
//                       (PORTAL_REVIEW_TOKEN, then PORTAL_PEOPLE_TOKEN, are tried when it is unset)
import { env } from '$env/dynamic/private';
import type { Person } from '$lib/portal/model';
import { PORTAL_FORMS, asked, money, type Answers } from '$lib/portal/portalForms';
import { maiaIdOf } from './maiaPeople';

const BASE = 'app1M6JuPzwIFSo00';
// Field ids, so a renamed column keeps working. `preset` is filled in on every new row.
const TABLES: Record<string, { table: string; name: string; email: string; maiaId: string; preset: Record<string, string>; fields: Record<string, string> }> = {
	reimbursement: {
		table: 'tblS6qESExhgA4G0R', name: 'fldAlcmVwpERRNk4G', email: 'fldrszq41ZHdDYBYb', maiaId: 'fldfaIQLB1qQbwNeU', preset: { flddPaAEeMC2bdeCo: 'New' },
		fields: {
			amount: 'fldRquJSa9ox87zVZ', date: 'fld7sSsJan6s15vkZ', event: 'fldtq0YU4cIA9iInE', what: 'fldPh0jFvnbwJ8Oz3', receipts: 'fld2PXEpxQB1IRPnl',
			pay: 'fld88w3aCKooAulEh', paypal: 'fldLLIqMNyzZgbZKz', notes: 'fldJS0ahlJXVYKFIc'
		}
	}
};

const token = () => env.PORTAL_FORMS_TOKEN || env.PORTAL_REVIEW_TOKEN || env.PORTAL_PEOPLE_TOKEN;
export const formsConnected = () => !!token();
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
/** A file as Airtable takes it. Done in slices, since a whole file is too many arguments for one call. */
function base64(bytes: ArrayBuffer) {
	const all = new Uint8Array(bytes);
	let text = '';
	for (let at = 0; at < all.length; at += 8192) text += String.fromCharCode(...all.subarray(at, at + 8192));
	return btoa(text);
}
const address = (person: Person) => person.contactEmail || person.email;

/** Writes checked answers as a new row, and says which row it is. */
export async function saveAnswers(formId: string, person: Person, answers: Answers): Promise<string> {
	const to = TABLES[formId];
	// The row is worth having without the MAIA ID: whoever reads it still has the name and email.
	const maiaId = await maiaIdOf(person.email).catch(problem => (console.error('Reading a MAIA ID failed', problem), null));
	const fields: Record<string, unknown> = { ...to.preset, [to.name]: person.name, [to.email]: address(person), ...(maiaId ? { [to.maiaId]: maiaId } : {}) };
	for (const field of asked(PORTAL_FORMS[formId], answers)) {
		const answer = (answers[field.id] ?? '').trim();
		if (field.type !== 'files' && answer) fields[to.fields[field.id]] = field.type === 'money' ? money(answer) : answer;
	}
	const response = await fetch(`https://api.airtable.com/v0/${BASE}/${to.table}`, {
		method: 'POST', headers: headers(), body: JSON.stringify({ fields }), signal: AbortSignal.timeout(15000)
	});
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	return ((await response.json()) as { id: string }).id;
}

/** Adds one file to a row this person sent within the last hour. False when the row is not theirs, or is older. */
export async function attachFile(formId: string, person: Person, record: string, fieldId: string, file: { name: string; type: string; bytes: ArrayBuffer }): Promise<boolean> {
	const to = TABLES[formId];
	const row = await fetch(`https://api.airtable.com/v0/${BASE}/${to.table}/${record}?returnFieldsByFieldId=true`, { headers: headers(), signal: AbortSignal.timeout(15000) });
	if (row.status === 404 || row.status === 403) return false;
	if (!row.ok) throw new Error(`Airtable responded ${row.status}`);
	const { fields, createdTime } = (await row.json()) as { fields: Record<string, unknown>; createdTime: string };
	if (fields[to.email] !== address(person) || Date.now() - Date.parse(createdTime) > 60 * 60 * 1000) return false;
	const response = await fetch(`https://content.airtable.com/v0/${BASE}/${record}/${to.fields[fieldId]}/uploadAttachment`, {
		method: 'POST', headers: headers(), signal: AbortSignal.timeout(25000),
		body: JSON.stringify({ contentType: file.type, filename: file.name, file: base64(file.bytes) })
	});
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	return true;
}
