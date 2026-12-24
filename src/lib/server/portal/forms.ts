// Where the portal's own forms (src/lib/portal/portalForms.ts) are kept: one row per answer sent, in that
// form's table of MAIA Operations 2026-27, where exec work through them. Nothing is kept in the portal.
//   PORTAL_FORMS_TOKEN  a personal access token that can read and write records in that base
//                       (PORTAL_REVIEW_TOKEN, then PORTAL_PEOPLE_TOKEN, are tried when it is unset)
import { env } from '$env/dynamic/private';
import { ROLES, type Person } from '$lib/portal/model';
import { EMAIL_CHANGE, FILES_MOST, PORTAL_FORMS, asked, money, ticked, type Answers } from '$lib/portal/portalForms';
import { accountOf } from './signInEmails';
import { maiaIdOf } from './maiaPeople';

const BASE = 'app1M6JuPzwIFSo00';
type Table = {
	/** When it is not a table of MAIA Operations 2026-27. */
	base?: string;
	table: string;
	/** Whose answers they are. `maiaId` is worked out from MAIA People. */
	name?: string; email?: string; maiaId?: string;
	/** Filled in the same on every new row. */
	preset?: Record<string, unknown>;
	/** The column each question goes to, by question id. */
	fields: Record<string, string>;
	/** Columns worked out from more than one answer. `from` is null when the answers are unsigned. */
	worked?: (answers: Answers, from: Sender | null) => Promise<Record<string, unknown>> | Record<string, unknown>;
};
const placeOf = (from: Sender) => [from.role && ROLES[from.role].label, from.year, from.course].filter(Boolean).join(', ');
const theirs = (column: string) => async (answers: Answers) => {
	const id = await idOf(answers.email);
	return id ? { [column]: id } : {};
};
/** Whose account signs in with the address someone wants, when it is not their own. Only the row says so: the person asking is not told. */
async function usedBy(answers: Answers, from: Sender | null) {
	const address = answers.newEmail?.trim().toLowerCase();
	if (!ticked(answers.request).includes(EMAIL_CHANGE) || !address) return {};
	const said = await accountOf(address)
		.then(holder => (holder && holder.id !== from?.id ? `${holder.name} (${holder.id})` : ''), problem => (console.error('Looking up a new email failed', problem), 'Could not check'));
	return said ? { fldVDkaSHXwNzY5To: said } : {};
}
// Field ids, so a renamed column keeps working.
const TABLES: Record<string, Table> = {
	reimbursement: {
		table: 'tblS6qESExhgA4G0R', name: 'fldAlcmVwpERRNk4G', email: 'fldrszq41ZHdDYBYb', maiaId: 'fldfaIQLB1qQbwNeU', preset: { flddPaAEeMC2bdeCo: 'New' },
		fields: {
			amount: 'fldRquJSa9ox87zVZ', date: 'fld7sSsJan6s15vkZ', event: 'fldtq0YU4cIA9iInE', what: 'fldPh0jFvnbwJ8Oz3', receipts: 'fld2PXEpxQB1IRPnl',
			pay: 'fld88w3aCKooAulEh', paypal: 'fldLLIqMNyzZgbZKz', notes: 'fldJS0ahlJXVYKFIc'
		}
	},
	travel: {
		table: 'tblTc4KXdZDKwzJIz', name: 'fld2IaTr2CoU6oHV4', email: 'fld7j3aqZkJeQxZvM', maiaId: 'fldlSogtFjOBLC5q2', preset: { fldASg75xCqOWCVs5: 'New' },
		fields: {
			conference: 'fldzzEBsSHIaXcci8', link: 'fld1R4vY3n47suSZg', place: 'fldTGzPHT4PdMcUlr', start: 'fldEl6AvHEh3LpxhF', end: 'fldT47QhAQZpRrU3G', status: 'fldlXJrIZeSR0Zuz1',
			why: 'fld1wv2khRaOyZ2JN', covers: 'fldOCQUIRPvYc8PrY', total: 'fldFAQZIvxhIC5UCH', amount: 'fld6wukgGWek5jFZO', costs: 'fld3hwvmmjQICWiRS', funding: 'fldm4UXG887wB5w37',
			upfront: 'fldpG3qAOQHoaHMDE', by: 'fldjix2VEdVHRtSAG', travel: 'fldeJUrDLG7mJJWz8', more: 'fldA0mqr3s5QiIbHW', wait: 'fldTIs0SFlxAb3X8Z'
		},
		// Their place in MAIA, which the portal knows.
		worked: (_, from) => (from?.role ? { fldg2phh3ajzlTf5t: placeOf(from) } : {})
	},
	// CBAI's table, shared with AISST: both groups' requests are handled there.
	compute: {
		base: 'appTt9u5DVOpinDbq', table: 'tblz2B5yJQDwlYcQh', name: 'fldETzz8ZsRz5MaOo', email: 'fld8Ntje4Z2Q5iLjw', preset: { fld7Da1JSkv7L91PI: 'MAIA' },
		fields: { until: 'fldDb3rBefxAdWTHD', key: 'fld3mZk2ZNjQmGmm3', credit: 'fldiAga6PqlvJAhz8', notes: 'fldaRUtRKBbdoZzzl' },
		worked: answers => ({ fldVPwQzs9RYZVMay: `Access to: ${ticked(answers.access).join(', ')}\n\n${answers.use.trim()}`, fldvOn8takyL6vPoP: `$${money(answers.cost)?.toLocaleString('en-US')}` })
	},
	feedback: {
		table: 'tblwxIImc5DrwDXdK', maiaId: 'fld2eEoZgPFXYz0M3',
		fields: { about: 'fldq1FmcVxlr5wRuM', subject: 'fldnMbL4POGXGTEbT', feedback: 'fldFXgBmM9ImuGXbR', change: 'fldXJkTJpfELDBzi8' },
		worked: (_, from) => (from ? { fldG4z33uViOGWnsl: `${from.name}, ${address(from)}` } : {})
	},
	'check-in': {
		table: 'tblfa5mouDg0ujCqn', name: 'fldoIV4pUMZus590k', email: 'fldMKPuBv0U7rYPWe', maiaId: 'fldSGZOB3rf0PEpUm',
		fields: { now: 'fldhOrDyxWbnvoNtP', plan: 'fldd4lRgRG3CUtTtW', help: 'fldIB4hUBfsugtbmM' }
	},
	'aisf-referral': {
		table: 'tblXb1EOPIgBc4sQd', name: 'fldfU0SagrvknQmtL', email: 'fldATObfFxoA82tAm', maiaId: 'fld7h3wKNvRIBFdis', preset: { fldyLb4Hi0fork1bx: 'Todo' },
		fields: { name: 'fldBWXAExg1IBdGWq', email: 'fldGuxYfgYvAgrBFL', how: 'fldYexy7l2a5cPjBX', why: 'fldLXBNGaRyUBUtSo' }, worked: theirs('fldWlyXeLzRBNHnhK')
	},
	'fellow-referral': {
		table: 'tblNtZYNyU0WOytqR', name: 'fldOhXooSZ63x3MCk', email: 'fldxScFjitHYE4quB', maiaId: 'fldoy9PlF5zP7ZChC', preset: { fld2aLJgqQoVN6ZvZ: 'Todo' },
		fields: { name: 'fldRieqqoKBUtfXNR', email: 'fldqJn3QXXXVJiq6q', offer: 'fldP7d3i5C1jJ442Z' }, worked: theirs('fldkSD5f5omFjzuFN')
	},
	'member-referral': {
		table: 'tblRMRjTyw8IwFF3C', name: 'fld2H5Q5c28m7imC1', email: 'fldlB4JZuHXrhlosO', maiaId: 'fldqKpdP7nYtC83z1', preset: { fldrb0s7TuwMCfbQx: 'New' },
		fields: { name: 'fldQFXDgQL6VhJ6lD', email: 'fldqbx5CkECOD3JsY', how: 'fld821UA30CIxyLVk', why: 'fldjecBwP5wNesOXC' }, worked: theirs('fldjXWsaCnCwTn9X1')
	},
	organizing: {
		table: 'tblvxmv3CfqofmBeh', name: 'fldEXIe3QkxQ3s9xS', email: 'fld0Ay4DlvdCP3X2V', maiaId: 'flddavvELHT9qNwU2', preset: { fldugDHv93qRdVtj8: 'Not Yet' },
		fields: { idea: 'fldIe8abzODyDYh3r', note: 'fldXrodwntyNMbN5t' },
		// Text columns, one choice to a line.
		worked: (answers, from) => ({ fldloNIKM0GREAmd7: answers.ways, fldTstyWlA3xdLDt4: answers.projects, ...(from?.role ? { fldnbnEDJoSXX2G8j: placeOf(from) } : {}) })
	},
	support: {
		table: 'tblLe6zTPDwPW3oS1', name: 'fldUpwhNBa4k4bC17', email: 'fldK7QQshPDBQDzhI', maiaId: 'fldWDs1vTgRF2wFSR', preset: { fld8BkYU04H47N0BN: 'New' },
		// Airtable refuses a row with a choice the request column doesn't have: add it there first.
		fields: { request: 'fld8j9ZblwaPEhzod', loginEmail: 'fldT5V0skGbLM22Iq', newEmail: 'fldB6nkPYqsJdlxAq', details: 'fldsZjdc2cjhFkizQ', screenshot: 'fld6L8scwi0oj4Bdj' },
		worked: usedBy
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
/** Who is sending: someone on the roster, or a name and address typed by someone signed out. */
export type Sender = Pick<Person, 'name' | 'email'> & Partial<Person>;
const address = (person: Sender) => person.contactEmail || person.email;
// The row is worth having without the MAIA ID: whoever reads it still has the name and email.
const idOf = (email: string) => maiaIdOf(email.trim()).catch(problem => (console.error('Reading a MAIA ID failed', problem), null));

/** Writes checked answers as a new row, and says which row it is. */
export async function saveAnswers(formId: string, person: Sender, answers: Answers): Promise<string> {
	const to = TABLES[formId];
	const form = PORTAL_FORMS[formId];
	const from = form.unsigned?.(answers) ? null : person;
	const fields: Record<string, unknown> = { ...to.preset };
	if (from) {
		const maiaId = to.maiaId ? await idOf(from.email) : null;
		if (to.name) fields[to.name] = from.name;
		if (to.email) fields[to.email] = address(from);
		if (to.maiaId && maiaId) fields[to.maiaId] = maiaId;
	}
	for (const field of asked(form, answers)) {
		const answer = (answers[field.id] ?? '').trim();
		const column = to.fields[field.id];
		if (!answer || !column || field.type === 'files') continue;
		fields[column] = field.type === 'money' ? money(answer)
			: field.type === 'checks' ? ticked(answer)
			: field.type === 'agree' ? true
			: field.type === 'link' && !/^https?:/i.test(answer) ? `https://${answer}` : answer;
	}
	Object.assign(fields, await to.worked?.(answers, from));
	const response = await fetch(`https://api.airtable.com/v0/${to.base ?? BASE}/${to.table}`, {
		method: 'POST', headers: headers(), body: JSON.stringify({ fields }), signal: AbortSignal.timeout(15000)
	});
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	return ((await response.json()) as { id: string }).id;
}

/** Says on an organizing interest row how the person and exec were put in touch (organizing.ts). */
export async function noteReached(record: string, how: 'Slack' | 'Email', conversation?: string) {
	const response = await fetch(`https://api.airtable.com/v0/${BASE}/${TABLES.organizing.table}/${record}`, {
		method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000),
		body: JSON.stringify({ fields: { fldugDHv93qRdVtj8: how, ...(conversation ? { fld0lp9tMallzlcWl: conversation } : {}) } })
	});
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
}

/** Sets how far a Portal support row is, as Admin > Requests shows it. */
export async function markSupport(record: string, status: 'In progress' | 'Done') {
	const response = await fetch(`https://api.airtable.com/v0/${BASE}/${TABLES.support.table}/${record}`, {
		method: 'PATCH', headers: headers(), signal: AbortSignal.timeout(15000), body: JSON.stringify({ fields: { fld8BkYU04H47N0BN: status } })
	});
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
}

/** Adds one file to a row sent within the last hour. False when the row is older, full, or another person's.
 * `person` is null for someone signed out, who is known only by holding the row's id. */
export async function attachFile(formId: string, person: Person | null, record: string, fieldId: string, file: { name: string; type: string; bytes: ArrayBuffer }): Promise<boolean> {
	const to = TABLES[formId];
	const row = await fetch(`https://api.airtable.com/v0/${to.base ?? BASE}/${to.table}/${record}?returnFieldsByFieldId=true`, { headers: headers(), signal: AbortSignal.timeout(15000) });
	if (row.status === 404 || row.status === 403) return false;
	if (!row.ok) throw new Error(`Airtable responded ${row.status}`);
	const { fields, createdTime } = (await row.json()) as { fields: Record<string, unknown>; createdTime: string };
	const held = (fields[to.fields[fieldId]] as unknown[] | undefined)?.length ?? 0;
	if ((person && fields[to.email!] !== address(person)) || held >= FILES_MOST || Date.now() - Date.parse(createdTime) > 60 * 60 * 1000) return false;
	const response = await fetch(`https://content.airtable.com/v0/${to.base ?? BASE}/${record}/${to.fields[fieldId]}/uploadAttachment`, {
		method: 'POST', headers: headers(), signal: AbortSignal.timeout(25000),
		body: JSON.stringify({ contentType: file.type, filename: file.name, file: base64(file.bytes) })
	});
	if (!response.ok) throw new Error(`Airtable responded ${response.status}`);
	return true;
}
